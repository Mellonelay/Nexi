# NEXI — active release and acceptance queue

Authority: current owner direction, repository instructions and live VM evidence.

## Active checkpoint — 1 Dec 2026 (Myanmar time)

- [x] Reconciled the Public Binary configuration review race: cached configuration remains usable during background refresh; stale/error/expired configuration is still rejected, and Backend version fencing remains authoritative. Commit: 1ee94a7fddab4b972899b2157ed319fa44ff2b83 (parent f65d41a3afc7795bba7d02dfeb8ea561de4b2acc).
- [x] Affected Public regression: 9/9 passed; git diff --check passed before source commit.
- [ ] Reconcile current release/evidence records and commit documentation.
- [ ] Refresh development Graphify once for the completed local checkpoint; validate revision, manifest, graph hash/structure and MCPC readback. Keep deployment-reference graph unchanged.
- [ ] Verify engineering Git identity and remote main, then publish with fast-forward only.
- [ ] Sync only tracked Public source and shared contract inputs to /srv/nexi/public/current; preserve .env.local, dependency symlink and runtime output. Build Public using the canonical Node 24.21.0 environment and established Next.js Webpack/standalone commands.
- [ ] Activate/reload the authorized Public release and verify exact build identity, API/Admin/Public health, Nginx routing and relevant logs. Backend/Admin source and artifacts have not changed since their recorded f65d41a build; do not rebuild them.
- [ ] Complete actual Admin Binary Ongoing visibility and alert proof with a new Public UI position, then observe natural settlement and reconcile UI, wallet, activity, Admin history and ledger. Never force the outcome.
- [ ] Complete remaining authorized acceptance journeys/overlays and update the 113-case matrix with revision-bound evidence.

## Current live boundary

Workspace main is 1ee94a7fddab4b972899b2157ed319fa44ff2b83, one commit ahead of origin/main (f65d41a3afc7795bba7d02dfeb8ea561de4b2acc). The canonical Public service is active and still serves the prior f65d41a artifact (BUILD_ID hPeKFUbgcugRWLyUHctkN; standalone server.js SHA-256 1b2555d6d85e9e4d392cd5640bce5674ea5f264824a90af7e47194cb865e5f51). Canonical Public root ownership/mode is mellonelay1999:mellonelay1999 755; node_modules points to /srv/nexi/public/shared/node_modules; .next is 1.7 GiB. Last live resource read: 3.7 GiB memory available, 1.9/4 GiB swap used, 6.7 GiB filesystem free. These are point-in-time observations.

The Admin UI saved the requested policy (30s 40%, 60s 55%, 180s 65%, 280s 75%, 420s 85%) while preserving the existing stake limits and other policy fields. One 1 USDT, 60-second, 55% Public LONG position was submitted through the UI and naturally settled LOSS; the UI showed the result, Activity showed settlement completion, and Admin Notifications contained opened/settled records. This does not yet prove an active Ongoing row or event transport. The targeted acceptance gap is recorded in tasks/evidence/NEXI_PUBLIC_BINARY_REFRESH_FIX_20261201.md.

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
