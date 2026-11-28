import { loadCustomers, loadTickets, triageTicket, type Mode } from "./triage.js";

const mode: Mode = process.argv.includes("--live") ? "live" : "offline";
const tickets = loadTickets();
const customers = loadCustomers();

console.log(`Triage of ${tickets.length} tickets - mode: ${mode}${mode === "offline" ? " (keyword baseline, no API key needed; add --live for Claude)" : ""}\n`);
const pad = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
console.log(`${pad("ID", 5)} ${pad("Status", 9)} ${pad("Pri", 4)} ${pad("Team", 16)} ${pad("Category", 15)} Reason`);
let cost = 0;
for (const ticket of tickets) {
  const r = await triageTicket(ticket, customers, mode);
  cost += r.metrics.costUsd;
  console.log(`${pad(r.ticketId, 5)} ${pad(r.decision.status, 9)} ${pad(r.decision.priority, 4)} ${pad(r.decision.team, 16)} ${pad(r.triage?.category ?? "-", 15)} ${r.decision.reasons[0]}`);
}
if (mode === "live") console.log(`\nEstimated model cost: $${cost.toFixed(4)} (${(cost / tickets.length).toFixed(5)} per ticket)`);
console.log("\nNothing was sent. Every reply waits for a human in the review queue (npm run serve).");
