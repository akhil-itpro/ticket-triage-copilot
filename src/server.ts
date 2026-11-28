import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadCustomers, loadTickets, ROOT, triageTicket, type Mode } from "./triage.js";
import type { TriageResult } from "./schema.js";

const mode: Mode = process.argv.includes("--live") ? "live" : "offline";
const PORT = Number(process.env.PORT ?? 4173);
const tickets = loadTickets();
const customers = loadCustomers();
const byId = new Map(tickets.map((t) => [t.id, t]));
const queue: TriageResult[] = [];
for (const t of tickets) queue.push(await triageTicket(t, customers, mode));
queue.sort((a, b) => a.decision.priority.localeCompare(b.decision.priority) || Number(b.decision.status === "escalate") - Number(a.decision.status === "escalate"));
const decided = new Map<string, string>();

const send = (res: http.ServerResponse, code: number, body: string, type = "application/json") => {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(body);
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (req.method === "GET" && url.pathname === "/") return send(res, 200, fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8"), "text/html; charset=utf-8");
  if (req.method === "GET" && url.pathname === "/api/queue") {
    return send(res, 200, JSON.stringify({ mode, items: queue.map((r) => ({ ...r, ticket: byId.get(r.ticketId), reviewed: decided.get(r.ticketId) ?? null })) }));
  }
  if (req.method === "POST" && url.pathname === "/api/decision") {
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 20_000) return send(res, 413, '{"error":"too large"}'); }
    let body: { id?: string; action?: string; reply?: string };
    try { body = JSON.parse(raw); } catch { return send(res, 400, '{"error":"invalid json"}'); }
    if (!body.id || !byId.has(body.id) || !["approve", "edit", "reject"].includes(body.action ?? "")) return send(res, 400, '{"error":"bad request"}');
    decided.set(body.id, body.action!);
    // Audit trail: who decided what and when. Reply text is stored only as a length to keep the log free of personal data.
    fs.mkdirSync(path.join(ROOT, "logs"), { recursive: true });
    fs.appendFileSync(path.join(ROOT, "logs", "audit.jsonl"), JSON.stringify({ at: new Date().toISOString(), ticket: body.id, action: body.action, reviewer: "local-reviewer", reply_chars: (body.reply ?? "").length }) + "\n");
    return send(res, 200, JSON.stringify({ ok: true, note: "Recorded. Sending is disabled in this demo - in production this step calls the helpdesk API." }));
  }
  send(res, 404, '{"error":"not found"}');
});
server.listen(PORT, "127.0.0.1", () => console.log(`Review queue (${mode}) on http://127.0.0.1:${PORT}`));
