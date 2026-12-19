# Integrated NEXI platform architecture

**19 December candidate boundary.** Workspace source `31cfbe7` adds the authenticated scope/asset capability read used by Public Wallet. It does not replace principal-scoped balance readback or the atomic paired transfer. Durable receipts require both posting legs; later Outbox/BullMQ/Valkey delivery and Socket.IO refresh are projections. Public build marker `cf76f52` was observed separately. This integrated view is architecture, not an acceptance or release receipt.

## Architectural claim

Public and Admin are separate clients; NestJS owns policy and command processing; SQLite owns durable state; BullMQ/Valkey carry asynchronous delivery; Socket.IO/Valkey carries reconnectable projections; market providers supply time-sensitive inputs. Logical boxes below do not imply separate processes.

![Integrated platform](rendered/platform-topology.svg)

## Follow one request through authority

1. A customer/operator route gathers intent and calls an authenticated API operation.
2. Backend guards resolve principal and permission; domain services validate product constraints, quote/market evidence and idempotency.
3. The command gateway commits product/ledger changes in a SQLite transaction.
4. If downstream work is needed, event intent is recorded durably, then dispatched to BullMQ through Valkey.
5. NestJS local consumers perform the work and persist recoverable state/effects.
6. Socket.IO emits a scoped view update. Clients use an API snapshot to reconcile after reconnect.
7. Market input is normalized and freshness-scoped; it does not directly change balances.

## Boundary matrix

| Crossing | Authority | Output | Failure/recovery |
|---|---|---|---|
| Public/Admin → API | Backend session, guard and product policy | Command result/read model | Use operation idempotency and reconcile canonical readback. |
| API → SQLite | Transactional command gateway | Committed state/postings/activity | Transaction outcome determines financial success. |
| SQLite outbox → BullMQ | SQLite event handoff + dispatcher | Queue delivery | Retry/lease/dedupe; delivery does not reverse or prove commit. |
| API → Socket.IO | Gateway authorization and scope | Realtime projection | Resubscribe and fetch snapshot after disconnect. |
| Provider → market subsystem | Provider identity, observed time and freshness policy | Normalized quote/candle | Stale/missing input blocks dependent decision; never infer accounting outcome. |

Manual Deposit and internal Withdrawal use the existing authenticated API → SQLite transaction → durable event → projection boundaries. Deposit manual review/credit is preserved. Withdrawal Approve finalizes internal debit; external wallet payment is outside NEXI. No automated broadcaster or monitor is implied; no claim of external payment. Current approval readback is tied to its Ledger posting; historical approval-only events remain distinguishable without synthesized amount or fee.

## Deployment limits

The diagram is a logical source architecture. It does not assert the exact process count, active Nginx route, deployed revision, external reachability, runtime health, or production topology. Those facts belong to current deployment evidence. Source registration of ServeStaticModule alone does not prove active origin routing.

See the domain pages for detailed owners and source anchors. Volatile deployment and acceptance facts remain in their dedicated records.
