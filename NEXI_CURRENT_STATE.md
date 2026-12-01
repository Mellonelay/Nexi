# NEXI — current source, release and acceptance state

## Active continuation — 1 Dec 2026 (Myanmar time)

Source: Local main is 1ee94a7fddab4b972899b2157ed319fa44ff2b83, parent f65d41a3afc7795bba7d02dfeb8ea561de4b2acc; remote main remains f65d41a3afc7795bba7d02dfeb8ea561de4b2acc. The local source delta changes Public Binary review refresh behavior and its focused regression assertions. Affected tests passed 9/9; no broad campaign rerun.

Root cause and correction: Public’s Binary configuration query could refetch in the background while retaining cached successful data, but the review path also gated availability on isFetching. That hid still-valid policy during background refresh and could reject review before submission. It now allows cached, unexpired successful data during refresh; actual stale/error/expired states remain unavailable, and Backend expected-version fencing remains the final authority.

Runtime: nexi-api.service, nexi-admin.service, and nexi-public.service are active. Public canonical root is /srv/nexi/public/current, owner mellonelay1999:mellonelay1999, mode 755, with node_modules symlink to /srv/nexi/public/shared/node_modules. Current artifact is still the build for f65d41a, BUILD_ID hPeKFUbgcugRWLyUHctkN; standalone server.js SHA-256 is 1b2555d6d85e9e4d392cd5640bce5674ea5f264824a90af7e47194cb865e5f51. Source 1ee94a7 is not yet synchronized, built, or activated. .env.local and .next must be preserved during source sync/build preparation.

Resources at last read: 7.8 GiB RAM, 3.7 GiB available; 1.9/4 GiB swap in use; filesystem 6.7 GiB free. Recheck immediately before the build.

Dependencies and builds: Backend, Admin and Public use separate canonical dependency stores. No reinstall/upgrade is needed. Only Public source changed after the previous complete release at f65d41a; Backend/Admin artifacts remain revision-bound to their recorded builds. Build only Public from its canonical root, serially, using Node 24.21.0, ./node_modules/.bin/next build --webpack, then node scripts/prepare-standalone-assets.mjs.

Acceptance: Admin UI policy save and persistence were confirmed. One actual Public 60s/55% 1 USDT position naturally settled LOSS, with Public result/Activity and Admin opened/settled notification records. No forced outcome. Remaining immediate proof: show a newly opened position in Admin Binary Ongoing and its notification before natural settlement; then reconcile settlement/history/ledger. Wallet chooser/auth refresh and customer-facing unavailable states still need current browser evidence. The broader 113-case/18-journey/seven-overlay campaign remains incomplete.

Next: finish the bounded record update, refresh development Graphify once at the final docs/source checkpoint, verify remote identity and fast-forward publication, sync/build/activate the Public-only candidate, and complete the active-position acceptance proof.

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
