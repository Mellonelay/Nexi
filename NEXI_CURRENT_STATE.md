# NEXI — current source, release and acceptance state

## Active continuation — 30 Nov 2026

**Source:** `d2378a85e759ad4df989fa9d0419285011ac8cf1`, clean local main at last check. `origin/main` was `d87b739ac741f47009d24e52433695f5ac180c4b`; source publication remains outstanding. This checkpoint preserves the prior integrated changes and adds the targeted build-path/migration-runner correction and generated Admin route tree. No broad reset occurred.

**Build:** Backend built from `/srv/nexi/backend` into `/srv/nexi/backend/dist` with Node 24.22.0 and 4,608 MiB V8 old-space. Admin built from workspace `Admin/` into `/srv/nexi/admin/current` as the engineering user. Public built from `/srv/nexi/public/current` with Node 24.21.0 using Next Webpack, then standalone asset preparation. Separate stores remain `/srv/nexi/{backend,admin,public}/shared/node_modules`; no dependency install was run. Full artifact fingerprints and warnings are in `tasks/evidence/NEXI_INTEGRATED_RELEASE_20261130.md`.

**Migration:** After all builds succeeded, canonical `nexi_sqlite_release_migrate.py` applied migration 0021 using the owner's explicit recovery-space waiver. Read-only schema and journal checks confirmed all four new fields and migration 0021. No database reset, VACUUM, direct balance update, or deletion was performed. The earlier oversized backup attempt left a partial unused artifact; it was not treated as a valid backup.

**Runtime/Public health:** The initial Public 502 was explained by the intentionally stopped/masked Public systemd unit and absent port-3000 listener. Following authorized activation, all three units are active. Public resolves through Nginx to `/dashboard` with HTTP 200; Admin resolves to `/overview` with 200; API `/readyz` returns 200 and reports database/Redis ready. Next server listens on 0.0.0.0:3000. Thus the observed 502 is currently resolved.

**Operational limitation:** API logs show market-reference queue drops increasing to 31,804 trade and 2,593 depth events by 13:43:55 UTC, with intermittent provider disconnects and MOEX/Gate request failures. This is not a Public HTTP outage, but requires bounded queue/worker review before claiming market-dependent acceptance. Do not infer event delivery from page refresh or polling.

**Development graph:** Refreshed for exact `d2378a85` source using Graphify 0.9.112; 685 manifest entries, 7,536 nodes, 21,552 links, 237 communities, zero invalid endpoints; SHA-256 `02f4231e718c82424f1e08330b160a19e0857e3bd533f1043e93ca5356faad8d`. MCPC statistics readback matched. Separate deployment-reference graph untouched.

**Next:** publish reviewed source and current records by normal fast-forward; review the live market queue/drop behavior; finish the actual Admin Binary configuration journey followed by Public natural-settlement Options acceptance. Existing customer-facing terminology/design, financial authority, and test-fund restrictions remain as instructed. Historical test evidence is revision-bound and is not substituted for current runtime/browser acceptance.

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
