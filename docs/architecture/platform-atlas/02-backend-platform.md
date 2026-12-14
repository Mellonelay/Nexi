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
| Atomic mutation | D1FinancialCommandGateway and SQLite adapter | Transactional account, posting and product-state changes |
| Product domains | Wallet, Spot/Margin, Binary, Mining, Loans, deposit/withdrawal, Convert | Product-specific state machines and invariants |
| Admin operations | Admin/product configuration modules | Privileged review/configuration guarded by server permissions |
| Market data | Provider/market modules | Normalize source, observation time, freshness and sequence |
| Async/recovery | EventOutbox, local jobs/workflows, BullMQ adapters | Durable handoff records, retry and consumer recovery |
| Realtime | Socket.IO gateways and adapter | Authenticated subscriptions and projections |

## Command and event mechanics

HTTP controllers and guards resolve a principal and permission. Domain services apply product policy and call the financial command gateway. The gateway commits the financial/product change to SQLite. For asynchronous work, the transaction also creates durable event intent; an outbox dispatcher schedules it into BullMQ over Aiven Valkey. The local async runtime constructs queues and workers in the NestJS process. EventInbox/local job/workflow records support dedupe or recovery where used by that consumer.

Socket.IO gateways use Valkey-backed distribution for scoped live projections. They do not replace a durable record or replay log. Market updates additionally have bounded buffer/channel semantics; consumers re-anchor from a REST snapshot.

Withdrawal uses existing AdminController, FinancialOperationsService and financial gateway. Approved target: Admin approval finalizes original applicable debit once, rejection releases any pending hold; notify Admin on submission. Current source at ddc9d9ca46bae053a0ebf5296082666b7638c7c7 still includes the extra post-approval payment-recording workflow; it is not the approved behavior. Correct that mismatch only in a separately authorized source phase. Deposit remains manual receipt review and authorized credit. See [critical journeys](06-critical-journeys.md#manual-deposit-and-withdrawal).

## Authority and unknowns

- Public session and Admin permission scopes are distinct.
- Backend permission guards remain authoritative regardless of Admin route/button visibility.
- Market-provider observations are inputs subject to freshness/provenance checks.
- Source imports and ServeStatic registration do not establish deployed Nginx routing, service topology, or process count; those require current deployment configuration.
- The term “local worker” describes a worker constructed by the API process in source, not a separate worker machine.

## Evidence anchors

- backend/src/app.module.ts — feature module composition.
- backend/src/financial/financial-operations.service.ts — Convert and manual financial command orchestration.
- backend/src/d1/d1-financial-command.gateway.ts — financial mutation gateway including Binary settlement.
- backend/src/d1/d1-prisma.service.ts — local SQLite adapter configuration.
- backend/src/events/event-outbox.service.ts and event-outbox.scheduler.ts — outbox dispatch.
- backend/src/jobs/local-async-runtime.service.ts — in-process BullMQ queue/worker construction.
- backend/src/jobs/local-durable-job.store.ts, local-workflow.store.ts and local-workflow.coordinator.ts — recovery records and coordination.
- backend/src/binary/binary-settlement.scheduler.ts and binary.service.ts — expiry scan and settlement orchestration.
- backend/src/gateways — realtime namespace/gateway owners.
- backend/prisma/schema.d1.prisma and backend/prisma/schema/local-durable-job.schema.sql — persistence definitions.
