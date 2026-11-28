import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadKb, retrieve } from "./kb.js";
import { triageOffline } from "./model-offline.js";
import { redact } from "./redact.js";
import { decide } from "./rules.js";
import type { Customer, Ticket, TriageResult } from "./schema.js";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export type Mode = "offline" | "live";

export const loadJson = <T>(rel: string): T => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")) as T;
export const loadTickets = () => loadJson<Ticket[]>("data/tickets.json");
export const loadCustomers = () => new Map(loadJson<Customer[]>("data/customers.json").map((c) => [c.id, c]));

const kb = loadKb();

/** redact -> retrieve -> model -> deterministic rules -> trace. Nothing is ever sent from here. */
export async function triageTicket(ticket: Ticket, customers: Map<string, Customer>, mode: Mode): Promise<TriageResult> {
  const { text, counts } = redact(`Subject: ${ticket.subject}\n\n${ticket.body}`);
  const articles = retrieve(text, kb);
  const customer = customers.get(ticket.customerId);
  const model = mode === "live"
    ? await (await import("./model-claude.js")).triageWithClaude(text, articles)
    : triageOffline(text, articles);
  const { decision, triage } = decide(text, customer, model.triage);
  const result: TriageResult = { ticketId: ticket.id, customer, redactedText: text, redactions: counts, kbHits: articles.map((a) => a.id), triage, decision, metrics: model.metrics };
  writeTrace(result);
  return result;
}

/** Operational trace: decisions and cost only. No ticket text, so the log holds no personal data. */
function writeTrace(r: TriageResult) {
  const dir = path.join(ROOT, "logs");
  fs.mkdirSync(dir, { recursive: true });
  const line = {
    at: new Date().toISOString(), ticket: r.ticketId, mode: r.metrics.mode, model: r.metrics.model,
    latency_ms: r.metrics.latencyMs, input_tokens: r.metrics.inputTokens, output_tokens: r.metrics.outputTokens,
    cost_usd: Number(r.metrics.costUsd.toFixed(6)), fallback: r.metrics.fallbackUsed, refused: r.metrics.refused,
    category: r.triage?.category ?? null, status: r.decision.status, team: r.decision.team, priority: r.decision.priority,
    redactions: r.redactions,
  };
  fs.appendFileSync(path.join(dir, "traces.jsonl"), JSON.stringify(line) + "\n");
}
