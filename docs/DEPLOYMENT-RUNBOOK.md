# Deployment runbook: putting this in front of a real support team

[Back to README](../README.md)

How I would take this from a repo to production at a customer, as a forward-deployed engineer. The code is the easy part. Most of the work is discovery, trust and measurement.

## 1. Discovery (week 1)

| Question | Why it matters | Who answers |
|---|---|---|
| What are the top 10 ticket reasons by volume, and the average first-response time today? | Sets the baseline and picks the first categories to support | Support lead, helpdesk reports |
| Which tickets must **never** get an AI-drafted first reply? | Becomes the escalation rules: security, legal, VIP, regulated topics | Support lead + legal + security |
| What is the refund or credit authority per role? | The ₹5,000 rule here is a placeholder for the customer's real policy | Finance |
| Where do help articles live, and who owns them? | Drafts can only be as good as the source. Stale articles = wrong answers | Knowledge manager |
| What personal data appears in tickets, and where may it be processed? | Redaction scope, data residency, retention, DPA with the model provider | Privacy officer / DPO |
| Helpdesk and auth: Zendesk, Freshdesk, Salesforce, in-house? SSO? | Integration path and where the review UI lives | IT |

**Exit criterion:** a signed-off one-page policy listing categories in scope, never-AI topics, authority limits and data handling.

## 2. Integration (weeks 2–3)

```mermaid
flowchart LR
    HD[Helpdesk] -->|ticket.created webhook| W[Triage service]
    W --> P[redact → retrieve → Claude → rules]
    P -->|internal note + tags + priority| HD
    HD -->|agent approves in helpdesk| HD
    W --> O[(Traces: cost, latency, decisions)]
```

- **Write back as an internal note, never a public reply.** Agents approve inside the tool they already use, so there's no new UI to adopt. (The review queue in this repo stands in for that step.)
- **Map categories and teams** to the customer's existing groups, tags and SLA policies.
- **Retrieval:** index the real help centre. Re-index on article publish. Log which article each draft cited.
- **Secrets:** API keys in the customer's secret manager. Least-privilege helpdesk token (read tickets, write internal notes only).
- **Data:** redact before the model call. Keep model inputs out of logs. Confirm retention settings with the provider. Pick the region per the DPA.

## 3. Rollout with go/no-go gates

| Phase | What happens | Gate to move on |
|---|---|---|
| **Shadow** (2 weeks) | Pipeline runs on live tickets; output stored, agents don't see it | Must-escalate recall = 100% on 300+ labelled live tickets; category accuracy ≥ agreed target; zero personal data in logs |
| **Assist** (4 weeks) | Agents see the internal note and draft, edit freely, and send themselves | Drafts used with light or no edits ≥ 50%; no rise in reopen rate or drop in CSAT; agents' qualitative feedback reviewed weekly |
| **Partial automation** (optional) | Auto-tag and route only; replies still need approval | Routing accuracy ≥ 95% for the auto-routed categories; leadership sign-off |

Auto-sending replies is deliberately **not** a phase. If a customer wants it later, it gets its own risk review, per category.

## 4. What to measure

| Metric | Owner | Target direction |
|---|---|---|
| First-response time | Support lead | ↓ |
| Agent handle time per ticket | Support lead | ↓ |
| Draft acceptance (sent with no or light edits) | Product | ↑ |
| Must-escalate recall | Security / compliance | = 100%, always |
| Escalation precision | Support ops | ↑ (less specialist load) |
| Reopen rate, CSAT | Support lead | no regression |
| Cost per ticket (model + infra) | Finance | within budget; compare with first-touch labour cost |

All of these come from the trace log and helpdesk exports. Weekly review for the first month.

## 5. Operating it

- **Change control:** prompt, rules or model changes go through a pull request. CI runs `npm run eval`, and any safety guarantee below 100% blocks the merge.
- **Incidents:** a provider outage or refusal fails closed (every ticket goes to the human queue), so the business keeps running at today's speed.
- **Rollback:** turn the webhook off. The helpdesk returns to its normal flow. No data migration is needed.
- **Drift:** relabel a weekly sample of 50 tickets; alert if category accuracy drops by more than 5 points or a must-escalate ticket is missed.

## 6. RACI (pilot)

| Activity | FDE | Support lead | Security / privacy | Customer IT |
|---|---|---|---|---|
| Escalation policy | C | **A/R** | C | I |
| Integration and deployment | **A/R** | I | C | C |
| Data handling sign-off | C | I | **A/R** | C |
| Labelling for evals | R | **A** | I | I |
| Go/no-go decisions | R | **A** | C | I |
