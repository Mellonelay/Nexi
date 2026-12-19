# Backend platform architecture

## Architectural claim

NestJS owns authentication, permission enforcement, product rules, command orchestration, durable write paths, and server read models. SQLite commit is the financial durability boundary. Async and realtime infrastructure attach downstream.

![Backend platform architecture](rendered/backend-platform.svg)

## Responsibilities, not fake microservices

The current AppModule imports 29 feature modules. The number represents explicit feature-module composition, not business capabilities, HTTP routes, or independent deployment units. The same source census finds 25 controller files, 47 service files, and seven gateway files; filename suffix counts are not endpoint or runtime-process counts. The system architecture's 30 reachable local module declarations counts transitive module reachability, a different census.

| Responsibility | Example source owner | Architectural ownership |
|---|---|---|
| Identity and authorization | Auth/session modules, permission guards | Principal/session and endpoint permission |
| Financial orchestration | FinancialOperationsService, domain command services | Scope, quote/rate, domain validation, idempotency |
| Atomic mutation | SqliteFinancialCommandGateway and SQLite adapter | Transactional account, posting and product-state changes |
| Product domains | Wallet, Spot/Margin, Binary, Mining, Loans, deposit/withdrawal, Convert | Product-specific state machines and invariants |
| Admin operations | Admin/product configuration modules | Privileged review/configuration guarded by server permissions |
| Market data | Provider/market modules | Normalize source, observation time, freshness and sequence |
| Async/recovery | EventOutbox, local jobs/workflows, BullMQ adapters | Durable handoff records, retry and consumer recovery |
| Realtime | Socket.IO gateways and adapter | Authenticated subscriptions and projections |

## Command and event mechanics

HTTP controllers and guards resolve a principal and permission. Domain services apply product policy and call the financial command gateway. The gateway commits the financial/product change to SQLite. For asynchronous work, the transaction also creates durable event intent; an outbox dispatcher schedules it into BullMQ over Aiven Valkey. The local async runtime constructs queues and workers in the NestJS process. EventInbox/local job/workflow records support dedupe or recovery where used by that consumer.

Socket.IO gateways use Valkey-backed distribution for scoped live projections. They do not replace a durable record or replay log. Market updates additionally have bounded buffer/channel semantics; consumers re-anchor from a REST snapshot.

Withdrawal uses existing AdminController, FinancialOperationsService and financial gateway. Admin approval finalizes the original applicable debit once; rejection releases any pending hold. Submission notifies Admin. The local withdrawal provider/settlement coordinator is not part of the active workflow; legacy workflow records remain readable but are not dispatched. Admin readback derives final-approval posting existence from Ledger; notification projection falls back to neutral text for historical approval events lacking amount/fee. These compatibility paths are read-only. Deposit remains manual receipt review and authorized credit. See [critical journeys](06-critical-journeys.md#manual-deposit-and-withdrawal).

Current source separates authenticated transfer capability readback from Wallet balances and command posting. The financial service delegates scope/asset policy to the SQLite command gateway; it must still check the actual transfer at submission. KYC decision writes target the current pending versioned review attempt; Public and Admin consume canonical status, including `MORE_INFO_REQUESTED`. Redis/Valkey reference fanout and durable queue retries are not SQLite settlement or audit evidence.

## Authority and unknowns

- Public session and Admin permission scopes are distinct.
- Backend permission guards remain authoritative regardless of Admin route/button visibility.
- Market-provider observations are inputs subject to freshness/provenance checks.
- Source imports and ServeStatic registration do not establish deployed Nginx routing, service topology, or process count; those require current deployment configuration.
- The term “local worker” describes a worker constructed by the API process in source, not a separate worker machine.

## Evidence anchors

- backend/src/app.module.ts — feature module composition.
- backend/src/financial/financial-operations.service.ts — Convert and manual financial command orchestration.
- backend/src/sqlite/sqlite-financial-command.gateway.ts — financial mutation gateway including Binary settlement.
- backend/src/sqlite/sqlite-prisma.service.ts — local SQLite adapter configuration.
- backend/src/events/event-outbox.service.ts and event-outbox.scheduler.ts — outbox dispatch.
- backend/src/jobs/local-async-runtime.service.ts — in-process BullMQ queue/worker construction.
- backend/src/jobs/local-durable-job.store.ts, local-workflow.store.ts and local-workflow.coordinator.ts — recovery records and coordination.
- backend/src/binary/binary-settlement.scheduler.ts and binary.service.ts — expiry scan and settlement orchestration.
- backend/src/gateways — realtime namespace/gateway owners.
- backend/prisma/schema.sqlite.prisma and backend/src/jobs/local-durable-job.schema.sql — persistence definitions.
