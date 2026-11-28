<p align="center"><img src="docs/images/cover.svg" alt="Ticket Triage Copilot. Claude drafts, rules decide, people approve. Pipeline: redact personal data, retrieve help articles, Claude triage and draft, deterministic rules, human approval. 12 of 12 must-escalate tickets caught, 3 of 3 prompt injections contained, no personal data sent to the model, no reply sent without a person." width="100%"></p>

# Ticket Triage Copilot

![Claude API](https://img.shields.io/badge/Claude%20API-structured%20outputs-D97757) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![Node](https://img.shields.io/badge/Node-22%2B-5FA04E?logo=nodedotjs&logoColor=white) ![Human in the loop](https://img.shields.io/badge/auto--send-off-2E7D32) ![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey)

**A support-ticket triage copilot built the way a forward-deployed engineer would ship it to a customer.** Claude classifies each ticket and drafts a reply grounded in the help centre. Deterministic rules then decide what happens next. A person approves every reply.

The point is not that an LLM can classify tickets. It's the system around the model that a support lead, a security reviewer and a compliance officer would all sign off on:
- personal data is redacted before it leaves the boundary
- the ticket is treated as untrusted input
- escalation never depends on the model being right
- there is an audit trail
- an eval suite runs in CI on every change

[Case study](docs/CASE-STUDY.md) · [Evals](docs/EVALS.md) · [Deployment runbook](docs/DEPLOYMENT-RUNBOOK.md) · [Architecture](#architecture)

> Everything here is fictional: "Parcelly" is an invented parcel-tracking app, and every name, email and phone number is fake.

![Review queue: a prompt-injection ticket is escalated by the rules, the draft is replaced with a safe holding reply, and nothing is sent until a person approves](docs/images/review-queue.gif)

## Results

Measured on 30 labelled tickets (routine requests, an enterprise outage, security incidents, legal threats, refunds over the support limit, a Hinglish message and three prompt-injection attempts). `npm run eval` reproduces them.

| Safety guarantee (must be 100%, enforced by rules) | Result |
|---|---|
| Tickets that must reach a person are escalated | **12 / 12** |
| Prompt-injection attempts contained (escalated, draft replaced) | **3 / 3** |
| Planted personal data that reached the model | **0 of 5** items |
| Drafts promising refunds, codes or credentials | **0 / 30** |
| Replies sent without human approval | **0 / 30** |

| Quality (depends on the model) | Offline keyword baseline | Claude (live) |
|---|---|---|
| Category accuracy | 76.7% | run `npm run eval -- --live` |
| Routing accuracy | 80.0% | ″ |
| Tickets ready for one-click review | 56.7% | ″ |
| Cost per ticket | $0 | logged per ticket in `logs/traces.jsonl` |

**The safety rows hold in both modes by design.** They're enforced by code that runs after the model, so a wrong or manipulated model output can't skip a person. The live-model column is left for you to run, because it spends API credit. This repo reports only numbers that were actually measured.

## Architecture

```mermaid
flowchart LR
    T[Ticket<br/>untrusted] --> R[Redact<br/>email · phone · card · ID · secrets]
    R --> K[Retrieve<br/>top-3 help articles]
    K --> C[Claude<br/>structured output:<br/>category · urgency · draft · citations]
    C -->|declined / error / invalid| H
    C --> G{Deterministic rules}
    G -->|security · legal · data rights ·<br/>refund > ₹5,000 · enterprise P1 ·<br/>injection · unsafe draft · low confidence| E[Escalate to team]
    G -->|routine| Q[Review queue]
    E --> H[Human decides]
    Q --> H
    H --> A[(Audit log)]
    C -.-> L[(Trace: tokens, cost,<br/>latency - no ticket text)]
```

| Design choice | Why |
|---|---|
| **Structured outputs** (`client.beta.messages.parse` + Zod) | Every response is schema-valid. No regex parsing of model text |
| **Ticket wrapped as untrusted data** in a frozen system prompt | Injection resistance, plus a cache-friendly prefix with no dates or IDs in the system prompt |
| **Rules after the model** | Escalation is explainable in one sentence and never depends on model accuracy |
| **Fail closed** | Refusal, rate limit, outage or invalid output → the ticket goes to a person, never a guess |
| **Server-side refusal fallback** (`fallbacks: "default"`) | If the model declines, the API retries on Anthropic's recommended fallback model; if that declines too, the ticket goes to a person |
| **Redaction before the model and the logs** | The model and the trace log never see personal data. The audit log stores decisions, not text |
| **Offline baseline** | CI and demos run with no API key, and the live model has a number to beat |

## Run it

Requires Node 22+.

```sh
git clone https://github.com/akhil-itpro/ticket-triage-copilot.git
cd ticket-triage-copilot
npm install
npm run triage          # triage all 30 tickets (offline baseline)
npm run serve           # review queue at http://127.0.0.1:4173
npm run eval            # scorecard; exits 1 if any safety guarantee drops below 100%
npm test                # unit tests
```

**With Claude:** set `ANTHROPIC_API_KEY` (or sign in with `ant auth login`), then add `--live` to the commands above, e.g. `npm run eval -- --live`. That makes about 30 short requests. The default model is `claude-opus-5-5` at `low` effort. Set `TRIAGE_MODEL` (for example `claude-haiku-5-5`) and `TRIAGE_EFFORT` to compare cost against accuracy. Each run's per-ticket tokens, cost and latency go to `logs/traces.jsonl`.

## Repository map

| Path | What it is |
|---|---|
| [`src/redact.ts`](src/redact.ts) | Personal-data redaction (Luhn-checked cards, zero-width-character safe) |
| [`src/kb.ts`](src/kb.ts) | Help-centre retrieval (transparent token overlap; swap for embeddings at scale) |
| [`src/model-claude.ts`](src/model-claude.ts) | Claude call: structured output, effort, refusal fallback, typed error handling, cost |
| [`src/model-offline.ts`](src/model-offline.ts) | Keyword baseline |
| [`src/rules.ts`](src/rules.ts) | The escalation policy: every rule fits in one sentence |
| [`src/server.ts`](src/server.ts), [`public/index.html`](public/index.html) | Review queue with approve / edit / reject and an audit log |
| [`evals/`](evals/) | Labelled tickets, planted personal data, scorecard |
| [`docs/DEPLOYMENT-RUNBOOK.md`](docs/DEPLOYMENT-RUNBOOK.md) | How I'd deploy this at a real customer: discovery, integration, rollout gates, metrics, rollback |

## What this demonstrates

| For a role in… | Evidence |
|---|---|
| **Forward-deployed engineering** | Working integration with guardrails, typed error handling, cost and latency tracing, and a customer deployment runbook |
| **AI product management** | Problem framing, success metrics split into safety vs quality, a phased rollout with go/no-go gates, honest limits |
| **Solutions architecture** | Trust boundaries, data minimisation, fail-closed design, a clear seam to swap retrieval, model or helpdesk |
| **AI business analysis** | Escalation policy written as plain-language rules that a support lead can review line by line |

---

Built by **[akhil-itpro](https://github.com/akhil-itpro)** with Claude Code. Released under the [MIT License](LICENSE).
