# NEXI Platform Architecture Atlas

A source-grounded map of how Public, Admin, Backend, SQLite, local asynchronous work, Valkey, realtime, and market inputs cooperate. It supports engineering onboarding, architecture review, and change-impact tracing; it is not a second product-policy or release-status authority.

## Navigation by architectural question

| View | Question | Source |
|---|---|---|
| [Public frontend](01-public-frontend.md) | How do routes, provider state, API calls, and reconnectable market views compose? | source/public-frontend.d2 |
| [Backend platform](02-backend-platform.md) | Which NestJS owners authenticate, authorize, apply policy, commit, and dispatch? | source/backend-platform.d2 |
| [Admin console](03-admin-console.md) | How do workspaces, provider state, and server-side permissions fit? | source/admin-console.d2 |
| [SQLite and financial core](04-sqlite-data-and-financial-core.md) | Which records are durable truth, and how do accounting, outbox, and recovery relate? | source/sqlite-financial-core.puml; source/sqlite-market-async.puml |
| [Integrated platform](05-integrated-platform.md) | How do the domains and infrastructure boundaries connect? | source/platform-topology.d2 |
| [Critical journeys](06-critical-journeys.md) | How do Convert, Options expiry, Wallet Activity and manual Deposit/Withdrawal cross the boundaries? | source/convert-flow.puml; source/options-lifecycle.puml |

## System contract

26 December reconciliation: topology remains a three-surface single research environment. The retired BrowserStack/private QA campaign is no deployed architecture component. The atlas is source topology only; exact release and validated current acceptance reside in Current State and Product Acceptance. No graph or architecture diagram is a live financial receipt.

- Public and Admin are clients. They gather intent, hold presentation/query state, and request commands; they do not own financial policy or durable balances.
- NestJS is the authentication, authorization, product-policy, command, and read-model boundary.
- SQLite is durable product and financial state. Prisma schema/migrations and the local SQLite adapter own persistence. The active source uses SQLite names; historical migration identifiers remain unchanged.
- EventOutbox, EventInbox, durable-job, and workflow rows live in SQLite. They are records, not deployable services and not another ledger.
- The NestJS process creates local BullMQ queues/workers against Aiven Valkey. A separate worker deployment is not implied by these source modules.
- Socket.IO/Valkey distribute scoped projections and realtime updates. Delivery is not evidence of financial commit; reconnect paths re-read API snapshots.
- Market providers supply time-sensitive inputs with provenance/freshness. Market ticks are not ledger postings.
- Foreign-key relationships and application-level IDs/correlation are distinct. A scalar correlation field is not a database relation.

## Evidence rules

Diagrams are checked-in models of selected source behavior. Their anchors identify current files, not proof of every dynamic runtime edge. The evidence manifest hashes the reviewed documentation/model inputs and code anchors, and records reproducible census counts; it establishes source identity, not deployment or acceptance. Where source cannot prove behavior, the page labels the gap.

Architecture documents describe durable boundaries and mechanisms. Volatile deployment facts, acceptance counts, checkpoint dispositions, and release health remain in [NEXI_CURRENT_STATE.md](../../../NEXI_CURRENT_STATE.md), [product acceptance](../../quality/NEXI_PRODUCT_ACCEPTANCE.md), and dated release receipts. This Atlas intentionally does not restate those facts.

## Cross-domain invariants

1. Client command → server authorization/policy → atomic persistence → response/projection.
2. A successful financial outcome crosses the SQLite transaction boundary; queue/socket delivery is downstream.
3. Retry safety comes from server/database idempotency semantics, never from browser behavior alone.
4. Admin visibility does not grant permission; backend guards are authoritative.
5. Provider observation freshness and sequence matter for price-dependent product decisions.
6. Each view states one abstraction and omits relationships it cannot prove.

## Component census definition

The checked source census is explicit about its unit: 66 TSX files under frontend/app, 15 page.tsx entrypoints, four Next.js route.ts handlers, and 131 named uppercase function/const declarations whose AST bodies include JSX. The last number includes pages, loading/error/helper declarations and is not a count of unique mounted React components or third-party components. Backend counts describe source files by suffix, not capabilities/services. Admin counts describe route files, not products or permissions. See the domain pages before using counts.

The Atlas describes component ownership and data flow. Source identity is recorded in its evidence manifest; approved behavior and any implementation deviations are maintained in the Product Operating Model, API operation map and current state.

## Regenerate

From this directory, after a reviewed source edit run make evidence, then make render. Make validate checks LikeC4, D2 and PlantUML syntax plus anchor hashes; make render regenerates SVGs; make evidence refreshes input hashes and census counts. Generated SVGs are outputs, not source anchors. These are documentation operations only: no NEXI app tests/build, service, database, browser or deployment actions.

## Authorities

- [System architecture](../NEXI_SYSTEM_ARCHITECTURE.md) — durable system boundaries.
- [Product operating model](../NEXI_PRODUCT_OPERATING_MODEL.md) — product rules and source authority.
- [OpenAPI](../../contracts/openapi.json) and [operation map](../../contracts/NEXI_API_OPERATION_MAP.md) — operation-level contracts.
- [Current-state checkpoint](../../../NEXI_CURRENT_STATE.md) and [acceptance record](../../quality/NEXI_PRODUCT_ACCEPTANCE.md) — changing operational/customer evidence.
- [Graphify runbook](../../operations/NEXI_GRAPHIFY_CLOUD_CLI_MCPC_RUNBOOK_20261116.md) — local graph query and revision-aware staged refresh.

Visual design uses C4 for stable system/container boundaries, D2 for domain and platform topology, PlantUML for behavioral and relational semantics. Sources: [C4](https://c4model.com/), [LikeC4](https://likec4.dev/), [D2](https://d2lang.com/), [PlantUML](https://plantuml.com/).
