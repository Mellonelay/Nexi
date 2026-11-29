# NEXI FC/FI implementation progress — 2026-11-29

## TASK
FC02–FC05 continuation: preserve synthetic accounting boundaries, close the reviewed global configuration race, keep uncertain Public submissions recoverable, and make Admin/Public balance/position readbacks authoritative.

## SOURCE
Canonical VM repository: /home/mellonelay1999/workspaces/Nexi.
HEAD remains approved baseline 2813a0cbe4ef6eae46099f3e951055eb62d992dd; all existing dirty candidate changes are preserved. This is an uncommitted source candidate.

Focused current changes include:
- backend/src/d1/d1-financial-command.gateway.ts: required synthetic account projections, paired transfer partition CAS, global Binary policy version fence using BEGIN IMMEDIATE guarded RETURNING, atomic configuration materialization/audit/outbox.
- backend/src/admin/admin.dto.ts, backend/src/admin/admin.service.ts, Admin/src/admin/data/nexi-api-provider.ts, Admin/src/routes/binary.tsx: Admin policy update sends the operator-observed version.
- backend/src/binary/binary.service.ts, backend/src/binary/binary.dto.ts, frontend/app/dashboard/binary/page.tsx, docs/contracts/openapi.json: machine-readable stale-review conflict and original idempotency key acknowledgement contract; generic 409 remains an uncertain submission.
- Admin/src/routes/binary.tsx, frontend/app/dashboard/wallet/page.tsx: visible-route refresh plus focus/online/visibility recovery.
- frontend/app/dashboard/wallet/balance-partitions.mjs: exact-decimal standard Binary partition projection; Overview omits unpartitioned legacy Binary scope and excludes modeled synthetic value. Binary scope remains aggregate with synthetic values separately labeled.
- Regression source: backend/test/gate2/binary-global-initialization.spec.ts, frontend/tests/binary-configuration-review-contract.test.mjs, frontend/tests/wallet-synthetic-portfolio-boundary.test.mjs.

## KNOWLEDGE
- Live NEXI Knowledge MCPC @nexi-knowledge search and get_evidence retrieved verified passage passage::e90af8de0a25343e9aa83046, source hash matched. It directs identity/session-scoped TanStack query keys, AbortSignal cancellation, authorized invalidation, no financial mutation retries, stable intent recovery, SQLite as authority, and confirms Router SSR queryClient.query needs Query >=5.102.
- Live Admin package lock reports TanStack Query 5.104.2 (package range ^5.101.1), so the documented 5.102 capability threshold is satisfied by the locked package. Context7 /tanstack/query confirmed v5 refetchInterval, background polling default false, focus/reconnect refetch semantics. Use this when replacing manual Admin polling under FI04; avoid duplicating both mechanisms.
- Unified Graphify was explicitly selected with project_path=/home/mellonelay1999/workspaces/Nexi; exact readAssets node and neighbors plus directed shortest path to estimatePortfolio were queried. Graph stats identify graph build f92ccd4173c71fcc65d07fc6131fdd18031e0f63, stale versus approved baseline 2813a0c; relationships were navigation only and current source was checked. Do not refresh graph until source closure.
- Structura JSON Diff compared baseline and candidate OpenAPI projections for /admin/binary/global-config and /binary/position; 16 structural changes (8 added, 1 removed, 7 values changed), including expectedVersion request field, stale 409, Binary response schema and idempotency key. API Documentation Checker returned out_of_scope; no Postman workspace artifact was modified.

## METHOD
SentinelX native sentinel_script_run, interpreter=python3, batched source extracts and contract checks; advanced unified Graphify exact-node/neighbor/path/stat queries; live NEXI Knowledge search plus canonical evidence retrieval; Context7 version-specific TanStack Query reference; Structura OpenAPI subset comparison. One coordinator performed writes after inspecting existing candidate. No application tests/builds/migrations were run.

## LANES
R0 coordinating implementation. No active delegated writes; all VM source edits in this slice were sequentially integrated by the single coordinator. Prior verified subagent reports remain part of the earlier checkpoint and were not re-executed.

## PROOF
- git diff --check exit 0.
- OpenAPI JSON parsed; required request/response fields and 409 response are present.
- Source correlation confirms Admin request carries draft version, Gateway checks expected policy version both before work and inside atomic SQLite batch, stale submissions return typed conflicts, Public releases only the typed stale review key.
- Full-scale existing configuration fixture uses 53 pairs/265 rows and covers atomic rollback, version history and original idempotency; new stale-version regression source was added.
- Wallet partition arithmetic regression source verifies exact decimal subtraction, missing provenance fail-closed behavior, and inconsistent partition rejection.
- Historical natural settlement and Ledger/Activity behavior preserved.
- No test or build result is claimed.

## NEXT
Continue remaining FC04–FC08 source closure and regression source. Then pin FC baseline before FI01–FI08. During FI04 migrate Admin view state to native TanStack Query v5 using the locked compatible version, identity-scoped keys, targeted authorized invalidation/refetch, and remove interim manual interval rather than leaving two competing refresh owners. Keep all application tests/builds/release activity deferred until source closure and subsequent authorization.


## Timeout resumption checkpoint — 29 Nov 2026

### TASK
Resume the existing FC implementation after interrupted execution; double-check preserved work, repair only newly verified source gaps, and continue toward integrated FC closure without repeating completed research.

### SOURCE
- Canonical source: /home/mellonelay1999/workspaces/Nexi
- HEAD: 2813a0cbe4ef6eae46099f3e951055eb62d992dd; dirty working tree is the preserved candidate. No reset, commit, application test, build, live migration, financial mutation, service change, browser run, or deployment.
- Added direct BINARY operator-debit partition regression to backend/test/d1/wallet-account-transfer.local-sqlite.spec.ts: ordinary value is consumed first, synthetic remainder is debited with provenance, and same-key replay does not debit again.
- Extended backend/src/binary/binary.dto.ts and docs/contracts/openapi.json with Binary response fields used by clients, including original idempotency correlation, funding provenance, accepted policy version, research control, quote/settlement metadata, optional persisted simulation details, and the settlement wrapper. /binary/position documents 201 and typed stale-review 409; current/history describe response arrays.
- Retained existing SQLite additive migration semantics: synthetic partitions default to zero, so historical balances remain standard rather than being reclassified.
- Existing Admin snapshot authorization fix remains: binary-only permission can receive payload-free Binary invalidation, but cannot fetch communication snapshots.
- Existing FC03 stale-policy acceptance and uncertainty recovery changes retained.

### KNOWLEDGE
- Queried live @nexi-knowledge via /usr/local/bin/nexi-mcpc; retrieved passage::23df11200c85abec7cb2fdd1 (SQLite/financial transaction boundary) and passage::1f2659db5f759ece0cbdc8f7 (NestJS financial intent recovery). Both get_evidence results reported manifest_sha_matches=true.
- Applied the financial guidance: version/eligibility fencing belongs inside the atomic acceptance transaction; financial reads must carry all balance partitions; generic 409/5xx or lost acknowledgement cannot clear/reissue a financial intent.
- Read host v3.5 SentinelX execution instructions and followed single-writer/source-first boundaries.

### METHOD
- Bounded Python sentinel_script_run batches on the canonical VM for repository status, source excerpts, OpenAPI reference integrity, syntax-only transpilation, and diff checks.
- Used project TypeScript packages for syntax-only transpilation (no typecheck/build): Backend, Admin and Public touched TS/TSX parse with zero diagnostics; added JS/MJS regression sources parse with node --check.
- Applied advanced unified Graphify exact/query DFS/BFS and explicit call,field relation filters to locate account, transfer, Binary settlement, Admin lifecycle and Public consumers. Graph reports 37,425 nodes/75,506 edges/1,199 communities, built at f92ccd4173c71fcc65d07fc6131fdd18031e0f63, stale against current HEAD. Graph results were navigation only; exact current-source nodes missing from this old index were treated as graph staleness, not absent behavior. No graph refresh.
- git diff --check exit 0. Parsed docs/contracts/openapi.json; 254 paths, 111 schemas and 146 local schema references, all resolved.
- Earlier isolated SQLite rollback/config-version probes are retained as prior-revision evidence; they were not repeated in this resumed slice. No application tests or builds were executed.
- Current OpenAPI correctness was checked structurally, but full framework Swagger generation and runtime response validation remain deferred.

### LANES
- R0 integrated all writes. Existing completed W1/W2/W3 and prior R1 findings were reused; no parallel writer created.
- Read-only fc_r1_review follow-up is pending, scoped to updated accounting debit, Binary API schema, and socket permission/consumer changes. Its result must be reconciled before FC08 closure.

### PROOF
- Current HEAD unchanged at approved base; all prior modifications remain present.
- New debit regression source passes TypeScript syntax parsing only; it has not been executed.
- Touched source syntax parsing and JS syntax checks succeeded.
- OpenAPI JSON and local reference checks succeeded.
- git diff --check succeeded.
- Earlier verified config/rollback/recovery behavior remains historical evidence, not a pass on the entire current candidate.
- No implementation, runtime, app-test, build, migration, deployment, or product-acceptance claim is made from these checks.

### NEXT
- Receive and reconcile the independent read-only review.
- Continue FC02–FC08 gap closure and remaining approved operation coverage; tasks remain open. Do not start FI01–FI08 until the corrected FC baseline is source-closed and pinned per tasks/plan.md.
- Then apply established revision-aware Graphify/Knowledge refresh at source closure, not mid-edit. Tests, builds and release remain deferred by owner rule and authorization boundaries.



## Independent review and shared-batch caller reconciliation — 29 Nov 2026

### TASK
Address focused R1 review; close the concrete mixed-funding metadata ambiguity and check every backend source caller of the local SQLite batch boundary.

### SOURCE
- HEAD remains 2813a0cbe4ef6eae46099f3e951055eb62d992dd; uncommitted candidate preserved.
- backend/src/d1/d1-financial-command.gateway.ts: Admin BINARY adjustment metadata now classifies STANDARD, SYNTHETIC, or MIXED according to which balance partitions were changed, and records exact standardAvailableDelta and syntheticAvailableDelta.
- backend/test/d1/wallet-account-transfer.local-sqlite.spec.ts: mixed debit source assertion expects MIXED with standard -1 and synthetic -1.5, alongside replay and resulting partition balances.
- R1 reviewer verified schemas and Admin invalidation/security paths; their only semantics concern was the mixed debit label, corrected above.

### KNOWLEDGE
- Reused hash-verified SQLite durable command and NestJS financial intent recovery passages recorded in the preceding checkpoint. No new framework research was necessary.
- SQLite remains the atomic authority; no chunked commits or separate financial state were introduced.

### METHOD
- TypeScript compiler API AST parsed all TypeScript sources under backend/src, enumerating .batch callsites and classifying literal/dynamic statement-array construction.
- 103 bridge.batch source callsites: 98 statically sized with maximum 16 statements; the five non-literal calls are scoped helper returns or the fixed five Ledger scopes. Currency create returns exactly three statements. Deposit-claim submission/review/credit helpers construct fixed transaction lists. The only large batch is Binary global policy: 265 pair-duration rows plus 3 audit/outbox = 268 under the local bridge's 512 ceiling, within one IMMEDIATE transaction.
- This is a bounded source cardinality analysis, not a workload-duration or production throughput benchmark.
- R1 read-only current-diff review completed; current source remains the authority because the unified graph is stale.
- Source syntax-only transpilation and JS parser checks passed after the metadata correction; git diff --check passed. No app tests/builds were run.

### LANES
- R0 applied the targeted correction and integrated the read-only R1 review. No parallel writes.

### PROOF
- R1 found no new confirmed defect in account projection, transfer/debit CAS, Binary DTO/OpenAPI set, or Admin invalidation permission alignment.
- Mixed debit provenance ambiguity corrected and regression expectation source updated.
- Batch callsite count/cardinality result above; 268 statement atomic policy write remains below 512 and is not split.
- No test, build, runtime load, migration, financial-state, or deployment claim.

### NEXT
Continue remaining FC02–FC08 operation and source closure; tasks remain open. Keep FI01–FI08 queued until FC baseline passes independent integrated source review. Follow source-first verification gate.




## Transaction-time Binary intent recovery and authority checkpoint — 29 Nov 2026


### TASK

- FC05/FC07: distinguish transaction-time stale reviewed terms from other guarded no-ops and preserve uncertain economic intent; reconcile affected active operator guidance.


### SOURCE

- Repository HEAD remains 2813a0cbe4ef6eae46099f3e951055eb62d992dd; coordinated source remains uncommitted and preserved.

- backend/src/d1/d1-financial-command.gateway.ts: after first-row guard no-op, reads the durable position by user and idempotency key, validates original pair/side/duration/configuration/stake, and returns replay if already accepted. It emits BINARY_CONFIGURATION_STALE only when the latest persisted configuration version differs; other no-ops return BINARY_OPEN_CONFLICT.

- backend/test/d1/wallet-account-transfer.local-sqlite.spec.ts: added source regressions for concurrent identical intent (one position/posting, replay receipt) and transaction-time stale policy (typed stale response, no posting).

- docs/contracts/openapi.json and docs/contracts/NEXI_API_OPERATION_MAP.md: Binary open-position 409 contract describes proven stale-review and unresolved guarded-conflict outcomes and enumerates both codes.

- Admin/docs/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md: current withdrawal workflow describes supported additional review/approve/reject/failure recording and removes the obsolete claim that unsupported processing/completed controls are still correction candidates; the 2026-11-19 Content Manager permission discrepancy is retained as historical and superseded by the aligned local role definition.


### KNOWLEDGE

- Applied the already hash-verified NEXI Knowledge MCPC SQLite transaction and financial-intent recovery guidance; reused the current NEXI plan and existing source contracts. No new framework research was needed.


### METHOD

- Bounded SentinelX Python scripts reconciled source, OpenAPI, operator-guide authority, task state and Git identity. Current diff remains on the approved baseline.

- Source checks: git diff --check; TypeScript compiler API syntax-only transpilation of 26 changed TS/TSX source/test files; Node parser checks on the existing frontend regression-source set; OpenAPI JSON parse and resolution of all 146 local refs.

- SentinelX audit.jsonl was inspected by metadata only (5,061 records total); recent sampled script_run entries returned ok=true and returncode=0. Audit payloads were not dumped.


### LANES

- R0 implemented and integrated the focused Backend, regression-source, OpenAPI and guide corrections. Existing read-only R1 review remains part of prior receipt; no new agent or writer was created.


### PROOF

- Syntax, JSON/reference and diff-whitespace checks passed. These are source-level checks only; regression tests were not executed.

- Latest source status: HEAD unchanged, dirty coordinated candidate preserved. No app tests, build, migration, live service/balance/configuration action, deployment or UI acceptance.

- FC01 is the only one of FC01–FC08 marked complete in the active TODO. FC02–FC08 remain open; FI01–FI08 have not started and remain queued after FC08. Candidate work is substantive but not complete or independently accepted.


### NEXT

- Finish remaining FC02–FC08 source/authority coverage, independently reconcile the entire cross-layer diff, and pin the corrected FC baseline. Then execute FI01–FI08 from tasks/plan.md; refresh Graphify/Knowledge at the revision-matched source boundary. Consolidated application tests/builds/release/UI acceptance remain deferred by owner source-first rule and separate authorization.
