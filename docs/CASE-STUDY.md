# Case study: an AI support copilot that a compliance team would approve

[Back to README](../README.md)

## Problem

Support teams lose the first minutes of every ticket to the same work: reading it, deciding what it is, finding the right article and writing a first reply. An LLM can do much of that. Most AI support demos fail the questions a real customer asks in week one:

- *What happens when the model is wrong about a security incident?*
- *Can a customer talk it into issuing a refund?*
- *Is our customers' personal data sent to a third party?*
- *How do we know it's working, and how do we turn it off?*

This project answers those questions in code, not slides.

## Users

| User | Job | What they need from the system |
|---|---|---|
| Support agent | Reply quickly and correctly | A good draft with the source article, and clear reasons when a ticket needs someone else |
| Support lead | Hit SLAs without risk | Correct routing and priority, and rules they can read and change |
| Security / privacy | Prevent harm | No personal data leaves; compromise and data-rights tickets always reach a person |
| Finance | Protect money | No refund promised beyond the agent's authority |

## Key decisions

1. **Claude proposes; rules decide.** The model classifies and drafts. A short list of plain-language rules decides escalation and priority. That keeps the critical path explainable, testable and independent of model accuracy.
2. **Treat the ticket as untrusted input.** It goes inside a delimited block, under a frozen system prompt that says it can't change the rules. The injection rule then catches attempts anyway, because a prompt is not a security boundary.
3. **Fail closed.** A refusal, outage, rate limit or invalid output means a person handles the ticket. The system degrades to today's process, never to a guess.
4. **Redact before the boundary.** Emails, phone numbers, Luhn-valid card numbers, 12-digit IDs and anything following "password" or "OTP" are removed before the model call and before logging.
5. **Measure safety separately from quality.** Safety metrics are pass/fail at 100% and gate CI. Quality metrics are tracked and expected to improve. Mixing them hides the failures that matter.
6. **Leave room for a cheaper model.** The model is one environment variable. Because safety lives in the rules, a team can try a cheaper model for cost and lose only quality, never safety.

## What I'd do next with a real customer

- Label 300+ real tickets with two agents and measure agreement before trusting accuracy.
- Score draft quality with a rubric (grounded, policy-correct, tone), graded by agents and then a calibrated LLM grader.
- Write back to the helpdesk as internal notes, so agents never leave their tool.
- Add per-category confidence thresholds, learned from the shadow phase.

## Honest limits

The data is fictional and small. The keyword baseline is deliberately weak. Live-model results depend on your account and cost credit, so they aren't committed. Run `npm run eval -- --live` to produce them. Redaction is pattern-based. It catches the formats it knows; names and street addresses pass through and would need an entity-recognition step in production.
