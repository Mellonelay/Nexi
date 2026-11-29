# NEXI final framework source campaign — 30 Nov 2026

## Authority and phase

Canonical checkout: `/home/mellonelay1999/workspaces/Nexi`. Starting HEAD: `afe0ca528b7324d8ed8e9e942b05cbda3056dc24`. The pre-existing owner-authorized instruction/task edits and implementation candidate were preserved. This evidence covers source/dependency preparation, static review and contract reconciliation only. No app tests, full typecheck, production build, migration, app service start, browser action, financial write, push or deployment was run. Previous selected evidence of 251 passing tests remains attributed to its earlier candidate and is not a result for this delta.

## Framework foundation

| Surface | Canonical manager and installed highlights | Repository/store identity |
|---|---|---|
| Backend | Node 24.21.0, npm 11.19.0; NestJS 12.0.3, Prisma/client 7.10.1, better-sqlite3 12.11.1, BullMQ 6.3.15, Socket.IO 4.8.3. Lock-based npm install completed; Prisma Client generated from `backend/prisma/schema.d1.prisma`. | Manifest and lock matched. `package-lock.json` SHA-256 `7a2afed318776914b6e88846da15a63a44ad0ac7614fdcd96a443e16ca378c60`. |
| Admin | pnpm 12.14.0; React 19.3.0, TanStack Query 5.104.2, Router 1.170.44, Start 1.169.1, Vite 8.3.4, Nitro 3.0.260603-beta. | Manifest and lock matched existing canonical store. `pnpm-lock.yaml` SHA-256 `16a96717d8b881f5f94cc9d9ef9e6f5ab525a6bf7cc477371392873f09e8ffb1`. |
| Public | Node 24.21.0, npm 11.19.0; Next 16.4.5, React 19.3.0, TanStack Query 5.90.19, Socket.IO client 4.8.3, Sentry Next 10.78.0. Lock install completed (1,021 packages); Sentry 10.75.2 was advanced to 10.78.0 from NPMScan/npm-audit remediation evidence. | Repository/store manifest and lock byte-equal after alignment. `package-lock.json` SHA-256 `ab79a752b4b52b289d6bf6d116b2262073382a106f614b42c24461b24323b13a`. |

Canonical stores were preserved and snapshots retained under `/srv/nexi/{backend,admin,public}/shared/*pre-alignment-20261130*`; the Public source-lock transition also retained `package.json.source-lock-20261130.bak` and `package-lock.json.source-lock-20261130.bak`. Store extras were not pruned. The stale Public `esbuild@0.25.12` lifecycle approval was removed after confirming esbuild is not present in the exact lock or installed tree. Sentry CLI 2.58.6 was observed in the Public store. The supported services remained masked/inactive and ports 3000–3002 closed.

## Source integration

- Reused the generated OpenAPI/Hey API contracts in Admin’s Binary provider and Public’s Binary, Wallet overview/activity, Mining plans/summary/rewards and Loans plans/history consumers. Runtime parsers remain to reject malformed wire data.
- Corrected Admin Messages customer selection so transient user-list network errors do not disable the selector; permission denial and definitive 401/403 still suppress unauthorized users/actions. The route reuses the shared Admin authorization classifier.
- Removed duplicate Public Loans page read-shape declarations and reused the query-owner `LoanPlanRead`/`LoanRecordRead` types. Fallow’s post-edit Public review consequently reported zero dead exports.
- Retained established Backend Ledger, SQLite, Outbox/Inbox, job journal, BullMQ/Valkey and realtime authorities; no schema, data or financial policy was changed. Reconciled the API operation map with the current active route/provider surface. Fifty-nine operation-map entries remain statically unlocated; the review preserves them as coverage uncertainty, not proof of unused endpoints and not a reason to invent routes.
- Inspected current Postman NEXI API Engineering workspace/collection metadata. Its four existing read-only market requests point to an older source revision; no request execution, collection edit or API mutation occurred in this source phase.

## Evidence and execution

- Knowledge MCPC v3 task evidence and versioned framework references were reused for Prisma 7/client ownership, TanStack Query per-request/authenticated cache lifecycle and existing framework boundaries; broad research was not repeated.
- Development Graphify baseline was current at `afe0ca528b7324d8ed8e9e942b05cbda3056dc24`: Graphify 0.9.112, 7,505 nodes, 21,477 edges, 232 communities. A bounded BFS query directly connected Loan query owners to the Loans route and session identity/generation helpers; actual source was then inspected. The separate deployment-reference graph was not touched.
- Fallow 3.42.0 signed review was run for Public and Admin. It identified the changed Public query owners and consumer fan-in, and the Admin Messages route as the changed focus. Its high-complexity and clone-family findings are existing/inherited page debt, not introduced by this delta; no broad page rewrite was justified. Fallow configuration emitted project-boundary warnings when run from surface directories, so its figures are advisory rather than a clean repository-wide gate.
- `git diff --check` passed for non-generated changed files. Prisma 7.10.1 generation completed successfully; its upstream generated files contain whitespace that makes the unrestricted Git whitespace check noisy, so they were not hand-edited. This is source generation, not migration, build or behavioral verification.
- NPM audit on the final Public lock: 32 findings (20 moderate, 12 high, 0 critical). NPMScan enriched five unique CVEs, reported no KEV entry, and did not rank 27 audit rows. The remaining high WalletConnect/Wagmi/Zod chain needs a Wagmi 3.7.11 major transition; the remaining Sentry-related advisory now points to Sentry 11.20.0, also major. Neither major upgrade was applied because it crosses the approved Web3/Sentry compatibility line and requires the deferred verification campaign. This remains a release/security limitation.
- Dual execution was used on disjoint responsibilities: SentinelX handled bounded source/graph/review and Prisma generation coordination; RDC ran the canonical Public lock install and Sentry patch reconciliation. Actual successful RDC receipts: PID 439451 Prisma generation, PID 441485 Public locked install, PID 443017 Sentry 10.78.0 update. SentinelX job `job_f49c833d6eb5` recorded the earlier approved Sentry CLI rebuild. No parallel writer touched shared contracts, Git or graph publication.

## Closure state

- `FRAMEWORK_FOUNDATIONS_READY`: source/store lock identities aligned; installed framework versions recorded.
- `FRAMEWORK_SYNERGY_SOURCE_COMPLETE`: targeted API typing, Admin query error handling and Public shared Loan read types integrated with existing architecture.
- `INTEGRATED_SOURCE_CLOSED`: source review and task reconciliation recorded; final local commit and development-graph identity verification remain.
- `LOCAL_CHECKPOINT_COMMITTED`: pending.
- `DEVELOPMENT_GRAPH_REFRESHED`: pending; refresh the development-only graph from the exact final commit via the Graphify runbook. Preserve the deployment-reference graph.
- `TESTED` / `BUILT` / `DEPLOYED` / `RUNTIME_VERIFIED` / `OWNER_ACCEPTED`: not claimed for this candidate.
