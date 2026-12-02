# NEXI — active release and acceptance queue

Authority: current owner direction, repository instructions and live VM evidence.

## Active cumulative source frontier — 2 Dec 2026 / aa9af89

- [x] Preserve original Work and subsequent six-commit source candidate; dynamic terms and shared contracts source implementation retained.
- [x] D01 active authority documentation corrected; Admin guide and diagram under docs/admin; 113 tracker original requirements and historical statuses retained; 280-operation map after role mutation removal.
- [x] Preserve 191 historical receipt files byte-for-byte and retain prior proof index records.
- [ ] Package A — existing application writer: review latest transaction projection guards and statement adjacency, immutable accepted terms, ledger/outbox/inbox and original-intent recovery; review affected P1–P4/P6/P7 consumers. Four newly written SQLite regression cases remain unexecuted. Preserve existing WAL/FULL and implemented eligibility/lease/recovery corrections; no unapproved Margin interest.
- [x] Package B — source changes applied (behavior unverified): S01 same-principal background revalidation must not unmount dirty Admin drafts; S02 fence identity through response body/publication; S03 Transfer and S04 Spot show useful classified definitive rejection reasons without weakening unknown-outcome recovery; S05 superseded by two-role authority and removal of the role mutation endpoint. Preserve existing approved controls and dynamic Options.
- [ ] Reconcile all original product obligations using 113 tracker, 18 journeys and seven overlays; current candidate coverage not certified. Retain historical 1-USDT discrepancy and exact screenshot trade identity unresolved; no replay of completed operations.
- [ ] R01 authenticated private realtime recovery, R02 Mining eligibility, R03 finalized Kline recovery and freshness, R04 Margin coordination, R05 SQLite durability, R06 Loan atomicity, R08 chart bounds/viewport: preserve source corrections and verify behavior in authorized phase. R07 dependency advisories and canonical installed parity remain separate release obligations. Inspect lock fencing against actual callers/SQLite idempotency before deciding further implementation.
- [ ] Original historical fail/block continuation: 01-06 session/refresh/401/reconnect/switch; 01-08 wallet chooser/wrong network/recovery; 03-02 deposit instructions; 04-03 Transfer; 05-01 dynamic config save/readback; 05-06 countdown/entry/expiry; 06-03 Spot rejection; 06-07 Spot Activity/notifications; 07-04 Margin lifecycle; 08-04 Loans blocked; 12-01 profile/referral/session; 14-02 disabled-control explanation. Preserve stale/unavailable state explanations and current identity fences.
- [ ] Original Binary acceptance: Ongoing active row and alert before natural expiry; settlement history, Wallet/Activity/Ledger convergence and historical 1-USDT discrepancy. 480s/300% only a historical configurable example; isolated research controls separately authorized, no replay of completed operations.
- [ ] Market diagnostics: ingress rate/drop, queue age/high-water, pipeline timing/results, fanout, authoritative required-data recovery/freshness; isolate MOEX failure phase only where still applicable. Preserve approved provider scope. R07 historical exact-lock advisories (cross-spawn, engine.io, glob) need current applicability.
- [x] Central test catalog and collision-free relocation handoff created in tests/; 204 files physically relocated, 207 total entries including three native configs and one new test; native exceptions indexed. Historical matrix recovery now 220/225 original records exact or byte-prefix recoverable; five unresolved historical versions retained as gaps.
- [x] Sole writer implemented physical relocation, package-native configurations, imports, fixtures and PR99 CI source; actual discovery/execution remains unverified. See tests/README.md. No competing writer or push.
- [ ] Consolidated authorized source verification, then release dependency/schema/backup/build/activation; original authenticated acceptance resumes only after owner authorization.

Current evidence: tasks/evidence/nexi-p1-p7-source-frontier-20261202.json and NEXI_PROOF_REUSE_RECEIPT_INDEX_20261116.json. Historical entries below are retained without upgrading their claims.

## Prior activated staging checkpoint — 1 Dec 2026, 12:28 Yangon / 05:58 UTC

- [x] Application release source was pushed as aligned `main` = `origin/main` = `d59e6fbefd221355ab50959003d57061cba9136f`; subsequent docs-only updates record the receipt. Preserve the pre-existing unstaged `D index.popsql`.
- [x] Hash-manifest synchronize Backend 413, Admin 116, Public 310 tracked inputs into canonical `/srv/nexi` roots; archive confirmed retired Admin inputs; preserve dependencies, configs, runtime output and the single SQLite authority.
- [x] Build Backend → Admin → Public. Backend artifact SHA-256 `6f952e2ecb6acfe7a9b6535ecfb85fc703d13d848c3d2bc5cdf687fad1b041f1`; Admin artifact SHA-256 `6d9a72861ad4273569ed26fcf7363c1d8c3133ded9b945342884c3d97fe59f54`; Public Next 16.4.5 BUILD_ID/release SHA `d59e6fbefd221355ab50959003d57061cba9136f`, standalone server SHA-256 `732a7e73368e0e0aac0860942b23ad30fa10cc11595a6e340e4c60704c94015d`.
- [x] Fix and push Admin Nitro `publicDir` collision. Corrected build writes `.nitro/public`; API routes and Admin favicon/robots read back 200.
- [x] Reconcile source/artifact/runtime markers to `d59e6fbefd221355ab50959003d57061cba9136f`; start and read back Backend → Admin → Public. All active, 0 restarts; API ready/live, Admin overview/static assets, Public Binary route return 200 through local Nginx TLS host routing.
- [x] Confirm SQLite remains the one Backend authority `/var/lib/nexi/sqlite/nexi-staging.sqlite`; no DB copy/migration or financial operation.
- [ ] Product acceptance remains outstanding: authenticated mobile rendering; Binary Ongoing row/notification and natural-settlement cross-surface reconciliation; refresh/401 cause; remaining approved journeys/overlays. Do not replay completed financial activity.
- [ ] Market-data source issue remains open: queue drops and MOEX failures persisted after restart (2,790 trade / 252 depth drops by 05:58:02 UTC; MOEX fetch failures through 05:58:10 UTC). Continue with bounded instrumentation/root-cause work.
- [ ] Dependency advisory applicability still needs NPMScan/GitHub alert reconciliation. No dependencies were changed in this release.

Evidence is in `tasks/evidence/NEXI_STAGING_RELEASE_CONTINUATION_20261201.md`. This release is source-pushed, built, activated and host-route verified in staging; it is not authenticated product acceptance or a separate production authority cutover.

## Prior checkpoint — 1 Dec 2026, 11:46 Yangon (superseded)

- [x] Source authority confirmed at `0dc5b5258724decb1d1f7e6b8ce03ac3b35b8ca6`; integrated `1ee94a7` Public correction included. Canonical Backend build source matched all 413 tracked files; no dependency reinstall or migration.
- [x] Backend built with Node 24.21.0; exit 0; `/srv/nexi/backend/dist/src/main.js` SHA-256 `6f952e2ecb6acfe7a9b6535ecfb85fc703d13d848c3d2bc5cdf687fad1b041f1`.
- [x] Admin built with Node 24.21.0 / pnpm 12.14.0; Vite/Nitro exit 0; `/srv/nexi/admin/current/server/index.mjs` SHA-256 `147228a1ed1d022eeefbae95192d9c019ee10010aa132a0d84c93a199a62e817`.
- [x] Public Binary source synchronized by matching SHA-256; Next 16.4.5 Webpack + standalone preparation exit 0; BUILD_ID `wkMNxDYFKKA6EMJuf1eSW`; Binary route output SHA-256 `1f85ed3047acc0e18c54733b67c351a9f3e0efffb943bb21e5ad2742b6517c32`.
- [x] Started services Backend → Admin → Public. Local and external API `/readyz` and `/ops/live`, Admin `/overview`, and Public `/dashboard` plus `/dashboard/binary` returned 200. Public external HTML embeds current BUILD_ID `wkMNxDYFKKA6EMJuf1eSW`; Admin external HTML references the new build assets.
- [ ] Authenticated mobile browser proof: 390×844 read-only route request returned 200 without horizontal overflow, but the current browser session showed sign-in text; Binary content was not rendered. No login, wallet signature, or financial action attempted.
- [ ] Prove Admin Binary Ongoing active-row and operator alert before expiry; observe natural settlement and reconcile Admin history, Public result, Wallet, Activity, and ledger. Do not repeat the completed natural-loss transaction.
- [ ] Trace the reported refresh/401 cause from current authenticated runtime evidence; the prior screenshot is symptom evidence only.
- [ ] Triage current market-ingest/MOEX warnings: 133,493 reference trades and 6,281 depth events dropped by 05:16:03 UTC; MOEX USD/RUB fetch errors continued through 05:16:21 UTC. The feed is best-effort Valkey Pub/Sub -> Socket.IO; no Valkey publication-failure warning appeared in the checked log window. Queue ingress/age, pipeline latency, socket fanout and MOEX failure phase remain unmeasured; instrument those before choosing a source fix.
- [ ] Reconcile NPMScan exact-lock advisories with GitHub alerts; lockfile scan at source `0dc5b52` found Backend 4 packages/6 unique advisories, Public 6/6, Admin 3/4, including an Admin CRITICAL `cross-spawn@7.0.6` and Backend HIGH `engine.io@6.6.11`. No dependencies changed.
- [ ] Continue remaining approved 18 journeys, seven overlays, and 113-case matrix with revision-bound evidence.

## Prior live boundary — superseded by active checkpoint above

Application source base: `0dc5b5258724decb1d1f7e6b8ce03ac3b35b8ca6` (GitHub/main matched at release start); this release pass updated the canonical staging Public source file and artifacts plus the three rolling docs and dated release receipt. Application source in the repository and dependency files were not changed. Backend artifact SHA-256 `6f952e2e…`; Admin artifact SHA-256 `147228a1…`; Public BUILD_ID `wkMNxDYFKKA6EMJuf1eSW`. Detailed identities, external host readbacks, build warnings, service health, and browser limitation are recorded in `NEXI_CURRENT_STATE.md` and `tasks/evidence/NEXI_STAGING_RELEASE_20261201.md`. API unit still runs Node 24.22.0 although builds used canonical 24.21.0. No application test suite was rerun, no migration or financial write occurred, and production cutover was not claimed. The approved Deep Liquid Violet design authority remains `frontend/DESIGN.md`.

## Prior FC/FI implementation coverage (historical, revision-bound)

| ID | Source disposition | Remaining proof boundary |
|---|---|---|
| FC01 | SOURCE_COMPLETE | No repeat investigation required. |
| FC02 | SOURCE_IMPLEMENTED; affected isolated regressions included in Backend 837/837 | No canonical or production financial data was changed; UI/readback acceptance remains separate. |
| FC03 | SOURCE_IMPLEMENTED; affected Binary/SQLite regressions passed in Backend 837/837 | No live configuration updates or canonical migrations were run. |
| FC04 | SOURCE_IMPLEMENTED; existing event/readback and all 48 Admin Query migrations preserved | Authenticated operator and browser journey deferred. |
| FC05 | SOURCE_IMPLEMENTED; private identity/session cache lifecycle retained | Mobile wallet and complete cross-route financial lifecycle deferred. |
| FC06 | SOURCE_RECONCILED | Current active routes/provider capabilities and intentional unsupported/retired operations were inspected. 59 API-map entries remain statically unlocated; this is not treated as proof they are unused or as grounds to invent routes. Verify coverage in the consolidated operation/journey phase. |
| FC07 | SOURCE_IMPLEMENTED; generated declarations equal OpenAPI and Postman static subset test 1/1 | Four existing Postman market requests remain a read-only subset; no live Postman requests or remote CI run. |
| FC08 | SOURCE_REVIEWED; consolidated source/type/regression/contract checks passed | Closed at the reviewed local checkpoint; current Graphify report matches its exact source revision. |
| FI01 | FRAMEWORK_FOUNDATIONS_READY; targeted Public Hono security patch aligned to the canonical store | Manifest and source/store lock match. Full clean lock reinstall was not performed. Unresolved wallet and Sentry major security paths are recorded in the final evidence. |
| FI02 | SOURCE_IMPLEMENTED | Full consolidated API/authorization behavior checks deferred. |
| FI03 | SOURCE_IMPLEMENTED; existing durable queue/scheduler/recovery owners retained | Runtime readiness, overload, worker recovery and realtime behavior deferred. |
| FI04 | SOURCE_IMPLEMENTED; stable Admin query identities and authorization handling retained | Operator browser/readback behavior deferred. |
| FI05 | SOURCE_IMPLEMENTED; typed Wallet/Mining/Loans/Binary consumers and private query disposal retained | Mobile/account-switch/reconnect behavior deferred. |
| FI06 | SOURCE_IMPLEMENTED; generated consumer adoption in Admin/Public; generator equality check passed | Postman static subset test passed; live Postman calls, remote CI and full runtime operation coverage remain separate. |
| FI07 | SOURCE_REVIEWED with targeted Fallow evidence and direct consumer/source review | Fallow reported inherited complexity/clone families; no broad refactor was justified by this bounded contract correction. |
| FI08 | LOCAL_CHECKPOINT_COMMITTED; DEVELOPMENT_GRAPH_REFRESHED | Closed for the exact local source checkpoint; graph report and MCPC readback match. |

## Historical campaign dispositions

The following records describe completed work at earlier source revisions. They are retained as evidence and do not replace the active sequence above.

Historical Backend-wide Jest receipt (136 suites/819 tests) is not current candidate proof. No new duplicate tracker.

- [x] Complete the bounded Doctor/Fallow/CodeScene/Knowledge/Graphify assessment; disposition false positives and retained complexity in tasks/evidence/NEXI_ADVANCED_FRAMEWORK_ASSESSMENT_20261130.md.
- [x] Consolidate duplicate SQLite Ledger statement construction through the existing transaction builder; focused D1 gateway verification passed 61/61.
- [x] Refresh development Graphify for the changed financial source and verify its revision, hashes, endpoints, and MCPC statistics.
- [x] Commit the focused correction and assessment record locally.
- The Public source commits and subsequent integration history are preserved in Git; current publication status must be checked against live remote main before push.
