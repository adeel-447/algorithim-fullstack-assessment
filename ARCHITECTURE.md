# Architecture

Support Operations Console for an e-commerce store: an agentic backend proposes actions; humans remain the center of risk decisions.

## Agent boundary

| Action | Autonomous? | Human required? |
|---|---|---|
| Cancel unshipped `pending` / `processing` order | Yes, after guardrails | No |
| Refund (any amount) | No | Always |
| Replacement | No | Always |
| Missing / hallucinated order, ownership unclear, guardrail failure | No | Escalate or safe fail |

Enforced in code by:

- `src/server/policy/autoExecutePolicy.ts` — auto vs human routing
- `src/server/guardrails.ts` — hard safety checks before mutation
- `src/server/actions/refunds.ts` / `cancel.ts` — DB transactions + row locks
- `src/server/support/reviewEscalation.ts` — human approve/reject executes guarded mutations

Prompts guide the model; they do not authorize money movement.

## Tool design

The agent uses a real tool-calling loop (`generateText` + `stopWhen: stepCountIs(8)` via OpenRouter). The model chooses tools each step. Tools exposed:

- `get_order` / `list_order_refunds` — read path
- `propose_refund` / `propose_cancel` / `propose_replacement` — proposal only
- `escalate` — request human review

Proposal tools mutate in-memory proposal state, not refunds/cancels. Execution happens only after policy + guardrails (auto-cancel) or human approval.

Why this shape: keeps the LLM in the decision loop while making the write path a system property reviewers can point to in code and in the database.

## Failure handling

- Hallucinated order IDs: tools return `found: false`; policy escalates; no mutation.
- Refund larger than payment: `assertRefundAllowed` / unique refund path rejects.
- Someone else’s order: `assertOrderOwnership` compares requester `customerId` to `order.customerId` and blocks mutation.
- Missing requester identity: `OWNERSHIP_UNVERIFIED` forces escalation (never auto-execute).
- Approved replacements: persisted in `Replacement` rows (not only action-log JSON).
- Concurrent refunds: `SELECT … FOR UPDATE` + unique `Refund.orderId`.
- Concurrent approvals: escalation row locked with `FOR UPDATE`; second reviewer gets `ALREADY_RESOLVED`.

## Build vs buy

Built here: schema, policy, guardrails, agent loop orchestration, support console.

Would adopt at production scale:

- Queues (SQS / BullMQ) for agent jobs and retries
- Managed agent frameworks only if they preserve code-level tool boundaries
- Observability (OpenTelemetry, Langfuse / Braintrust traces)
- Structured logging + audit warehouse
- Managed Postgres, secrets manager, IaC

## Design decisions

1. **Refunds never auto-execute**  
   Alternatives: auto full refunds under a dollar threshold; trust model judgment. Rejected because incorrect refunds are worse than over-escalation.

2. **Proposals vs executions separated**  
   Alternatives: tools that directly refund. Rejected so guardrails and humans remain authoritative regardless of LLM output.

3. **Database locks over timing**  
   Alternatives: in-memory locks / “hope requests don’t collide”. Rejected; reviewers explicitly test concurrent refunds and double-approve.
