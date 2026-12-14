# SQLite, financial records, and local async state

## Architectural claim

SQLite is NEXI’s local durable application and financial system of record. Prisma schema and migrations describe its structure. Foreign keys represent actual schema relationships; scalar IDs, keys, and correlation values are application lineage unless an explicit relation exists.

![Selected financial ER view](rendered/sqlite-financial-core.svg)

![Market and asynchronous-record view](rendered/sqlite-market-async.svg)

## Record classes

| Class | Examples | Meaning |
|---|---|---|
| Financial authority | LedgerAccount, LedgerPosting, Gate2ConversionQuote, Gate2BinaryPosition, Gate2SpotOrder, Gate2Withdrawal | Durable account/product state; precise constraints come from schema plus applied migrations. |
| User-visible history/projection | Activity, market observations/klines, messages | Queryable history or projection. Correlation to a posting does not make the record a posting. |
| Handoff/recovery metadata | EventOutbox, EventInbox, LocalDurableJob, LocalWorkflow | Durable async state held in SQLite; not another ledger and not separate services. |
| Delivery/cache | BullMQ jobs, Valkey streams/cache, Socket.IO messages | Transport/projection mechanisms; not durable accounting truth. |

## Transaction and async boundary

The local adapter configures SQLite WAL, FULL synchronous mode, foreign-key enforcement and a busy timeout. Critical financial commands use SQLite transaction boundaries in the command gateway. A committed command is durable before its outbox intent is dispatched. The dispatcher hands work to BullMQ via Aiven Valkey; queues/workers are constructed inside the NestJS local runtime. EventInbox and local job/workflow records support dedupe/recovery on the paths that use them; consumers still need idempotent domain effects.

For normal market-based Binary expiry, the source scheduler finds due work under a distributed Valkey lease. BinaryService resolves a valid expiry quote and calls an atomic settlement command. If required market evidence is unavailable, the source retains retryable delayed state rather than inventing a price.

Manual Withdrawal binds the original MAIN reservation to request-specific settlement/posting identity; operator transaction reference is evidence, not a global uniqueness rule. Approval and additional review retain reserve; valid release or verified manual completion changes its lifecycle. Preserve FINANCE-only Mining; historical accounting discrepancies are evidence questions, not authority to rewrite postings.

## Schema scope and limits

The selected ER views show key records and explicit relations only. The current Prisma schema contains 98 model declarations and 42 enum declarations; these are source declarations, not a count of tables in a particular live database. The schema filename schema.d1.prisma is historical naming: the datasource/provider and application adapter in this path are local SQLite. No live rows, balances or PII were read for the atlas.

- An explicit Prisma relation may generate a database constraint through the migration.
- A scalar posting ID, correlation ID, outbox aggregate ID or payload reference is not automatically an FK.
- Outbox/queue/socket records must not be drawn as accounting entries.
- Full database inventories belong in schema/migration tooling and runtime evidence, not in a manually maintained architecture figure.

## Evidence anchors

- backend/prisma/schema.d1.prisma — model, enum and relation declarations. MarketPair.status uses AssetLifecycleStatus (ACTIVE, MAINTENANCE, INACTIVE).
- backend/src/jobs/local-durable-job.schema.sql and local-workflow.schema.sql — VPS SQLite async tables; these are not Prisma migrations and are not D1 schemas.
- backend/src/d1/d1-prisma.service.ts — SQLite connection and pragmas.
- backend/src/d1/d1-financial-command.gateway.ts — transactional domain commands.
- backend/src/events/event-outbox.service.ts and event-outbox.scheduler.ts — durable handoff.
- backend/src/jobs/local-durable-job.store.ts, local-workflow.store.ts, local-workflow.coordinator.ts — recovery state.
- backend/src/jobs/durable-queue.transport.ts and local-async-runtime.service.ts — queue transport and process composition.
