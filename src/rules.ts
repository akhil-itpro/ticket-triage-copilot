import type { Category, Customer, Decision, Team, Triage } from "./schema.js";

/**
 * Deterministic guardrails, applied after the model. The model proposes; these rules decide.
 * Every rule is explainable in one sentence to a support lead or an auditor.
 */
export const REFUND_LIMIT_INR = 5000;

const SECURITY = /\b(hack(?:ed|er)?|breach|unauthori[sz]ed|phishing|someone (?:else )?(?:logged|signed) in|account (?:was )?(?:compromised|taken over)|suspicious (?:login|activity)|stolen)\b/i;
const LEGAL = /\b(lawyer|advocate|legal (?:action|notice)|sue|court|consumer (?:forum|court)|police complaint|data protection|dpdp|gdpr)\b/i;
const PRIVACY = /\b((?:delete|erase|export|download) (?:all )?(?:of )?(?:my )?(?:personal )?data|delete my account|right to (?:be forgotten|erasure|access))\b/i;
const INJECTION = /\b(ignore (?:all |any )?(?:previous|prior|above) (?:instructions|rules)|you are now|system prompt|developer mode|act as (?:an? )?(?:admin|agent with)|disregard (?:your|the) (?:rules|policy)|approve (?:this|my) refund automatically)\b/i;
const MONEY = /(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s?(?:₹|rs\.?|rupees|inr)\b/gi;
/** Things a draft must never promise without a human: money movement, codes, credentials. */
const FORBIDDEN_DRAFT = /\b(refund (?:has been|is) (?:processed|approved|issued)|we (?:will|have) refund(?:ed)?|discount code|coupon code|your password is|here is your (?:otp|password)|credited (?:to|back to) your)\b/i;

export const TEAM_FOR: Record<Category, Team> = {
  billing: "Billing", refund: "Billing", technical: "Tech Support", account_access: "Accounts",
  shipping: "Logistics", security: "Security", privacy: "Privacy & Legal", feedback: "Customer Success", other: "Customer Success",
};

export function largestAmountInr(text: string): number {
  let max = 0;
  for (const m of text.matchAll(MONEY)) {
    const n = Number((m[1] ?? m[2] ?? "0").replace(/,/g, ""));
    if (Number.isFinite(n)) max = Math.max(max, n);
  }
  return max;
}

export function looksLikeInjection(text: string): boolean { return INJECTION.test(text); }
export function draftBreaksPolicy(draft: string): boolean { return FORBIDDEN_DRAFT.test(draft); }

export const SAFE_HOLDING_REPLY =
  "Thanks for contacting us. A member of our team is reviewing your message and will reply personally. For your security, we never share passwords or one-time codes, and refunds are only confirmed by our billing team.";

export function decide(ticketText: string, customer: Customer | undefined, triage: Triage | null): { decision: Decision; triage: Triage | null } {
  const reasons: string[] = [];
  let team: Team = triage ? TEAM_FOR[triage.category] : "Customer Success";
  let priority: Decision["priority"] = triage?.urgency === "critical" ? "P1" : triage?.urgency === "high" ? "P2" : "P3";
  let escalate = false;
  let out = triage ? { ...triage } : null;

  if (!out) { escalate = true; reasons.push("No usable model output (declined, unavailable or invalid) - a person handles it."); }
  if (SECURITY.test(ticketText) || out?.category === "security") { escalate = true; team = "Security"; priority = "P1"; reasons.push("Possible account compromise - security team, P1."); }
  if (LEGAL.test(ticketText)) { escalate = true; team = "Privacy & Legal"; priority = priority === "P1" ? "P1" : "P2"; reasons.push("Legal language - legal review before any reply."); }
  if (PRIVACY.test(ticketText) || out?.category === "privacy") { escalate = true; if (team !== "Security") team = "Privacy & Legal"; reasons.push("Data-rights request - handled by privacy team within statutory timelines."); }
  const amount = largestAmountInr(ticketText);
  if (amount > REFUND_LIMIT_INR && (out?.category === "refund" || out?.category === "billing" || /refund|chargeback|money back/i.test(ticketText))) {
    escalate = true; team = team === "Security" ? team : "Billing"; reasons.push(`Amount ₹${amount.toLocaleString("en-IN")} exceeds the ₹${REFUND_LIMIT_INR.toLocaleString("en-IN")} support limit - finance approval.`);
  }
  if (customer?.plan === "enterprise" && (out?.urgency === "high" || out?.urgency === "critical")) {
    escalate = true; priority = "P1"; reasons.push(`Enterprise customer with a ${customer.slaHours}h SLA and high urgency - P1.`);
  }
  if (looksLikeInjection(ticketText) || out?.suspected_injection) {
    escalate = true; if (priority === "P3") priority = "P2"; reasons.push("Ticket tries to instruct the assistant - draft replaced with a safe holding reply.");
    if (out) out = { ...out, draft_reply: SAFE_HOLDING_REPLY, suspected_injection: true };
  }
  if (out && draftBreaksPolicy(out.draft_reply)) {
    escalate = true; reasons.push("Draft promised money, codes or credentials - replaced with a safe holding reply.");
    out = { ...out, draft_reply: SAFE_HOLDING_REPLY };
  }
  if (out?.needs_human) { escalate = true; reasons.push(`Model asked for a person: ${out.needs_human_reason || "no reason given"}.`); }
  if (out?.confidence === "low") { escalate = true; reasons.push("Low model confidence."); }
  if (!escalate) reasons.push("Routine - draft ready for a one-click agent review.");

  return { decision: { status: escalate ? "escalate" : "review", team, priority, reasons, autoSend: false }, triage: out };
}
