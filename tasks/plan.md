# NEXI — active release and acceptance plan

## Current source and release checkpoint — 1 Dec 2026 (Myanmar time)

- Integrated source correction committed on main as ee158596f7cb083aa3b211da5b03a4a473b6bfb1, based on source checkpoint bc73febe94535004b4ba79b09b73ade123834db1. The commit contains the 22-file Public/Admin/Backend source and focused regression correction package.
- Focused verification at that source: Backend Binary global-policy and operator-alert tests 7/7 passed; Public convergence source tests 16/16 passed; git diff --check passed. These are affected-scope checks, not broad suite, build, runtime, or browser acceptance.
- Public source gates wallet totals/assets/activity on fresh authoritative reads and market candles on LIVE market data; it does not render prior wallet snapshots or old candles as current. Neutral unavailable states remain for recovery. Wallet connection/session refresh and selector source changes are included; runtime auth recovery is still pending browser evidence.
- Admin Binary Ongoing uses Binary positions only. Incoming Binary positions create durable operator alerts; periodic refresh is a recovery path. WIN/LOSS remains an explicit operator choice in the consequential position action flow, not an automatic dialog on each incoming position.
- Global Binary policy materialization is bounded to a guarded four-statement SQLite transaction, with active pair-set and expected-version fencing, bulk materialization, audit, and Outbox. The focused test checks statement ceiling and rollback.
- Earlier integrated release evidence applies to source d2378a85e759ad4df989fa9d0419285011ac8cf1 only. At the latest live read, all three services were active; available memory was 2.9 GiB, swap use 1.8 GiB, and root free space 6.6 GiB. The three units will be stopped only for the already authorized source-sync/build window.
- Effective Backend runtime and last successful canonical Backend build use Node 24.22.0 (the successful prior build used --max-old-space-size=4608); Admin/Public use the established Node 24.21.0. Separate dependency stores remain canonical. No dependency reinstall is planned.
- Migration 0021 and its four columns were already applied and read back in the prior d2378a85 release. This source delta adds no schema migration; do not rerun it.
- Development graph is stale at d2378a85; refresh it once after the final source/evidence checkpoint and verify manifest, graph identity/integrity, and MCPC readback. Preserve the separate deployment-reference graph.
- The Public 502 reported earlier was observed while its service was stopped. A prior d2378a85 release receipt recorded successful service health after activation. Current source has not yet been built or activated; the 502 is not being claimed fixed for this source revision.

## Remaining execution order

1. [x] Reconcile affected source and regression assertions and commit the source package locally.
2. [ ] Reconcile active plan/TODO/current-state and evidence receipt; commit the records locally.
3. [ ] Refresh development Graphify once at the final clean checkpoint and verify revision, manifest, graph hash/structure, and MCPC readback.
4. [ ] Verify authenticated engineering Git identity and current remote main; publish through normal fast-forward, preserving concurrent remote commits.
5. [ ] Synchronize only tracked current Backend/Public source into canonical roots, preserving runtime files, environment, dependency symlinks, outputs, and recovery artifacts. Build Backend → Admin → Public with established roots and stores, one heavy build at a time.
6. [ ] Record exact source/dependency/artifact identities and perform directly affected verification only.
7. [ ] Activate the authorized release and verify API readiness, worker/queue lifecycle, Admin, Public, Nginx routing, release identity, and relevant logs.
8. [ ] Complete original Admin Binary UI save (30s 40%, 60s 55%, 180s 65%, 280s 75%, 420s 85%), verify persistence/version and all 53 instruments × 5 durations while preserving other settings.
9. [ ] Complete the designated Public 60-second/55% UI position using the authorized internal profile and natural settlement; verify actual Admin/Public/Wallet/Activity/Ledger readbacks and distinguish event delivery from refresh/polling.
10. [ ] Continue remaining authorized 18 journeys, seven overlays, and 113-case matrix with revision-bound evidence.

Sections below the historical FC/FI heading retain earlier campaign scope and evidence. Their older status descriptions do not override this current checkpoint.

## Historical FC/FI plan (preserved from the existing task record)


## Historical 30 Nov 2026 source campaign progress (superseded by the corrective closure authority above)

The current authorized campaign aligned all three canonical dependency stores and regenerated the pinned Prisma client, applied generated API response types to affected Admin/Public consumers, corrected the Admin Messages selector’s transient-network behavior, reused shared Loan query read types, and reconciled the current API operation map/Postman metadata. Existing prior financial, queue, Admin/Public framework and session-isolation source is preserved. The updated receipt in `tasks/evidence/NEXI_FINAL_FRAMEWORK_SOURCE_CLOSURE_20261130.md` contains exact dependency identities, static review, execution handles, and limitations.

That paragraph described the source-only phase before the owner's separate corrective-verification authorization. The current baseline and exact outcomes are recorded above and in the final corrective evidence receipt.

## Active execution order — corrective closure completed

The authorized corrective implementation and consolidated verification are complete for the local candidate. The final reviewed implementation checkpoint is 7550d61a770ebfe541edc5ef49f88433e805de85; the documentation reconciliation that closes this record is being committed locally. Do not repeat completed source, dependency, test, type, contract, or Prisma work without invalidating evidence.

- Backend isolated regressions: 837/837; Public regressions: 100/100; Admin focused Query/authorization regressions: 35/35.
- Backend, Admin, and Public type checks passed; canonical OpenAPI/Hey API declarations matched; Postman static subset 1/1; Prisma validation and generation passed.
- Public dependency audit remains 19 moderate and 12 high findings, with wallet dependency and Sentry major-version chains unresolved. This is a release/security limitation, not an application-test failure or clean security result.
- Development Graphify was refreshed from the exact final local commit and MCPC readback matched; see /srv/nexi/graph-enrichment/dev/current-run-report.json. The deployment-reference graph is preserved unchanged.
- All three NEXI application units remain inactive/masked. No production build, migration, canonical financial write, browser acceptance, push, deployment, or owner acceptance is claimed.

Next phase requires separate owner authorization for the security-major remediation decision and the later build/release/UI-first acceptance boundary.

## Product and acceptance constraints

Single-environment educational NEXI; canonical SQLite Ledger/Outbox/Inbox and durable job journal. Synthetic modeled funds are explicitly designated and nonwithdrawable/nonconvertible to standard value. Only fully synthetic positions may use approved modeled outcome controls; genuine and mixed positions settle naturally. No new financial policy, automatic bankroll, retired routes, or duplicate ledger. Preserve 21 Admin business routes, Ethereum mainnet SIWE, approved mobile-first Public design, authoritative reviewed-version/idempotency fences, configurable Options duration/payout settings and active operation semantics.

FC02 exact partition conservation and all escape paths; FC03 global policy atomic materialization and competing version/replay/rollback; FC04 Admin authorized event-driven readback; FC05 Public configuration, intent, Wallet/Activity, history, session and reconnect correctness; FC06 existing active operations and permissions; FC07 exact DTO/wire/client and regression authority; FC08 complete independent closure.

## Framework closure criteria (existing packages)

FI01/FI02/FI06: choose and implement one canonical shared/generated API contract strategy, preferably existing OpenAPI-derived TypeScript consumers if compatible, reproducible generation and drift detection/build dependencies for both frontends. Shared runtime schema/Standard Schema only where installed API and duplication justify; retain class-validator where appropriate. No mandatory workspace relocation/Turborepo. Align DTOs, error codes, serialization, actual wire/client types, backward compatibility and event contracts. Do not close on manual one-time type synchronization.
FI02: map active REST and realtime authorization coverage including intentional public exceptions, injectable policy/guard ownership, consistent error filters and sensitive-field exclusion. Evaluate APP_GUARD only if safer than existing policy; preserve SIWE/session/RBAC. No blanket auth rewrite.
FI03: evaluate demonstrated duplicate market-provider timeout/retry/cancellation/fallback owners; consolidate compatible native HTTP/resilience behavior without retrying ambiguous economic writes. Review scheduler overlap and appropriate single-flight/DB fencing (waitForCompletion where supported and sufficient), DI/module exports and async initialization, readiness, shutdown/draining, queue backpressure, BullMQ retry/dedupe/terminal recovery, Valkey and Socket.IO Streams/reconnect/missed-state recovery. Keep existing durable SQLite Ledger/Outbox/Inbox/job journal; no competing queue/store, no speculative CQRS/locks/ALS/SWC. Preserve market freshness/sequence/subscription semantics.
FI04/FI05: canonical per-surface Query keys/options and auth lifecycle before further route batches; assess Router loader/prefetch/cache reuse/SSR/hydration where applicable; Next server/client boundaries and loading/error states; rationalize existing API helpers/proxies/BFF by actual session, CORS, cache and error responsibilities; no forced same-origin rewrite. Keep market streaming separate and financial mutation retry:false; preserve current product design and approved operations. Verify all active affected consumers, not indiscriminate rewrite.
FI06/FI07: actual DTO→wire→consumer and event producer→consumer compatibility, generated/shared contract drift detection, existing Postman owner, regression source for authorization denial, session/permission changes, background failure, stale policy and event invalidation, repeated config, transaction rollback and replay. Use focused Graphify/Fallow/CodeScene evidence for source owners and duplicate removal, not a new broad cleanup. FI08: one clean integrated candidate/dev graph refresh, consolidated authorized verification/build/release remains separate.

## Verification and release boundary

Source implementation, focused tests, broad tests, integration, build, deployment, runtime, browser and owner acceptance are separate proof grades. The selected 251 tests and typechecks are not full product acceptance. Use test-only Node where native cleanup requires it, lock-aligned canonical maintenance dependencies, canonical OpenAPI-to-TypeScript generation, existing test runners, and later one authorized Backend/Admin/Public release with Sentry alignment and real mobile/desktop journeys. Current dev graph receipt is external and revision-bound; never overwrite preserved deployment-reference graph.

## Advanced assessment and repository closure — 30 Nov 2026

The final framework/corrective campaign remains closed; FC/FI dispositions above are preserved. A bounded Doctor/Fallow/CodeScene/Knowledge/Graphify assessment and one confirmed Backend source-owner correction are recorded in tasks/evidence/NEXI_ADVANCED_FRAMEWORK_ASSESSMENT_20261130.md. D1FinancialCommandGateway.execute() now reuses buildLedgerMutationStatements() to eliminate duplicate financial SQL construction; the focused D1 gateway suite passed 61/61. No prior 973-test campaign was repeated.

At assessment entry local HEAD was 5c0e4e21d15077e9094ee72cbf0c843e441ffce4 and live origin/main was f92ccd4173c71fcc65d07fc6131fdd18031e0f63 (nine local commits ahead). The source correction and development graph refresh are complete and verified. As engineering account mellonelay1999, normal push published reviewed main through 741cf72e13811984a0dfc1dbf593adb0f5fea933 with [skip ci]; remote readback matched. popsql[bot] then added the migration-0021 index entry at ec32b05c3fe18a7a02f389ebaffcba24646fa4e7. That remote change was inspected and preserved through a local fast-forward. Local and remote main were both verified at ec32b05 before this final record reconciliation. The final task and evidence reconciliation is included in the follow-up [skip ci] commit and is published by normal fast-forward; no force push or deployment.
