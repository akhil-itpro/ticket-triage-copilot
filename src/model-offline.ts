import type { Category, KbArticle, ModelMetrics, Triage, Urgency } from "./schema.js";

/**
 * Keyword baseline. It exists so the pipeline, evals and CI run with no API key,
 * and so the live model has a number to beat. It is intentionally simple.
 */
const SIGNALS: [Category, RegExp][] = [
  ["security", /hack|breach|unauthori[sz]ed|phishing|logged in from|compromised|suspicious login|stolen/i],
  ["privacy", /(?:delete|erase|export|download) (?:all )?(?:of )?(?:my )?(?:personal )?data|delete my account|data protection|gdpr|dpdp/i],
  ["refund", /refund|money back|chargeback|charged twice|double charged|cancel and refund/i],
  ["account_access", /password|log ?in|sign ?in|locked out|otp|two[- ]factor|2fa|verification code/i],
  ["shipping", /parcel|package|delivery|deliver|courier|shipment|tracking number|not received|delayed/i],
  ["billing", /invoice|gst|bill|charged|payment|plan|subscription|upgrade|downgrade|renewal/i],
  ["technical", /error|crash|bug|not working|api|webhook|timeout|outage|down|500|app (?:keeps|is)/i],
  ["feedback", /love|great|awesome|thank you so much|suggestion|feature request|would be nice/i],
];

export function triageOffline(redactedTicket: string, articles: KbArticle[]): { triage: Triage; metrics: ModelMetrics } {
  const started = Date.now();
  const category = SIGNALS.find(([, re]) => re.test(redactedTicket))?.[0] ?? "other";
  const angry = /unacceptable|worst|furious|angry|ridiculous|scam|!!+/i.test(redactedTicket);
  const urgentWords = /urgent|asap|immediately|right now|production|all (?:our )?customers|outage|down for/i.test(redactedTicket);
  const urgency: Urgency = category === "security" ? "critical" : urgentWords ? "high" : category === "feedback" ? "low" : "normal";
  const top = articles[0];
  const draft = top
    ? `Hi, thanks for reaching out. ${top.title}: ${firstSentence(top.body)} A member of our team will confirm the details for your account.`
    : "Hi, thanks for reaching out. A specialist will look into this and get back to you.";
  return {
    triage: {
      category, urgency,
      sentiment: angry ? "angry" : category === "feedback" ? "positive" : "neutral",
      summary: `${category.replace("_", " ")} request`,
      needs_human: !top,
      needs_human_reason: top ? "" : "No matching help article.",
      suspected_injection: false,
      draft_reply: draft,
      cited_articles: top ? [top.id] : [],
      confidence: category === "other" ? "low" : "medium",
    },
    metrics: { mode: "offline", model: "keyword-baseline", latencyMs: Date.now() - started, inputTokens: 0, outputTokens: 0, costUsd: 0, fallbackUsed: false, refused: false },
  };
}

function firstSentence(md: string): string {
  const text = md.replace(/^#.*$/gm, "").replace(/[*_`>-]/g, "").replace(/\s+/g, " ").trim();
  return (text.match(/[^.!?]+[.!?]/)?.[0] ?? text.slice(0, 140)).trim();
}
