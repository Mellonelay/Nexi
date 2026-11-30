# NEXI — current source, release and acceptance state

## Active continuation — 30 Nov 2026

Integrated source checkpoint: `cfc5790bf5cb4abd6dad88fd284bd3e94bf10981`, clean local `main` and published remote `main`. The preserved Public commits `e333be9`, `52bd7fb`, and `b9d192f` remain in history. The correction and task/evidence reconciliation are committed; no reset or broad revert occurred. Remote advanced from `54bf1a3ef594bf318e637bf766ec81de24b0b5c9` by guarded normal fast-forward.

The b9 Options `PositionList` and `ResultDialog` rendered four customer-facing provenance labels despite the existing source assertion requiring those labels to remain hidden. Only those four JSX blocks were removed. The underlying metadata, accounting behavior, chart feed, result data, UI geometry and other approved design remain. Wallet Activity renders no provenance labels. No replacement copy was added. The focused Binary contract passed 8/8 and `git diff --check` passed. If a material disclosure is required for the designated internal test profile, its exact approved wording remains an owner decision.

Prior applicable receipts remain revision-bound: Backend 837/837; Public 100/100 plus later UI closure 182/182; Admin 35/35; Postman 1/1; subsequent Ledger correction 61/61; recorded typechecks, Prisma and API declaration checks. Do not repeat completed broad diagnostics absent invalidation.

At task entry the three application services were observed inactive and masked; no activation or deployment has occurred in this task. Existing canonical dependency stores are present under `/srv/nexi/{backend,admin,public}/shared/node_modules`. Development Graphify was refreshed once for source checkpoint `cfc5790bf5cb4abd6dad88fd284bd3e94bf10981` with Graphify 0.9.112: 7,534 nodes, 21,547 links, 229 communities; 685 source-manifest entries; SHA-256 `246c427f63b21811a32a5b2710dd5d7f29ee86d2ce7aa2ab3e72d39d6c239b3d`; zero invalid endpoints. The existing `@nexi-graphify-dev` MCPC readback matched the revision/counts and resolved BinaryConfiguration to `frontend/app/dashboard/binary/BinaryPageClient.tsx:L45`. The separate deployment-reference graph remains untouched (recorded SHA-256 `8ba3a8ceca9157c5ec1307517c4075d4fa6897bda17749286314ee1cd4e98112`).

Build recovery: the current canonical `/srv` source copies predate b9. `/usr/local/bin/nexi-run` selects workspace source and dependency stores; it does not stage sources into canonical build roots. Project-context search, host wrapper inspection, and retained release records reveal canonical build commands but no exact current source-staging/binding command. Do not build stale copies or invent a staging method. Recover the established binding before Backend → Admin → Public builds.

Original acceptance remains the failed Admin global Options configuration save (268 SQL statements against a Local SQLite batch cap of 28; all 265 configurations retained 85%). Required payouts are 30s 40%, 60s 55%, 180s 65%, 280s 75%, 420s 85%; preserve current minimum/maximum, enabled states, loss rates and delays. After authorized release, complete actual Admin UI save/persistence and Public API/rendered propagation, then the designated Public 60s/55% natural-settlement journey. Do not force the outcome or use real funds, direct balance changes, external transfers or withdrawals. Continue remaining authorized acceptance only afterward.

Detailed terminology correction: `tasks/evidence/NEXI_FINAL_PUBLIC_TERMINOLOGY_RECONCILIATION_20261130.md`. Full preserved historical checkpoint follows.

## Historical checkpoint retained from the prior committed state


**Reconciled:** 30 Nov 2026 (Myanmar). Verified corrective candidate at entry: 5c0e4e21d15077e9094ee72cbf0c843e441ffce4; the advanced assessment added one focused Ledger statement-builder correction. The assessment source commit is 5394d111103a9a7a1626f33302c222ad148228e5 and the development Graphify refresh/readback is complete. The history was published by normal fast-forward using the authenticated engineering-user GitHub CLI context. A subsequent popsql[bot] migration-index commit was preserved by local fast-forward; local and remote main verified at ec32b05c3fe18a7a02f389ebaffcba24646fa4e7 before final documentation reconciliation. See the assessment receipt.

| Layer | Current evidence |
|---|---|
| Source | Existing framework integration and approved product behavior preserved. Corrective delta updated stale Backend test fixtures/assertions, Public source-contract expectations, generated API declarations, and the Public Hono patch. No new financial behavior or schema change. |
| Backend | Isolated suite: 837/837 tests passed across 138 suites. Backend TypeScript check passed. Test fixtures use isolated SQLite and no canonical data was mutated. |
| Admin | Direct TypeScript check passed; current focused query/authorization regression set passed 35/35. Historical 46/46 Admin evidence remains attributable to its earlier compatible boundary. |
| Public | Next route type generation and TypeScript check passed; full applicable Public suite passed 100/100 after updating the installed Hono patch. |
| Contracts | Hey API generated declarations match docs/contracts/openapi.json; Postman static OpenAPI subset test passed 1/1. The existing collection has four read-only market requests; no live request or remote CI run. |
| Persistence | Prisma 7 schema validation and client generation passed. No migration was run. |
| Dependencies/security | Public lock and canonical store lock match; Hono is 4.13.23 in both. Lock-based audit: 31 findings (19 moderate, 12 high, 0 critical). High Zod findings remain through the Wagmi 2 / Reown AppKit wallet dependency chain and require a coordinated compatible major migration. Sentry glob/minimatch advisories require Sentry 11.20.0 major. No security-clearance claim. |
| Runtime | nexi-api, nexi-admin, nexi-public remained inactive and masked-runtime. |
| Graph | Development Graphify refreshed from the exact final local commit; exact revision, SHA-256 and structural counts are in /srv/nexi/graph-enrichment/dev/current-run-report.json and the MCPC readback. Preserved deployment-reference graph unchanged (SHA-256 8ba3a8ceca9157c5ec1307517c4075d4fa6897bda17749286314ee1cd4e98112). |

The existing consolidated proof remains 837 Backend, 100 Public, 35 focused Admin and 1 Postman contract test. After the single Ledger builder consolidation, the affected D1 gateway suite passed 61/61 using only mocks/in-memory SQLite. No production build, service start, browser acceptance, migration, live financial write or deployment was performed. Release remains blocked on the recorded major security chains and the separately authorized build/release/UI acceptance phase.

**Authority:** current repository/surface instructions, tasks/plan.md, tasks/todo.md, docs/contracts/openapi.json, and docs/operations/NEXI_CAPABILITY_ROUTING.md. Detailed receipts are in tasks/evidence/NEXI_FINAL_FRAMEWORK_SOURCE_CLOSURE_20261130.md.
