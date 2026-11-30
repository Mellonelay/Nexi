# NEXI — active release and acceptance plan

## Current owner-authorized sequence — 30 Nov 2026

1. Preserve source base `b9d192f24be7e7b7e9d53efac3d4ca6094d0f3c7` and the three retained Public commits `e333be9`, `52bd7fb`, `b9d192f`. The terminology correction removed four unapproved customer-facing provenance blocks from Options position/result while preserving internal metadata, accounting, layout and all other approved UI. Focused contract: 8/8 passed. No replacement wording was added; any necessary disclosure remains a separate owner decision.
2. **Complete:** source/task/evidence checkpoint `cfc5790bf5cb4abd6dad88fd284bd3e94bf10981` committed and published by guarded fast-forward as `mellonelay1999`; the development graph was refreshed once for that exact code checkpoint, structurally validated, and read back through the existing MCPC session. Deployment-reference graph preserved.
3. **Blocked before builds:** recover the established binding from the final checkout to canonical build roots. Current `/srv` source copies predate b9. `nexi-run` uses workspace source and shared dependencies but performs no source staging. Project context, host wrapper and retained release records contain build commands but no exact current staging invocation; do not build stale source or invent a deployment method.
4. Once source/output binding is established, run the authorized coordinated build sequence Backend → Admin → Public with existing dependency stores and Webpack/standalone Public preparation. Resolve only causal build failures; preserve Sentry major deferral and assess other advisories proportionately.
5. Prepare reviewed artifacts/recovery state; perform the authorized controlled release and only any required reviewed migration through its canonical protected path. Verify service health, queue lifecycle, routing, exact release identity and relevant logs.
6. Complete the original Admin Options global configuration journey: 30s 40%, 60s 55%, 180s 65%, 280s 75%, 420s 85%, preserving existing limits, enabled flags, loss rates and delays. Verify all 53 instruments and 265 configurations, versioning and Public propagation through the actual UI/API.
7. Complete the designated Public 60s/55% position using the authorized internal account and explicitly authorized nonwithdrawable funds, with natural settlement. A natural LOSS is valid. Verify reservation, balance readbacks, Admin ongoing/history, Wallet/Activity, ledger and realtime versus polling evidence. No real-money action, withdrawal, external transfer, direct balance modification or forced outcome.
8. Then reconcile remaining authorized 18 journeys, 7 overlays and original 113 cases with revision-bound evidence.

Reuse historical verification only where source and environment still match: Backend 837/837, Public 100/100 plus 182/182 UI closure, Admin 35/35, Postman 1/1, Ledger 61/61, typechecks, Prisma and API declarations. No broad reruns without contradictory evidence.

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
