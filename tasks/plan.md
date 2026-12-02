# NEXI — active release and acceptance plan

## Current checkpoint — 2 Dec 2026 (source candidate aa9af89)

Authority: NEXI_CURRENT_STATE.md, docs/README.md, maintained product/architecture/security documents and original 113-criterion tracker. Retain historical FC/FI scope and all post-Work commits. Owner authorized coordinated source-only implementation and isolated development dependency installation. Tests, builds, live account changes, migration, activation and deployment remain prohibited.

## Remaining sequence

1. Source closure: coordinated writer reconciles P1–P7 against actual producer/consumer and financial transaction invariants; retain R01–R08 implemented corrections. Two disjoint packages can be planned concurrently: (A) financial/market/contract review of newest guards, replay and dependency applicability; (B) Admin/Public lifecycle and rejection feedback S01–S05 plus original product obligations. Serialize shared contracts and financial owners. No new architecture or duplicated controller.
2. Reconcile requirement coverage against original 113 criteria, 18 journeys and seven overlays. Distinguish actual defects from verification-only gaps. Existing dynamic terms and completed FC/FI work are not reopened without evidence. Resolve precise surviving requirements, not historical labels alone.
3. PR99 source integrated and physical test relocation implemented; sole Git writer coordinates remaining source closure and subsequent discovery evidence (tests/README.md and tests/inventory.json). Resolve path, import, package resolution, fixture, runner, configuration and CI ownership together; preserve framework-native exceptions. Establish exact candidate; no push or CI trigger without authorization.
4. Separately authorize consolidated verification. Reuse proven unchanged source/environment receipts where demonstrably applicable. Run only necessary changed-owner, contract, isolation, native financial and integration checks; account for changed fixtures, runtime and locks. No historical pass summation.
5. Separately authorize release preparation: reconcile dependency stores and schema, safe backup capacity, sync engineering workspace to canonical /srv/nexi, ordered Backend → Admin → Public builds and controlled activation. No blanket reinstall.
6. Return to Work only at owner direction. Resume original authenticated Admin Binary → Public Options acceptance, configuration save/readback, ongoing visibility/alerts and settled Wallet/Activity/Admin convergence, then remaining journeys/overlays. Reconcile prior transaction evidence; do not repeat completed financial operations for proof.

Preserve the seven shared contracts: product/financial meaning; API/schema; authentication/state; realtime/freshness; financial presentation; responsive design; engineering evidence. FC01–FC08, FI01–FI08, P1–P7 and R01–R08 dispositions remain revision-bound; preserve implemented paths and address only evidenced remaining defects and proof gaps.

Explicit carry-forward from the original approved backlog:
- NEXI-01-06 session expiry/reconnect/switch and NEXI-01-08 wallet chooser, wrong network, recovery; explain stale/unavailable state and investigate authenticated refresh/401. NEXI-03-02 deposit address/network/instructions; NEXI-04-03 transfer rejection (S03).
- NEXI-05-01 Admin global terms save/readback and NEXI-05-06 countdown/entry/expiry; prove Ongoing visibility and operator alerts before natural expiry, settled Wallet/Activity/Admin/Ledger convergence, historical 1-USDT discrepancy and exact screenshot trade identity. 480s/300% is a historical configurable acceptance example, not a fixed setting; research outcome controls only within approved isolated research scope and separate authorization. Never replay completed transactions for evidence.
- NEXI-06-03 Spot rejection (S04), NEXI-06-07 Spot Activity/notifications, NEXI-07-04 Margin lifecycle, NEXI-08-04 Loans blocked journey, NEXI-12-01 profile/referral/session, NEXI-14-02 disabled-control explanation. These are historical fail/block obligations, not newly verified defects. Retain all 113 original criteria, 18 journeys and seven overlays.
- Market reference ingress: preserve queue/drop, age/high-water, Valkey pipeline timing/result and Socket.IO fanout diagnostics, required ticker/finalized-candle recovery and stale-state proof. Distinguish MOEX DNS/TLS/HTTP/provider failure phase if still applicable to approved selected provider scope; no arbitrary tuning or provider expansion.
- R07: reconcile installed dependencies and exact-lock advisory applicability (including historical cross-spawn, engine.io and glob findings) against current source and supported versions; no blind major upgrade or reinstall.
- Contract owner: Backend DTO/guards/serialization → docs/contracts/openapi.json → Backend Hey API generator → shared/contracts/generated → Admin/Public consumers. API operation map is navigation; Postman is a scoped read-only contract subset. Preserve generator ownership. S05 superseded by two active roles and retirement of runtime role mutation; no generated artifact edits by hand.
- Test evidence: qualify 35 conditional Backend reuse candidates; 105 historically passing suites have changed literal dependencies, one new lock-renewal suite and four unexecuted native rollback cases. Final affected set depends on final candidate, full dependency/fixture/runtime parity and migration discovery. No unconditional test exclusions yet.

Original pre-consolidation active wording remains recoverable with git show aa9af89:tasks/plan.md and git show aa9af89:tasks/todo.md. The carry-forward restores explicit obligations, not prior completion claims.

Earlier closure plans below are historical, not permission or current completion declarations.

## Historical FC/FI plan (preserved from the existing task record)

## Historical 30 Nov 2026 source campaign progress (superseded by the corrective closure authority above)

The current authorized campaign aligned all three canonical dependency stores and regenerated the pinned Prisma client, applied generated API response types to affected Admin/Public consumers, corrected the Admin Messages selector’s transient-network behavior, reused shared Loan query read types, and reconciled the current API operation map/Postman metadata. Existing prior financial, queue, Admin/Public framework and session-isolation source is preserved. The updated receipt in `tasks/evidence/NEXI_FINAL_FRAMEWORK_SOURCE_CLOSURE_20261130.md` contains exact dependency identities, static review, execution handles, and limitations.

That paragraph described the source-only phase before the owner's separate corrective-verification authorization. The current baseline and exact outcomes are recorded above and in the final corrective evidence receipt.

## Historical execution order — earlier corrective closure claim (revision-bound)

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
