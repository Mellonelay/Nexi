# Adaptive source closure and production preflight — 9 December 2026

## Source and CI

Canonical checkout: /home/mellonelay1999/workspaces/Nexi. Local HEAD ec68308bd1a4b8154c96466a305762faa746528d; fetched GitHub main 4ff564bc8f37a807defef9f259669f039b0b9102 (one local docs-only commit ahead). Completed source series through 3b8a9bec7b67ce16b609db146c395758b60ae06f remains preserved.

Hosted Source CI run 48275702464 failed on two Public tests. The Lightweight Charts v5 source correctly enables attribution, so tests/public/design-system-conformance.test.mjs now expects attributionLogo:true. tests/public/principal-response-race.test.mjs had an incomplete VM fixture: current Binary principal-change handling clears accepted-terms readback attempts, selected Live Status position and reviewed terms. The fixture now supplies those values/setters and asserts the resets. No product source was changed.

Exact-checkout verification: focused regressions 7/7, CI-equivalent Public suite (npm run test:regression --prefix frontend) 220/220, diff check passes. No local build. Fallow found no introduced issues or complexity-threshold findings; its two unused-file findings are inherited (introduced:false) for regression files executed by this CI command. It also warns root node_modules is missing, degrading dependency analysis, and no rule packs are configured.

The cohesive Python workload and receipts live here: NEXI_ADAPTIVE_SOURCE_CLOSURE_20261209.py and JSON attempts source-closure-1796816390, 16486, 16805 and 17049. The failed fixture attempt is preserved. Observer events were accepted and retrieved with nexi-watch --json --assignment nexi-source-closure-20261209; RDC PID 1659121 and SentinelX job job_8a8752d30bea are recorded. Observer reported no invalid/duplicate/unavailable records, but zero monitored cross-transport overlap pairs; no overlap claim is made.

## DEV Graphify

Active nexi-graphify-dev-watch.service, Graphify 0.9.129, 3-second debounce, checkout target and DEV-only output. Readback at ec68308: 7,903 nodes, 22,383 edges, 241 communities; graph SHA-256 af2d078afb25c55d2ce146143367e8edf40c72c917048a1e7de0d3176e78d67f. No manual rebuild or LIVE mutation. Directed path: RealtimeTradingChart() --calls [EXTRACTED]--> TradingChart(); affected consumers include Binary/Options, Spot and Asset Detail. Graph is navigation evidence, not runtime proof.

## Admin authorization

Current source defines ADMIN and SUPER_ADMIN; seven Deposit Wallet Settings mutation endpoints require server-side deposit_wallet.edit. The Admin operator guide describes an audited role transition and session revocation, but the current controller exposes role/account read routes and no assignment mutation route. AdminService.assignAdminRole calls the D1 gateway and fails when D1 is disabled (“Staging Admin fixture requires D1 runtime”); the separate staging fixture uses a synthetic actor. This is not a production provisioning path. No role or account was changed. Live role mapping, session refresh/readback and permission proof remain blocked.

## Read-only release preflight

SentinelX confirmed API/Admin/Public and DEV Watch active. Backend runs Node 24.22.0; Admin/Public Node 24.21.0. Public BUILD_ID is 602912c3749f1daccb26875fc7f3f2d549dd7f13 (4 Dec staging activation). Disk has 8,225,276 KiB free (87% used). Promoted SQLite /var/lib/nexi/sqlite/nexi-staging.sqlite is 6,257,471,488 bytes with WAL 18,610,072 bytes; runbook says this historical name is durable application/financial truth. Read-only schema probe found d1_migrations and EventOutbox. Valkey PING returned PONG; db0 showed 88 keys. No database copy, migration, queue clear or financial action.

The 4 Dec evidence directory exists. Bounded discovery found Backend rollback directory /srv/nexi/backend/dist.rollback-queuefix-20261122T1013Z, but a complete Backend/Admin/Public rollback set is not established. Public shared node_modules sizing timed out after 60 seconds. No maintenance window or controlled traffic-hold procedure was approved/verified. No source sync, build, deployment or service stop occurred.

## Remaining gates

- Commit and publish only the reviewed candidate; obtain required hosted Source CI on its exact SHA.
- Establish complete rollback coverage, dependency-store capacity and a dry-run source-sync manifest.
- Provide/authorize a valid audited production Admin role provisioning path and define live permission proof.
- Establish controlled traffic hold and an explicitly approved maintenance window before maintenance.
- After separate release authorization, verify exact runtime artifacts and perform candidate-matched phone and real-wallet-browser acceptance. Source closure, CI, deployment and product acceptance remain separate.
