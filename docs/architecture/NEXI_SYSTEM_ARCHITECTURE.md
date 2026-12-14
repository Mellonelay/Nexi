# NEXI — maintained three-surface architecture

**Reconciled 2026-12-14 — platform boundaries, authority and cross-surface behavior.** This document describes stable NEXI architecture and ownership rules. The [Platform Architecture Atlas](platform-atlas/README.md) carries source-linked Public, Backend, Admin, SQLite and integrated views. Owner-approved behavior is in the product operating model; revision-specific deployment and acceptance evidence remain in their canonical records. Verify source-linked claims against the source revision named in the atlas manifest.

## Specification navigation

- [Product operating model](NEXI_PRODUCT_OPERATING_MODEL.md) owns approved feature behavior, user and operator entry points, command expectations, failure paths and recovery. The architecture atlas owns cross-surface component and data-flow views.
- [API operation and consumer map](../contracts/NEXI_API_OPERATION_MAP.md) owns the current static reconciliation of every documented operation to source wiring, guards, input types, delegate and literal client evidence.
- [Financial invariants and persisted lifecycles](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md#persisted-lifecycles-and-reconciliation-anchors) owns economic policy, traceable compensation and authoritative persisted state.
- [Unified product acceptance](../quality/NEXI_PRODUCT_ACCEPTANCE.md) owns current criteria and results. The embedded index preserves historical traceability for the original IDs; that baseline is not the full scope.

Release-specific source, artifact and runtime identities are maintained in [NEXI_CURRENT_STATE.md](../../NEXI_CURRENT_STATE.md) and its linked receipt; this architecture document does not duplicate dated release status. The application source revision, current documentation-only Git HEAD, active staging artifacts and production-authority acceptance are separate states. Backend alone opens the canonical SQLite file; Public and Admin use the API. For release source synchronization and exact canonical roots, follow the four AGENTS.md files and the current release receipt.

Market transport boundary: quote and Kline state is persisted through the Backend SQLite path. Market quote/Kline/reference events are published to Valkey channels; best-effort trade/depth events pass through a bounded in-memory queue and may be dropped under saturation. The NestJS gateway forwards channel events through Socket.IO. The Redis Streams adapter is Socket.IO cross-instance transport, not a durable market-event journal. Public reconnect/overflow re-anchors chart state to REST history; exact missed trade/depth replay is not guaranteed. Operational incident state and provider availability belong in NEXI_CURRENT_STATE.md and the applicable release/incident evidence.

Historical Fallow 3.42.0 receipt (captured 2026-11-19 on its recorded c7f64d8 checkout) reported zero import-cycle or cross-surface boundary findings with the repository configuration. This is not a current-HEAD result. The checkout intentionally lacks a root node_modules; the Backend/Public/Admin workspaces instead link to separate verified shared stores under `/srv/nexi`. Root-scoped Fallow resolver warnings are tooling context, not evidence of broken dependencies; changed-code findings require independent source impact evidence. Earlier Graphify path and reverse-impact results recorded against the c7f64d8-era source located FinancialHttpModule → FinancialOperationsController → FinancialOperationsService and MarketKlineQueryService → Kline controller/module. They describe that graph/source snapshot only and must be rechecked against a revision-matched graph and current source before use.

### Architecture specification coverage

| Blueprint scope | Maintained specification and proof boundary |
|---|---|
| Parts I–II, architecture authority and correctness, §§1–8 | This document and the architecture atlas own context, containers, components, deployment boundaries and the evidence model. Current state owns dated source, test and release identities. |
| Part III, financial workflow method, §§9–12 | The source-traced sequences and financial invariants explain authenticated intent, atomic transfers, reserve/debit/credit, errors, replay and application versus declared schema relationships. Product domains define UI behavior. |
| Part IV, 15 product domains, §§13–27 | The product operating model gives each domain an outcome, UI/owner source, command or read boundary, state and recovery. Actual feature availability and deployment are evidence-qualified. |
| Part V, product contracts, §§28–34 | The OpenAPI artifact and API operation map own operation-level source reconciliation. Consumer annotations are navigation evidence, not a guarantee of complete client coverage. Public design and the Admin operator guide retain their own authority. Financial state, declared relations, durable job recovery and runtime boundaries are described here and in the architecture atlas. |
| Part VI, requirements, journeys and evidence, §§35–39 | The 18 journeys describe operation and recovery. The 113 tracked IDs have exact requirement wording and separate domain, journey and API/evidence locators. No status advances without the relevant proof. |
| Appendices A–D | The documentation index lists authority owners. Source provenance belongs beside the relevant atlas view or API mapping. The unified acceptance record owns criteria, regression seeds and proof dispositions. |

## Product identity

NEXI is a single-environment research and educational reconstruction of DEXI. Client, customer, user, deposit, withdrawal and trading are product-model terms; production-style describes engineering and presentation quality, not a commercial customer platform. The same Backend, Public, Admin, SQLite and Ledger architecture supports the research workflows. Do not introduce a second deployment environment, database, Ledger engine, Admin application or settlement engine.

## Deployment and ownership
| Surface | Source | Runtime owner | Responsibility |
|---|---|---|---|
| Customer | `frontend/` Next.js 16/React 19 App Router | `/srv/nexi/public/current` / `nexi-public.service` | Mobile-first Web3 DApp-browser UI, SIWE, markets/charts, wallet, trading, Finance and messaging |
| Operator | `Admin/` React/TanStack Router/Start, Vite/Nitro | `/srv/nexi/admin/current` / `nexi-admin.service` | Permission-aware desktop administration and authenticated API consumption |
| API | `backend/` NestJS 12, Prisma 7, native SQLite | `/srv/nexi/backend/dist` / `nexi-api.service` | Domain authority, transaction policy, Ledger/audit/outbox, REST and realtime |

Name.com DNS and VPS Nginx route www.nexitrading.app, admin.nexitrading.app, and api.nexitrading.app. Backend owns the local SQLite file opened by its configured path; the active file identity and path are revision-specific runtime facts maintained in NEXI_CURRENT_STATE.md and release evidence. D1PrismaService, d1_* source identifiers and d1_migrations preserve compatibility names; Cloudflare Worker/D1 are not NEXI's live application/financial runtime.

Prisma 7 and the native `better-sqlite3` gateway address the **same** durable store. `LedgerAccount`/`LedgerPosting`, business-state tables, user Activity and `EventOutbox`/`EventInbox` supply authoritative accounting, readback and durable intent. `LocalDurableJob*` and `LocalWorkflow*` persist dispatch/recovery state; these are workflow records, not a separate accounting Journal. BullMQ 6 / Aiven Valkey transports work and Socket.IO projects events; neither creates financial truth or guarantees exactly-once delivery. KYC/proof files require private access and verified provenance.

```mermaid
flowchart TD
 P[Public Next.js] --> N[VPS Nginx]
 A[Admin TanStack] --> N
 N --> API[NestJS auth / DTO / domain policies]
 API --> TX[Prisma + native SQLite transaction gateway]
 TX --> DB[(SQLite: business state + Ledger)]
 TX --> O[Audit / Activity / Outbox / Inbox / workflow journal]
 O --> Q[BullMQ / Valkey: retries and transport]
 API --> WS[Socket.IO post-commit projection]
 WS --> P
 WS --> A
 API --> RD[Authenticated REST/readback]
 RD --> P
 RD --> A
```

## Framework integration and adoption boundaries

These decisions are based on the current source at the reviewed checkout; they describe source integration, not proof that every behavior has passed runtime acceptance.

| Boundary | Current integration | Adoption rule |
|---|---|---|
| Next.js Public ↔ NestJS API | Separate Public and API origins; Public owns rendering and browser state, NestJS owns API policy and financial commands. The NestJS Next.js recipe also documents a same-origin rewrite/BFF option. | Keep NEXI's current topology unless observed cookie, deployment or network behavior establishes a concrete benefit from changing it. The recipe is an option, not a monorepo or rewrite requirement. |
| OpenAPI ↔ Public/Admin | NestJS generates the checked-in OpenAPI snapshot; CI checks the snapshot and generated declarations. Hey API emits TypeScript declarations into shared/contracts/generated; Public and Admin import generated types for selected response models. | This is partial compile-time contract sharing, not a generated SDK, runtime validator or complete consumer mapping. Extend types at source-traced callsites; keep NestJS DTO validation authoritative and reconcile decimal strings, authorization, errors, idempotency and state semantics explicitly. |
| Prisma ↔ SQLite | Prisma 7 and the native SQLite adapter share the Backend's canonical database with the existing IMMEDIATE transaction gateway. The bridge owns the ordered financial commit; current durability settings include WAL and FULL synchronous mode. | Preserve the existing transaction owner and durability profile. Do not switch to NORMAL or replace ordered bridge commands with ORM transactions without measured evidence and equivalence proof. |
| SQLite jobs ↔ BullMQ | The local async service uses BullMQ Queue/Worker directly; SQLite outbox, Inbox and durable job/workflow records retain accepted work and recovery state. | NestJS's BullMQ module is an optional lifecycle/DI refactor, not a durability feature. Consider it only if it preserves conditional startup, schema checks, SQLite fencing and current recovery behavior. |
| Valkey ↔ Socket.IO ↔ clients | Redis Streams adapter retains maxLen 10000 for cross-instance transport; buffered connection-state replay is disabled for the shared server because it could restore private rooms before fresh authorization. Public chart recovery re-anchors to REST. | Stream limits and packet recovery do not recover events already dropped by Backend's bounded in-memory market queue. Treat sockets as projections and read REST for authoritative state. |
| Provider HTTP ↔ NestJS | Provider adapters own external market calls and their current timeout/retry behavior. NestJS documents injectable HTTP and resilience policies. | Consolidate transport policy only for a demonstrated repeated failure mode. Never apply blind retries to financial mutations; preserve intent keys and reconcile uncertain outcomes through authoritative reads. |
| TanStack Admin ↔ NestJS authorization | TanStack owns operator navigation and query state; NestJS route guards and permission checks own authorization. | Route `beforeLoad` may improve navigation behavior, but it cannot replace or weaken Backend authorization. |

Framework examples and package features are candidates to evaluate against these boundaries, exact installed versions and current source. Installing or adopting a framework wrapper does not by itself establish cross-surface correctness.

## Canonical producer -> consumer and financial invariant
1. Public wallet/customer or permissioned Admin submits an immutable intent and explicit original-request identity.
2. NestJS authenticates, authorizes and validates state/configuration, balances, ownership, asset/precision and replay/mismatch guards.
3. Coordinated SQLite write commits domain record, balanced Ledger effect, durable audit/Activity/Outbox as applicable; failures are not success-shaped.
4. Worker delivery is at least once; retry checks durable original intent/Inbox and must not double-post. Socket updates are advisory; clients reconcile persisted REST/readbacks.
5. Public and Admin present one truthful status for the same command, account, amount, asset, direction and receipt. An HTTP 200, UI toast, structural graph path or single Ledger row does not establish whole-user-flow correctness.

## Source-domain ownership
| Capability | NestJS owner | Public / Admin consumer |
|---|---|---|
| SIWE, account/session and permissions | `auth/`, `users/`, `profile/`, `referral-vip/` | login/settings; Admin Clients (integrated sessions) |
| Market catalog, 53 identities, quote/Klines | `market/` | Quotes/Asset Detail/Spot/Options; Admin assets/market-feeds |
| Wallet, deposit, withdrawal, transfer and Convert | `wallet/`, `financial/`, `conversion/`, `ledger/`, `d1/` | Wallet/Activity; Admin networks/deposits/withdrawals/ledger |
| Spot and isolated Margin | `spot/`, local financial command gateway | Spot/Margin/orders; Admin Spot & Margin |
| Options/Binary and controlled research | `binary/`, `admin/`, `sandbox/`, settlement gateway | Options chart/positions; Admin Clients account default, Binary Ongoing position override and History & Settlements |
| Mining, Loans, referral/VIP | `mining/`, `loans/`, `referral-vip/`, `workflows/` | Finance; Admin product settings and audit |
| Messaging, notifications, Learn and support | `communications/`, `events/` | Customer panels; Admin messages/content/notifications |

Five customer-facing wallet scopes are Funding/MAIN, Spot, Margin, Options/BINARY and Finance. Options and user-transferable Margin cash are USDT-only, but liabilities and held assets are distinct; Finance commitments are not freely available. The 53 market symbols are **not** 53 custodial/deposit assets.

## Owner-approved Binary research architecture
The product model D05 owns the integrated Options research policy and dynamic duration/payout/stake/availability contract. One canonical BINARY Ledger and persisted accepted policy terms remain authoritative. RQ-01 retirement is source-qualified: migration 0023 removes the four legacy funding-origin columns only when all markers hold their exact defaults; no new funding category or old eligibility rule may be restored. Historical journals, genuine market settlement, actual-value protections and truthful simulation provenance are preserved. The deployed schema is unchanged pending the coordinated release. See D05 and the migration runbook.

Follow [Product Operating Model D05](NEXI_PRODUCT_OPERATING_MODEL.md) and [financial invariants](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md). Preserve actual operator authorization, accepted configuration/version, durable actor/reason and outcome audit, idempotency, expiry/terminal-state protection and shared reference-market isolation. Release and acceptance evidence belong in the [current state](../../NEXI_CURRENT_STATE.md) and [acceptance record](../quality/NEXI_PRODUCT_ACCEPTANCE.md).

[Maintained Admin control map](../admin/NEXI_ADMIN_CONTROL_ARCHITECTURE.png). The October 21 original is preserved in Git history. The chart projection is position-scoped; it must not modify shared market feeds.

## Current market architecture and proof limits
The market source separates bounded ticker/Kline processing from best-effort trade/depth. [MarketIngestService](../../backend/src/market/market-ingest.service.ts) uses a 256-entry reference queue and a ticker/Kline lane that can grow to 1,024 entries for closed Klines after replaceable data is exhausted. Its saturation counters and shutdown path explicitly allow drops, including closed Klines. MarketKline is unique on (pairId, interval, openTime), and pairId references MarketPair. [BinaryService](../../backend/src/binary/binary.service.ts) separately resolves an eligible expiry source or delays settlement, and persists price provenance. Research simulation has its own scoped path. Runtime saturation, recovery, freshness and financial-resource interference require deployed measurements. See the [market ADR](ADR-2026-11-18-NEXI-MARKET-DATA-RESOURCE-ARCHITECTURE.md).

## Architecture evidence and authority boundaries

Architecture claims are grounded in the current source tree, Prisma schema and migrations, applicable owner contracts, and deployment topology records. A source declaration establishes a source relationship; it does not by itself establish that a process is deployed or that a customer journey behaved as expected.

- The [Platform Architecture Atlas](platform-atlas/README.md) links each view to source files and distinguishes declared database relations from application correlations and transport edges.
- The [API operation map](../contracts/NEXI_API_OPERATION_MAP.md) owns endpoint-level route, DTO, guard and consumer reconciliation.
- The [current state](../../NEXI_CURRENT_STATE.md) and its release receipt own volatile source, artifact, service and environment identity.
- The [unified product acceptance record](../quality/NEXI_PRODUCT_ACCEPTANCE.md) owns acceptance criteria, dispositions and journey evidence.

This architecture document does not mirror per-run test results or acceptance counts. Keep source implementation, deployed runtime and authenticated product outcomes as separate evidence classes.

Reference owners: [root AGENTS](../../AGENTS.md), [financial invariants](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md), [source OpenAPI](../contracts/openapi.json), [operator guide](../admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md), [Public design](../../frontend/DESIGN.md), [operations](../operations/NEXI_VPS_SQLITE_BULLMQ_RUNBOOK.md).

Public layout and rendering ownership: RootClientRuntime measures the viewport; dashboard layout owns shared normal-flow shell and primary scroll; AppHeader/BottomNav own navigation; ModalSurface and SymbolSelector own overlay geometry; SafeBackButton owns restoration; TradingChart/RealtimeTradingChart own genuine chart instance, data and resize lifecycle; route components own financial presentation and compatible draft, not monetary authority. Backend owns durable quote, terms, permissions, balances, Activity, outcomes and operation recovery; provider/client state reconciles those. Installed Lightweight Charts 5.3.0, Next 16.4.5 and React 19.3.0 are verified versions, not license to assume newer APIs. Revision 2's numerical and visual targets have recorded scoped source closure at 1f59f2c; DESIGN remains the visual authority and actual rendered/device qualification is separate. See Platform Atlas Public view for source paths.


## Architecture and product operating specification

Source-derived architecture claims are anchored to the files listed in the Platform Architecture Atlas. Exact API operations are maintained in the OpenAPI document and operation map. Historical graph and service artifacts keep their own revision provenance; they are not substitutes for current source or current-state evidence.

### Six-layer architecture and evidence model

| Layer | Architecture question | Evidence owner |
|---|---|---|
| 1. Component | Which UI, controller, service or domain module owns the behavior? | Current source and the domain views in the Platform Architecture Atlas |
| 2. Integration | Which authenticated client, API contract, event or provider connects the owners? | OpenAPI snapshot, operation map and source callsites |
| 3. Business and financial | Which command boundary validates intent and commits durable business and Ledger state? | Backend financial invariants, SQLite schema and transaction source |
| 4. Interface | Which Public or Admin component presents the state and which data path updates it? | Public design system, Admin operator guide and frontend domain views |
| 5. End-to-end product | How does one actor action reach the durable record and return to each authorized surface? | Product operating model and acceptance record |
| 6. Operations and release | Which artifact, service, database and environment are active? | Current state, release receipt and operations runbooks |

A diagram, route list, graph edge, test receipt or health response proves only the relationship or observation it directly covers. Use the owning record for any broader claim. Architecture views describe source ownership and documented topology; they do not certify customer acceptance.

### C4 — system context and trust boundaries

```mermaid
flowchart LR
  Customer["Customer in Web3 DApp browser"] --> Public["NEXI Public"]
  Wallet["Ethereum mainnet wallet / SIWE signer"] <--> Customer
  Operator["Authorized Admin operator"] --> Admin["NEXI Admin"]
  Public --> Platform["NEXI platform boundary"]
  Admin --> Platform
  Providers["External market/quote providers"] --> Platform
  Chain["External chain / rail evidence"] -.-> Platform
  Platform --> Observer["Sentry / operational monitoring"]
```

Customer wallet signature authenticates an identity/session; it is **not** itself an on-chain transfer or economic posting. Customer authentication and the privileged Admin operator principal are distinct. Provider prices are reference inputs with provenance; they do not directly grant wallet spending authority. External rail settlement requires separate supported custody/chain proof.

### C4 — containers, owned state and post-commit readback

```mermaid
flowchart TB
  Browser["Web3 browser: Next.js Public"] --> Nginx["VPS Nginx HTTPS"]
  Operator["Operator browser: TanStack Admin"] --> Nginx
  Nginx --> API["NestJS REST controllers + Socket.IO"]
  API --> Auth["Guards, DTOs, role/ownership policy"]
  Auth --> Domains["Financial / Binary / Spot / Margin / Loans / Mining / Wallet"]
  Domains --> Gateway["One coordinated Prisma 7 + native SQLite financial gateway"]
  Gateway --> SQLite[("Durable SQLite: domain records, Ledger, Activity, Audit, Outbox/Inbox, workflow state")]
  SQLite --> Dispatch["Outbox dispatcher / workflow recovery journal"]
  Dispatch --> Queue["BullMQ 6 / Aiven Valkey transport"]
  Queue --> Worker["Idempotent domain workers"]
  Worker --> API
  API --> Readback["Scoped persisted REST read models"]
  Readback --> Nginx
  API -. "advisory post-commit" .-> Socket["Socket.IO"]
  Socket -.-> Browser
  Socket -.-> Operator
  Market["External market sources"] --> Ingest["Market provider adapters + bounded ingest"]
  Ingest --> API
```

The directional arrows represent architectural interactions, not a proof that all source consumers have been integration-tested. In particular the market ingestion buffers are **in-memory**, with best-effort shutdown grace, and are not crash-durable queues. Financial commands must not rely on Socket delivery or Valkey acknowledgment for authoritative completion.

### Deployment ownership and release identity

```mermaid
flowchart LR
  DNS["DNS"] --> NG["Nginx on VPS"]
  NG --> PUB["nexi-public.service /srv/nexi/public/current"]
  NG --> ADM["nexi-admin.service /srv/nexi/admin/current"]
  NG --> BACK["nexi-api.service /srv/nexi/backend/dist"]
  BACK --> DB[("Backend-owned local SQLite file — protected durable DB")]
  BACK --> VK["Aiven Valkey"]
  BACK -.-> S["Sentry / traces"]
```

Runtime source revision, installed package tree, built artifact, service process command, deployed release/Sentry identifier and acceptance screenshots are **separate identities**. Backend, Public and Admin each retain their own release dependency store under /srv/nexi. Development checkout node_modules links point to separate lock-aligned stores at ~/.cache/nexi-dev-deps-20261202/{backend,Admin,frontend}/node_modules. Development Node 24.22.0 is separate from the historical release runtime identities; never infer installed ABI compatibility from the symlink alone. The historical `/srv/nexi/backend/current` symlink was observed dangling in an earlier read-only audit, while the API service ran from `/srv/nexi/backend/dist/src/main.js`; the symlink alone does not prove downtime. Never infer new source deployment from the Git HEAD.

### C4 — Backend components and trust transitions

```mermaid
flowchart TD
  P["Public wallet session"] --> H["Public HTTP guard and DTO boundary"]
  A["Admin operator session"] --> R["Admin auth surface, role and permission checks"]
  H --> D["NestJS domain modules"]
  R --> D
  D --> F["Financial services and native SQLite command gateway"]
  D --> M["Market authority, Klines and provider routing"]
  F --> S[("SQLite domain and Ledger; workflow journal")]
  F --> E["Committed outbox and durable job handoff"]
  E --> W["BullMQ workers and Inbox"]
  W --> N["Scoped Socket.IO or notification projection"]
  D --> Q["Authenticated REST read models"]
  S --> Q
```

Public wallet and Admin requests have independent principals. The [bootstrap](../../backend/src/main.ts) configures credentialed CORS from runtime origins, DTO transformation, field whitelisting and rejection of unknown fields. [Auth surface guard](../../backend/src/auth/auth-surface.guard.ts) and [Admin permission guard](../../backend/src/admin/admin-permission.guard.ts) enforce surface/permission metadata. [Communications gateway](../../backend/src/communications/communications.gateway.ts) joins authenticated user/session rooms and separately permissioned Admin rooms. Private KYC/proof paths are scoped. Worker events never grant authority to submit a monetary command. Shared market ingestion and settlement price authority use separate contracts. The [operation map](../contracts/NEXI_API_OPERATION_MAP.md) identifies registered source handlers and explicit guard metadata.

### Backend component ownership — real entry points

| Component | Current source entry point | Boundary and selected confirmed behavior |
|---|---|---|
| Identity | `backend/src/auth/auth.controller.ts`, `auth/wallet-auth.service.ts`, `auth/auth-session.service.ts` | SIWE challenge/verify and session policies; verify actual nonce, origin, chain and expiration per route |
| Wallet and ledger read | `backend/src/wallet/wallet.controller.ts`, `wallet/wallet.service.ts`, `ledger/ledger-authority.service.ts` | User/account scoped read models and paired posting gateway |
| Financial operations | `backend/src/financial/financial-operations.controller.ts:40-225`, `financial-operations.service.ts:72-280` | Sensitive-action withdrawal guard; account-transfer and Convert quote/accept commands |
| SQLite authority | `backend/src/d1/d1-financial-command.gateway.ts`, `d1/local-sqlite-bridge.service.ts` | `pairedTransfer`, reserve/settle and Ledger/Idempotency records; legacy “D1” is a source name, not Cloudflare |
| Spot | `backend/src/spot/spot.controller.ts:20-145`, `spot/spot.service.ts:27-70` | Original `idempotencyKey` replay and immutable order terms, internal matching and cancel |
| Isolated Margin | `backend/src/spot/margin.controller.ts:31-180`, `spot/margin.service.ts:33-285` | Margin account transfer, position, cancel-pending, close/liquidation handlers |
| Binary | `backend/src/binary/binary.controller.ts:15-90`, `binary/binary.service.ts:29-170` | Open/settle, delayed quote, isolated sandbox/provider provenance, atomic settle gateway |
| Research governance | backend/src/admin/admin.controller.ts, admin/admin.service.ts | Integrated account default and active-position override; retired funding-origin eligibility must not be restored; D05 and source-qualified RQ-01 govern the unified research account, with disclosed simulation provenance, actual-value protections, actor/reason, audit and active-position/version guard |
| Mining and Loans | `backend/src/mining/mining.controller.ts`, `loans/loans.controller.ts` | Plan/subscription/redemption; application/approval/repay, separately guarded Admin paths |
| Messaging | `backend/src/communications/communications.controller.ts:79-175` | Canonical `/communications/support/messages`; obsolete recipient-selected POST intentionally returns 410 |
| Market data | backend/src/market/market-public.controller.ts, market-kline.controller.ts and market-ingest.service.ts | SQLite-backed quote/Kline reads plus best-effort reference trade/depth; Valkey channels → MarketGateway → Socket.IO; no implied execution or settlement price |
| Events | `backend/src/events/event-outbox.service.ts:53-112` | Claims committed Outbox rows and attempts publication; stable row identity on retry |

FinancialHttpModule imports AuthModule and FinancialOperationsModule. FinancialOperationsModule imports LedgerModule and D1PrismaModule and exports the policy service. AdminModule imports that policy module for privileged operations. LocalAsyncModule imports EventsModule and WorkflowCommandsModule for event and workflow handling. MarketModule imports BinaryModule. A static walk from AppModule found 30 reachable local module declarations and 103 explicit local module import edges without a cycle. ContractModule was the only local declaration outside that traversal. This check covers explicit module imports. Runtime provider resolution and dynamic dependencies remain separate.

### Real source-traced financial sequences

**Same-user Funding → Spot account transfer** (source-confirmed command path):

```mermaid
sequenceDiagram
  actor U as Customer
  participant P as Public Wallet
  participant C as FinancialOperationsController
  participant S as FinancialOperationsService
  participant G as SQLite command gateway
  participant L as Ledger and durable records
  participant A as Admin operator
  participant R as Wallet and Admin read APIs
  U->>P: Review same-owner amount, asset, source/destination
  P->>C: POST /financial/account-transfers + idempotencyKey
  C->>S: JWT owner / validated DTO
  S->>S: Validate five scopes, distinct accounts, decimal, asset support
  S->>G: pairedTransfer(debitAccountId, creditAccountId, original key)
  G->>L: Coordinated source/debit and destination/credit effects
  G-->>S: Posting IDs and replay status
  S->>G: Read source/destination balances
  S-->>P: transfer, balances, postings, replayed
  P->>R: Refresh wallet and Activity by original intent
  A->>R: Read ledger independently through the guarded Admin API
  Note over P,A: On lost response, query the original intent before retrying
```

**CONFIRMED.** [FinancialOperationsController](../../backend/src/financial/financial-operations.controller.ts) requires JWT and the Public auth surface, taking the owner from the authenticated request. The [service](../../backend/src/financial/financial-operations.service.ts) checks both scopes and decimal amount and resolves eligible accounts for that owner. [The gateway](../../backend/src/d1/d1-financial-command.gateway.ts) checks the replayed posting identity and immutable terms, fences balance changes, and submits both posting legs, audit, Activity and the transfer outbox event in one [native SQLite immediate transaction](../../backend/src/d1/local-sqlite-bridge.service.ts). The service returns posting IDs and balance strings. Its total is available plus locked for this response. [TransferModal](../../frontend/app/dashboard/wallet/components/TransferModal.tsx) checks the returned terms and receipt and, after an ambiguous response, looks up same-owner completion in Activity by the original key. [Admin Ledger](../../Admin/src/admin/data/nexi-api-provider.ts) is a separate guarded readback. Customer-to-customer transfers additionally persist a Gate2InternalTransfer record and recipient audit.

**Customer-to-customer transfer** is a **different** command: `POST /financial/transfers` → `FinancialOperationsService.transfer:230-249` resolves a recipient user/code, prohibits self-transfer, checks replay ownership/terms and executes `pairedTransfer`. Distinct user identity, recipient visibility and audit require independent negative tests.

**Convert** is explicitly two-phase: `POST /financial/conversion/quote` → `createConversionQuote:251-266`; `POST /financial/conversion/accept` → `acceptConversion:269-280` with quote ownership, accepted-key replay, OPEN/expiry validation and gateway `acceptConversion`. The quote and acceptance are scoped to Funding (MAIN) or Spot (SPOT); migration 0022 preserves selected scope and defaults prior quotes to Funding. A two-leg USDT pricing fallback prices one customer conversion without an intermediate USDT posting. Quote presence alone is **not** an accepted economic exchange. Source-supported pair enumeration getConversionPairs:285-338 covers every active, trading-enabled asset in the canonical supported crypto catalog (the current catalog contains 17 crypto entries) plus USDT, when a configured rate or direct/inverse market quote exists; a two-leg USDT market fallback can price crypto-to-crypto without an intermediate USDT posting. This catalog count describes current inventory, not an owner-imposed product cap. Confirm accepted two-asset Ledger/Activity deltas independently; zero separate commission does not imply zero spread.

**Withdrawal**: Public submits a withdrawal request; Admin is notified; Pending until Approve or Reject. Approve finalizes the applicable Funding debit once, including the existing configured fee, and shows Approved. Reject shows Rejected without a final debit. External wallet payment is outside NEXI. Existing financial controller/service, Admin guarded decision and Ledger gateway remain the owners. Preserve original reserve/once-only debit or release, audit, Activity and notification. Current source at ddc9d9ca46bae053a0ebf5296082666b7638c7c7 still includes the extra post-approval payment-recording workflow; it is not the approved behavior. Correct that mismatch only in a separately authorized source phase. The source-derived API map still records the existing complete/fail routes; their existence is not product authority. No external transfer assertion.

**Deposit**: Active Admin-configured destination/network, scoped proof submission and keyed claim precede manual review. Admin Accept & credit records authorized approval and canonical Funding credit; rejection remains distinct. No automated blockchain monitoring or provider-readiness dependency. Verify actual destination and receipt; local credit is not independent chain observation.

**Spot**: `POST /spot/order` → `SpotService.placeOrder:27-57`; it queries the original order by key **before** re-evaluating a changing market protection price. Mismatched replay terms reject. Source `matchOrders:65-71` uses the internal gateway, `cancelOrder:59-63` calls durable cancel. The open order, partial-fill, fees and reserve-release state machine must be derived from `d1-financial-command.gateway.ts`, not from external Binance matching semantics. UI distinguishes requested notional from executed cost, fee asset, locked remainder and terminal fill/cancel; the source-defined readback contract distinguishes requested notional, execution value, fee asset and locked remainder.

**Binary**: POST /binary/position binds the accepted configuration version; stale terms require renewed review. Normal settlement uses approved expiry evidence or remains delayed. Owner-approved test-only Admin account defaults and version-fenced open-position overrides use one BINARY Ledger balance without funding-origin eligibility. RQ-01 source retirement/migration 0023 was source-qualified; preserve historical journals, exact once-only settlement, accepted terms, authorization, audit, actual-value protection and transparent simulated versus market provenance. Never restore STANDARD/SYNTHETIC/MIXED as active eligibility or overwrite shared reference prices. See D05. Live migration and fresh acceptance are separate. Posted WIN/LOSS and technical settlement delay/error remain distinct.

**Margin**: `/spot/margin/positions` and `/spot/margin/transfer` → `MarginService`. Track collateral, borrowed liability, position equity and liquidation separately; an accepted Spot reserve is not automatically margin collateral. Current source has pending cancellation and close paths; unapproved Margin interest charging must not be introduced; any authorized interest, risk configuration and live liquidation evidence must be checked against actual product terms.

**Mining and Loans**: `/mining/subscribe` and maturity-only `/mining/redeem` (no Public cancellation endpoint) and `/loans/apply|repay` are backend-owned commands with distinct Admin plan/approval endpoints. A subscription entitlement is not unrestricted spendable cash; loan principal is a liability. Mining `dailyYield` is an Admin-configured fractional daily rate; historical examples do not define mandatory economics. Inspected LoanService applies its configured `interestRate` once to principal for `durationDays`. Customer-facing Loan rate description and collateral valuation require evidence, not assumptions from blueprint examples.

### State ownership and recovery — conceptual, not new API enums

| Domain | Typical lifecycle / ambiguity | Required source-of-truth and recovery |
|---|---|---|
| Deposit | Proof submitted → manual verification/approval → credited or rejected | Configured destination, private receipt and canonical credit posting; no automated observation claim |
| Withdrawal | Request → Pending + Admin notification → Approve (final internal debit) or Reject (no final debit) | Original request/fee/hold if applicable, permissioned decision, exact posting, audit and readback. Current source at ddc9d9ca46bae053a0ebf5296082666b7638c7c7 still includes the extra post-approval payment-recording workflow; it is not the approved behavior. Correct that mismatch only in a separately authorized source phase. |
| Internal transfer | Draft → accepted → posted, rejected, or client-unknown | Same key + debit/credit posting IDs; query original after timeout |
| Convert | Quote OPEN → accepted/expired/rejected → posted conversion | Quote ID, acceptance key, rate/amounts and paired per-asset postings |
| Spot | OPEN ↔ PARTIALLY_FILLED → FILLED or CANCELED/REJECTED | Order/fill identities, actual price/qty/fees and only residual reserve released |
| Binary | OPEN → expiry processing/delayed → settled WIN/LOSS (equal price LOSS), with distinct retryable delay or technical ERROR and no DRAW/refund outcome | Immutable entry/expiry source, config, ledger result and Public/Admin state alignment |
| Margin | Pending/collateralized → open/closing/liquidating → closed/liquidated or recoverable pending | Position, debt, collateral, Ledger postings and Activity/workflow evidence; never erase outstanding liability |
| Mining | Entitlement → subscribe/commit → accrual → maturity → redemption | Subscription, principal commitment, earned reward and admin-configured terms |
| Loan | Application → review/approved/rejected → disbursed → accrual/repay/default | Loan and collateral IDs, principal liability, interest basis and repayment postings |
| Events/notifications | Outbox persisted → claim/attempt → publish/retry/dead letter → consumer replay | Durable Outbox/Inbox, scoped read model and resnapshot; delivery not finality |

These state words are an **architectural vocabulary**. Only current DTOs, model definitions and gateway transitions establish wire enum names. For timeout-after-commit, display **outcome unknown pending original-ID readback**, not retry-as-new. For failure-after-post, use a distinctly auditable compensating posting rather than removing history.

### Data authority and invariants

```mermaid
flowchart LR
  User["Customer identity"] --> Account["LedgerAccount: owner, scope, asset"]
  Account --> Posting["LedgerPosting: reference + deltas"]
  Command["Original financial intent / idempotency"] --> Posting
  Command --> Domain["Order / position / transfer / conversion / loan / withdrawal"]
  Domain --> Journal["Workflow/dispatch recovery records / Activity"]
  Domain --> Outbox["EventOutbox"]
  Outbox --> Inbox["EventInbox / at-least-once consumer"]
  Domain --> Audit["AdminAuditLog when privileged"]
```

The diagram shows application associations. The [schema-backed relationships](#schema-backed-sqlite-entity-relationships-and-exact-state-vocabulary) below give the SQL foreign-key and unique-key boundaries. Policy remains with [financial integrity](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md).

### API contract and consumer reconciliation

The [operation map](../contracts/NEXI_API_OPERATION_MAP.md) matches the 253-path/279-operation current artifact to 279 handler locators reachable from AppModule, and records the exact inputs, guard decorations, delegates and literal client candidates. Four decorated legacy /lever routes belong to an unwired ContractModule. The previous GET /auth/profile match came from a comment. The map records the currency, Mining and Loan decimal schema discrepancies and distinguishes 410 compatibility routes from active product endpoints.

| Route contract (documented) | Controller/service source | Consumer / amount and failure policy |
|---|---|---|
| `POST /auth/wallet/challenge`, `/verify` | `auth/auth.controller.ts`, wallet auth | Public login/provider; chain 1, nonce/expiry and session re-read |
| `POST /financial/account-transfers` | `financial-operations.controller.ts:95-137` → service 182-227 | Public wallet; decimal string amounts, original key, posting IDs |
| `POST /financial/transfers` | controller 140-147 → service 230-249 | Recipient ID/code, ownership and immutable transfer terms |
| `GET /financial/withdrawal-capabilities`, `POST /financial/withdrawals` | controller 66-92 → service 72-90 | Network/fee/limits and sensitive-action authorization; internal capability independent of automated provider integration |
| `POST /financial/conversion/quote`, `/accept` | financial controller → service 251-280 | Quote vs posted state, expiry and key replay |
| `POST /spot/order`, `/cancel`, `GET /spot/orders/by-intent` | `spot.controller.ts`, `spot.service.ts:27-99` | Price, size, fill, reservation, replay/readback |
| `POST /binary/position`, `/settle`, `GET /binary/positions/*` | `binary.controller.ts`, `binary.service.ts` | Settlement provenance and economic-vs-processing status |
| `GET /market/prices|klines|depth|trades` | market public/Kline controllers, market services | Provider timestamp/freshness; reference data, not guaranteed liquidity |
| `POST /communications/support/messages` | `communications.controller.ts:102-113` | Persisted customer→operator support conversation |
| `POST /communications/messages` | `communications.controller.ts:150-159` | **Intentionally retired**, authenticated 410 Gone, not active messaging |
| `POST /loans/apply|repay`, `POST /mining/subscribe|redeem` | loan/mining controllers and services | Collateral/term/entitlement, liability and Activity receipts |
| `PATCH /admin/... research controls` | `admin.controller.ts` → `admin.service.ts:1966-2137` | Privileged Admin provider, actor/reason/idempotency/audit/version |

Primary Admin API consumer: `Admin/src/admin/data/nexi-api-provider.ts` (backend gateway, not an authority). Primary Public routes reside under `frontend/app/dashboard/`; `frontend/DESIGN.md` controls interaction and the provider/client call site must be checked for every changed route. The spot service’s decimal-string inputs and DTO transformation at other gateways must **not** be treated as automatically equivalent numerical contracts. Contract drift review needs method/path, decorator guards, input DTO, serializer/error, OpenAPI operation, typed consumer, unit/precision, replay semantics, and response state.

### Fifteen-domain product coverage map

| Domain / acceptance IDs | Customer or operator journey | Source owner + consumer and proof focus |
|---|---|---|
| 01 `NEXI-01-01…08` | Web3 connect → challenge → SIWE → onboarding; expired/changed wallet recovery | `auth/`, Public login/settings, Admin identity; actual DApp browser/session/chain 1 |
| 02 `NEXI-02-01…08` | Five accounts, exact available/locked/committed balances and Activity | `wallet/`, `ledger/`, Public Wallet, Admin ledger; readback vs postings |
| 03 `NEXI-03-01…08` | Network-supported deposit/proof; withdrawal Pending/Approve/Reject and notification | `financial/`, `wallet/`, Admin deposits/withdrawals; chain proof and fee/reserve |
| 04 `NEXI-04-01…08` | Same-owner and recipient transfer; quote→Convert acceptance | `financial/`, `conversion/`, SQLite gateway, Public Wallet; paired posting and original key |
| 05 `NEXI-05-01…10` | Binary side/duration/stake, expiry and outcome; research outcome provenance | `binary/`, `admin/`, Public Binary, Admin settlement; accepted config/provider provenance |
| 06 `NEXI-06-01…08` | Spot market/limit, open/partial fill/cancel, fee and Activity | `spot/`, gateway, Public Spot, Admin Spot; quantity vs actual fill and reserves |
| 07 `NEXI-07-01…07` | Margin funding, leverage/collateral, risk/close/liquidation | `spot/margin.*`, Public Spot/Margin, Admin exposure; debt/collateral and recovery |
| 08 `NEXI-08-01…07` | Mining/Earn plan subscription, entitlement; Loan application/repayment | `mining/`, `loans/`, Admin plans and Finance; rate units/liabilities |
| 09 `NEXI-09-01…08` | Unread bell/panel, persisted notifications, reconnect | `events/`, `communications/`, Public notifications, Admin notifications; durable event ID |
| 10 `NEXI-10-01…07` | Customer support conversation and Admin reply | `communications/`, Public Messages/Support, Admin Messages; scoped message ID/attachment |
| 11 `NEXI-11-01…07` | 53 symbol catalog, Klines, chart intervals/indicators and stale state | `market/`, Public charts, Admin feeds; reference provenance, bounded queues |
| 12 `NEXI-12-01…06` | Profile, SIWE session/security, KYC, referrals/VIP | `profile/`, `auth/`, `kyc/`, `referral-vip/`; owner/reviewer controls |
| 13 `NEXI-13-01…07` | Eight Admin workspaces, guarded config, Public propagation | `admin/`, `Admin/src/admin/data/nexi-api-provider.ts`, Public product consumers; audit/version |
| 14 `NEXI-14-01…07` | 320–440px mobile Web3 use, keyboard, safe area, full values, recovery | [DESIGN](../../frontend/DESIGN.md), Public components and five-tab dock; rendered wallet browser |
| 15 `NEXI-15-01…07` | One customer command reconciled across all surfaces and release | Ledger/Outbox, Public/Admin, Sentry/version; exact receipt, broad gate and owner acceptance |

**Requirement traceability.** The [frozen criteria](../quality/NEXI_PRODUCT_ACCEPTANCE.md) own verbatim wording. Each original [evidence-index row](../quality/NEXI_PRODUCT_ACCEPTANCE.md#original-source-and-evidence-index) carries domain and journey navigation, source:line owner/handler anchors, any located Public/Admin consumer link, proof receipt/environment references, and the untouched existing status. These anchors help locate relevant implementation; they do not exhaustively prove the full semantic breadth of a criterion. Missing consumer mappings remain explicit UNKNOWN, and a source location never upgrades status to proof. The historical November 8 16/24/8/65 snapshot is separate from later dated tracker states.

### Eighteen UI-first acceptance journeys — proof ownership

See the [sole product acceptance specification](../quality/NEXI_PRODUCT_ACCEPTANCE.md) for complete journey contracts and execution procedure; the operating model links to that authority. The table below is a short proof navigation index.

| Journey | Expected cross-surface evidence |
|---|---|
| J01 SIWE onboarding | Live wallet provider, challenge, signature, session/account IDs, reconnect |
| J02 Mobile shell | Five labeled routes, safe-area/keyboard/short viewport, accessible focus |
| J03 Admin credit | Authorized operator, exact reason/receipt, SQLite postings and Public refresh; financial action separately authorized |
| J04 Wallet portfolio | All five scopes, full precision, asset catalog vs custodial balances |
| J05 Deposit | Actual supported network/proof state, verified credit and Admin review |
| J06 Withdrawal | Fee/gross/net, sensitive-action authorization, Pending/Approve/Reject and exact internal debit/release; no external payment claim |
| J07 Internal transfer | Original key, two posting IDs, before/after balances and Activity |
| J08 Convert | Quote ID/expiry, acceptance key, posted cross-asset totals |
| J09 Binary | Direction/stake/duration, provider/config/version, one settlement posting and status |
| J10 Spot | Order vs fills, remaining reserve, fee asset and cancel race |
| J11 Margin | Collateral, debt, risk/close/repay, liquidation receipt |
| J12 Mining | Entitlement/plan terms, committed stake, reward history |
| J13 Loans | Collateral identity, rate period, approval/disbursement/repay |
| J14 Notifications/messages | Persisted unread/read state, correct recipient and reconnect |
| J15 Profile/security | Customer identity, KYC scope, session, referral settings |
| J16 Admin governance | RBAC, permission-negative tests, config version/audit, Public propagation |
| J17 Failure/recovery | Network/quote/wallet change, original ID recovery, zero double posting |
| J18 Release and economic proof | Same deployed source/build/Sentry identity, Ledger and UI receipts, owner disposition |

All J01–J18 are **planned acceptance journeys** until independently executed and evidenced on the intended release. Never report an authenticated UI or financial result from a route-list, test name, successful HTTP status or static diagram.

### Public and Admin interaction responsibilities

For **Public**, `frontend/DESIGN.md` is the visual authority: mobile-first Web3 DApp browser, five labeled bottom navigation destinations, 320–440 CSS pixel widths, safe-area/short viewport, full tabular monetary values and distinct loading, empty, pending/unknown, rejected and posted states. Chart source supports seven `1m/5m/15m/30m/1h/4h/1d` intervals; owner-required indicators MA/EMA/BOLL/RSI/MACD/VOL are subject to actual component/runtime verification. A 53-symbol market feed is not a 53-deposit-network entitlement. SIWE source is not an authorization for a separate on-chain movement. WCAG 2.2 requirements and the NEXI 44px candidate touch design target must not be confused.

For **Admin**, preserve the eight approved workspaces and 21 business routes listed in the [operator guide](../admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md). Retired standalone Admin destinations: /approvals, /audit, /exposure, /feature-flags, /health, /localization, /navigation, /reconciliation, /roles, /sandbox, /sessions, /support, /wallets. Keep applicable Backend enforcement, audit, monitoring, provider contracts and integrated controls. Navigation and feature flags are ordinary components in Public App Settings; sessions and account balances remain in Clients; support correspondence remains in Messages and Contact Us in Public App Settings. Do not restore retired pages to satisfy a route inventory. The Admin provider consumes guarded Backend policy; route visibility is not RBAC. Preserve integrated account default and position override controls, actor/reason, idempotency, audit and Public/SQLite readback. [Control mapping](../admin/NEXI_ADMIN_CONTROL_ARCHITECTURE.png).

### Asynchronous failure and bounded recovery

```mermaid
sequenceDiagram
  participant F as Domain financial command
  participant D as SQLite transaction
  participant O as Durable EventOutbox
  participant W as Dispatcher / Valkey worker
  participant C as Public/Admin consumer
  F->>D: Validate original intent and commit authoritative mutation
  D->>O: Persist event intent as part of coordinated operation
  D-->>F: Stable operation/receipt
  O->>W: Record durable job keyed by outbox row ID
  alt Worker or transport fails
    Note over O,W: Outbox retry before handoff, job retry after handoff
  else Transport succeeded
    W-->>C: Advisory event / invalidate read model
    Note over C: Refresh persisted state through authenticated REST
  end
  Note over O,W: Duplicate delivery must not replay financial mutation
```

**CONFIRMED in source.** [EventOutboxService](../../backend/src/events/event-outbox.service.ts) claims persisted rows and, in local async mode, records a local workflow/dispatch journal entry keyed by the outbox row ID before lease-guarded publish marking. The published marker acknowledges the journal handoff in that mode. [LocalAsyncRuntimeService](../../backend/src/jobs/local-async-runtime.service.ts) requires the additive job/workflow tables and canonical Inbox before startup. [LocalQueueConsumer](../../backend/src/jobs/local-queue.consumer.ts) records Inbox ingress before workflow dispatch. SQLite persists recovery state and BullMQ/Valkey handles delivery. [The market hook](../../frontend/app/hooks/useRealtimeMarket.ts) buffers tick/Kline events during REST baseline loads and re-anchors chart state to REST after reconnect or buffer overflow; exact missed-event replay is not guaranteed.

### Cross-layer authority boundaries

- OpenAPI and generated client types describe selected compile-time contracts. Backend DTO validation, guards and command owners remain the runtime policy authority.
- Public and Admin are separate principals and applications. Their API clients do not own financial state.
- The Backend is the only application boundary that opens the canonical SQLite store. Prisma models, migration SQL and additive local-job schemas describe different parts of the persisted model; a D1-prefixed identifier does not prove remote D1 execution.
- Ledger postings and domain records represent economic state. Activity is a user-facing projection; EventOutbox and EventInbox support durable handoff and deduplication; local workflow/job tables support recovery. These records have distinct responsibilities.
- BullMQ/Valkey and Socket.IO distribute work or projections. They are not a second accounting authority or a substitute for durable readback.
- Exact deployed artifact identity and authenticated customer/operator behavior belong to the current-state and acceptance records, not to a static architecture diagram.

### Acceptance traceability ownership

The unified [product acceptance record](../quality/NEXI_PRODUCT_ACCEPTANCE.md) owns criterion IDs and wording, journey dispositions, source candidates and evidence references. This architecture keeps only the domain, container and runtime views needed to explain how NEXI is built. Do not duplicate acceptance result tables or historical tracker snapshots here.

### SQLite model and source-traced client relationships

The focused SQLite ERD, model groups, durable transaction boundary and schema-versus-application relationship legend are maintained in [04 — SQLite data and financial core](platform-atlas/04-sqlite-data-and-financial-core.md). Public and Admin route, shared-provider and API-client maps are maintained in [01 — Public frontend](platform-atlas/01-public-frontend.md) and [03 — Admin console](platform-atlas/03-admin-console.md). The [integrated platform view](platform-atlas/05-integrated-platform.md) joins these domain views without turning a message, socket event or queue record into financial authority.

The Prisma schema and additive SQL files are source definitions. A selected ERD is intentionally not a full database export: each displayed relation must be either a declared foreign key or explicitly labelled as an application correlation. Live database rows and revision-specific schema counts are not architecture source.

## Source and runtime reconciliation rule

Source wiring describes which modules and adapters are registered in a checkout. Deployment routing describes which built artifacts and service processes are active. A source-level ServeStatic registration does not establish the active Nginx route; a staging receipt does not establish production cutover. Follow [NEXI_CURRENT_STATE.md](../../NEXI_CURRENT_STATE.md), its linked release receipt and the VPS runbook whenever the question concerns active service or artifact identity.

## Architecture maintenance

Update this document when product boundaries, service ownership, trust boundaries, durable state authority or runtime topology materially change. Update the corresponding domain view and evidence anchors in the [Platform Architecture Atlas](platform-atlas/README.md) in the same documentation change. Keep volatile release, CI, test and acceptance results in their canonical records. Historical source maps and dated schema/graph snapshots remain recoverable from Git history.
