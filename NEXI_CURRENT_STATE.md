# NEXI - current source, verification and release checkpoint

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
