# NEXI — active release and acceptance queue

## 4 December 2026 — latest owner correction and integration queue

This section supersedes earlier dated statements below that prohibit local commit or Work-host delegation. The owner now explicitly authorizes reconciliation and a local commit of the current completed source work, asks for a measured remaining-task frontier, concurrent Work-host subagents, and a current DEV Graphify/GraphWiki refresh. This does not authorize push, deployment, service changes, database migration, or financial-state operations.

- **Execution topology:** Work-host Codex runs in the ChatGPT-side runtime and is the subagent/orchestration route; VM Codex CLI is not required. SentinelX/RDC remain VM execution routes. Use one integration/Git writer and disjoint lanes.
- **Current candidate at intake:** branch `main`, HEAD `80465b94b58d859ed27c11e3e043972620391290`; 25 tracked files modified, 2 untracked; index empty; aggregate tracked diff +614/-110. These counts are a timestamped baseline and must be refreshed after lane integration.
- **Review/decision status:** the conversion quote-key owner/concurrency race is fixed in source, source-reviewed and statically parsed; its regression definition remains unexecuted. Convert’s all-wallet-assets scope and Mining cancellation’s UI/backend/operating-model conflict still await owner-policy answers and remain open.
- **Source review/readback:** Options, Loan, identity/J15/J16 and core Spot/Margin reviews found no proven source defect. Spot Admin readback and reserve detail remain readback/acceptance gaps. Notifications/market use snapshot recovery; exact replay remains intentionally deferred, and possible Market subscriber `end` recovery is not proven. Continue original receipt readback for Options, Spot/Margin, Mining, Loan, Convert/Transfer, Deposit/Withdrawal, SIWE/KYC, communications and market recovery; do not replay financial operations.
- **Contract status:** Deposit/Withdrawal/Transfer response-schema gaps are corrected in the controller and OpenAPI; this is not runtime-tested. Regenerate the shared client after source closure.
- **Acceptance/evidence still open:** original 113 criteria, 18 journeys, seven overlays, 20 historical records, 30 mobile findings, and remaining dependency/evidence dispositions.
- **Workflow:** finish and review all source changes first, reconcile task state and preserve evidence; then locally commit the authorized candidate. Update DEV Graphify and GraphWiki against the exact resulting source identity and record report/hash/counts. Only then proceed to the properly authorized verification/release phase.
- **Proof boundary:** source regressions are definitions, not executed tests. All 113 acceptance criteria remain `NOT_TESTED`; no test/typecheck/build/migration/runtime/financial/acceptance result is claimed here. Later verification/release gates remain open.


## 4 December 2026 — active parallel source work

- A/B: inspect Options expiry -> approved outcome -> Ledger/Activity/Wallet -> Public/Admin/alert against original receipts, plus Mining durable accrual/entitlements, Loan immutable repayment and Spot/Margin order lifecycle.
- Consumer source: CONVERSION_ACCEPTED notifications and Public Wallet Activity now present durable Funding/Spot account identity; added unexecuted regression definitions and reconciled test inventory fingerprints.
- C/D: Convert Funding/Spot persisted scope, crypto eligibility, isolated provider failures, OpenAPI/generated contracts and Public economic recovery have source edits and unexecuted regression definitions. Original 0.00001-BTC evidence is NOT resolved by source alone.
- Source navigation: the prior DEV graph counts are stale. The isolated dirty candidate extract passed structural integrity: 7,601 nodes, 21,765 edges, 220 communities, 230 GraphWiki articles plus index; 12 loops (11 legitimate and 1 name-resolution false edge), zero dangling or duplicate records. It remains unpublished and must be regenerated from the final committed HEAD. Use actual source as revision truth; preserve GitDiagram committed architecture and the LIVE reference graph. Single writer for shared financial/contract files.
- Acceptance: retain 113/113 NOT_TESTED and historic journeys/overlays/mobile findings. Do not run application tests/builds/migrations/deploys or financial operations before separately authorized phase.

## Active committed source continuation

**Git:** main HEAD `80465b94b58d859ed27c11e3e043972620391290` with the preserved Directive 83648 working-tree candidate and source regression definitions; local commit is owner-authorized and pending integration/review. Earlier cumulative commit `468c74f1...` remains. **Graph:** prior DEV counts (7,593 nodes, 21,749 edges, 238 communities, 248 wiki articles) are stale. The isolated dirty-candidate extract passed structural integrity at 7,601 nodes, 21,765 edges, 220 communities, and 230 GraphWiki articles plus index; 12 loops consist of 11 legitimate loops and one name-resolution false edge, with zero dangling/duplicate records. It is unpublished and must be regenerated against final committed HEAD. Do not conflate this extract with the LIVE reference graph.

**First unfinished operations:** (A) complete actual Options accepted configuration/expiry/settlement and Ledger→Wallet/Activity→Public/Admin/alerts readback; (B) Mining reward/entitlement/legacy accounting, Loan eligibility/collateral/repayment, Spot/Margin fill lifecycle; (C) 113 original criteria + 18 journeys + seven overlays + 20 historical records + 30 mobile findings and repo evidence dispositions, without promoting historical PASS; (D) consumer/OpenAPI generated parity, native dependency/ABI, R04/R07 and preserved proof equivalence; continue Convert, Transfer, Deposit, Withdrawal, SIWE, KYC, communications, market crypto and selected stock/metal source packages as actual deficiencies establish them. Use disjoint lanes and one shared writer; source-first.

**Current proof:** all 113 criteria `NOT_TESTED`. Regression definitions exist but were not executed. A commit and code-only graph prove source identity/topology only. Maintain restrictions on application tests/typechecks/builds/CI, migration, runtime, financial operations, deployment, push and Work absent later specific authorization. Earlier dated blocks below document how this checkpoint was reached, not uncommitted current work.

## Current r12 successor continuation — further authorized source deltas, 3 Dec 2026

- **Loan duplicate application identity:** The canonical SQLite `applyLoan` path already rejects changed original plan, amount, term and collateral, but previously returned an identical concurrent `INSERT OR IGNORE` as though newly created. It now returns `replayed: true` when the durable insert changed zero rows, preserving the one original loan application. Regression source added, not executed. Historical collateral/eligibility disagreement remains unverified against the original customer/plan identity.
- **Mining historical readback strengthening:** `rewardCount` now counts only accruals linked to both exact posted Ledger and completed Activity rows; orphaned accruals cannot silently advance a workflow checkpoint. Legacy/partial receipts must be diagnosed and reconciled, not invented.


- **Additional disjoint source packages:** Binary genuine settlement independently verifies the accepted stake, entry/expiry, original intent, versioned configuration and payout, actual pair asset, immutable historical quote identity and price-derived CALL/PUT outcome before touching Ledger. The account CAS also fences original accepted economic identifiers. An unapproved early snapshot cannot suppress a later approved one in the bounded expiry scan; if no authentic approved observation exists, the position stays unsettled instead of being counted LOSS.
- **Mining accrued reward proof:** A same-day subscription watermark is not an economic receipt. MiningService checks the native daily checkpoint; the checkpoint verifies the MiningRewardAccrual identifier against LedgerPosting and completed Activity, and reports a missing receipt as inconsistent instead of a paid reward.
- **Convert concurrent replay:** Another equal-key accept that commits between initial OPEN read and SQLite execution is recovered from the original immutable ACCEPTED quote with the same actor/key/assets/amounts, not repeated as a new conversion. Different keys are rejected. Existing paired Ledger, Activity and Outbox remain untouched. Original 0.00001 BTC historical evidence still requires identity-specific readback.
- **Verification boundary:** All new regression-source cases are unexecuted; no test, discovery, typecheck, build, CI, service, financial operation or release action. No 1-USDT Options or 10-USDT Mining transaction was repeated. Current acceptance remains 113/113 NOT_TESTED.

## Subsequent source-only financial/mining correction — 3 Dec 2026

Following r12 the active dirty candidate adds: immutable Options stake/original-key/configuration and payout/outcome enforcement at the SQLite gateway, approved historical expiry quote selection, pair-snapshot provenance and atomic settlement CAS; Mining daily receipt reconciliation that verifies accrual posting plus completed Activity rather than trusting `lastRewardPaid`. Existing Margin fill and Convert paired-settlement source paths were independently inspected; historical 2× Margin/0.00001 BTC cases remain receipt-specific verification obligations, not proven current missing implementations. Existing regression-source files were amended but **not executed**. No 1-USDT Options or 10-USDT Mining transaction was replayed. All 113 current candidate statuses remain NOT_TESTED. Source closure still incomplete. Read latest checksum-manifest and native context rather than dated path counts below.

## Current source-only continuation after r11 — 3 Dec 2026

The active source is the preserved `main` checkout at `1654e9a6ef8627618fddbf1690e5692ea75805ba` plus the **uncommitted working tree**. The existing native continuation `sxc_TQ5KKBV5` remains authoritative for progress; older 80-, 74-, and 67-path figures below are dated source checkpoints, not current inventory. Final changed-file SHA and count must come from the latest verified Git status and source-only recovery manifest. Index remains empty. No release, app tests, builds, migration, service or customer financial operations are authorized.

- **A Options:** version-pinned genuine settlement now resolves the earliest approved bounded expiry-window `MarketQuoteSnapshot` after entry sequence rather than a late retry's latest market price. No usable observation means `SETTLEMENT_DELAYED`, not LOSS. Market quote retention now excludes the exact expiry evidence window for ACTIVE/SETTLING/SETTLEMENT_DELAYED positions; this is a *source correction*, not proof of historical 1-USDT settlement, lifecycle, cost or long-outage behavior.
- **B Admin/Public:** the seven persisted-identity `deposit_wallet.edit` mutation guards and client disabled controls were read, not rewritten or acceptance-tested. Admin Users now shows actual guarded per-customer Mining subscription receipts, status and amounts as holdings distinct from absent product-entitlement flags. Existing Private KYC evidence HEAD/GET no longer create a missing private directory; authenticated PUT remains the writer. The historical 10-USDT/NO discrepancy is not resolved without original account/receipt readback.
- **D Contract:** Backend exact-one recipient guard now matches the transfer controller `@ApiBody`, checked-in OpenAPI and exclusive generated TypeScript DTO. Mandatory withdrawal `reviewedFee` present in Backend and the API required list. Contract regeneration output parity remains a future authorized source action if necessary; no HTTP call made.
- **C Canonical evidence:** current Product Acceptance, 113-row tracker, task queue and existing P1–P7 frontier were updated in place. All 113 candidate criteria remain `NOT_TESTED`; four exact criterion notes updated. Full causal closure of 18 journeys, seven overlays and legacy/mobile records remains incomplete. Existing R07 dependency advisories/parent compatibility remain unresolved, no forced package upgrades. R04 lease/heartbeat present in source, not proven under runtime failure.
- **Allowed static review:** 58 dirty TS/TSX/JS sources parsed without diagnostics, all four dependency-ordered source checks passed (AST, JSON manifest, contract/ownership assertions, Git whitespace). No application test, typecheck, build or CI rerun was performed. Current recoverability is maintained by a separate byte/hash-verified archive under the existing VM engineering evidence root.

**Next source gaps:** complete Options Admin Ongoing and operator alert through backend settle receipts, Ledger/Wallet/Activity/Public/Admin; source-trace Spot partial fills/Margin, Mining reward/entitlement, Loan collateral/eligibility, Convert and authorized Deposit/Withdrawal; then J01/J15/J16, communications and market recovery and full per-criterion source dispositions. Preserve original transaction identities; no replay. Do not promote static source evidence or old PASS into current acceptance.

## Latest owner-authorized cumulative source package — 3 Dec 2026

Working source baseline `1654e9a`, **80 changed paths (67 modified, 10 deleted, 3 untracked)** at this incremental checkpoint. This is a dirty source candidate, not a committed or deployed artifact.

Implementation now present in source, awaiting application verification:
- **A Financial:** committed user-to-user transfer replay addressed by recipient code checks the original durable recipient, actor, amount and asset before any current code-index lookup or account provisioning. Changed recipient/amount rejects reuse; both/neither recipient identifiers fail closed before economic lookup. Existing same-user replay/withdrawal guards retained. Added unexecuted original-code and changed-code regression cases.
- **B Admin/Public:** Spot depth price/quantity columns align with headers and retain raw click-to-fill; Recent Trades title/status wraps. Wallet header removes reserved mobile offset; asset discovery distinguishes absent account from actual zero. Options shows concise available balance and an adaptive result dialog, suppressing terminal monetary amounts until WIN/LOSS. Dynamic duration/payout/limits, approved Admin roles and persisted financial semantics retained.
- **A/B Realtime readback:** committed `ADMIN_BALANCE_ADJUSTMENT_CREDIT/DEBIT` outbox events now flow through existing LocalQueueConsumer to customer-specific durable notifications with account/amount/asset/direction, preserving Admin adjustment Ledger, Activity and audit writes. Regression source added, not executed.
- **A Financial integrity:** original Admin balance-correction batch now enforces required LedgerPosting, LedgerAuditEvent, LedgerIdempotency completion, Activity, AdminAuditLog and EventOutbox projections within the existing SQLite IMMEDIATE transaction via transaction-local guard indexes 3/4/5/6/7/8. This prevents post-commit detection of a missing required row. Existing financial postings and economic terms not altered; source regression mock corrected, no application test.
- **C Historical requirements:** LEGACY-01..LEGACY-20 now have individual applicability and source-owner dispositions in the canonical acceptance document; historical accepted-unverified and retired constraints remain explicit.
- **D Dependency qualification R07:** current isolated Backend/Public root dependency stores pin glob@13.0.7 and minimatch@10.2.6, with exact-version OSV/npm scan reporting 1 moderate GHSA-qxr8-q827-836c for glob and 2 moderate GHSAs c859-jr93-m5j4/g3hv-75wg-m249 for minimatch. ws@8.23.1 had no reported finding. Parent @sentry/bundler-plugins, Jest and TypeScript ESLint dependency ranges require glob ^13 / minimatch ^10, whereas reported fixes are glob 14/minimatch 11: unresolved parent compatibility and release exposure; do not force major overrides or touch canonical release dependencies. Subsequent authorization required for compatible update and app verification.
- **C Product acceptance:** original 30 W/C/O/T/S/R mobile findings individually linked into the one existing acceptance authority: 10 source corrections present but unaccepted, 3 intentional interaction scenarios, 17 source-unqualified. Eleven additional original criterion notes supplemented, without changing historical evidence or claiming a current PASS. All 113 remain NOT_TESTED.
- **D Evidence:** 207 test inventory entries, 113 literal-dependent/changed-source candidates, 94 conditional; 24 changed regression-source paths, 25 application source paths; 191 preserved receipt files and 225 historical proof records not promoted to current proof. Current inventory/proof index re-fingerprinted. Existing isolated dev dependencies retained.
- **Evidence/method:** exact cached Knowledge and development Graphify (committed base, not dirty proof), bounded concurrent Python source packages, syntax-only TypeScript AST parsing and Git diff whitespace checks. No application tests, typechecks, builds, release sync, migrations, service change, browser acceptance, financial operation, commit or push.

**Incremental source work (after r11; 3 Dec):** Options expiry now uses earliest bounded durable market snapshot rather than the latest quote on delayed retries; no eligible evidence keeps position delayed. Recipient DTO/OpenAPI/generated union now exposes Backend’s exact-one-recipient rule. Seven Admin deposit-wallet mutation guards and read-only ADMIN UI confirmed in source. Private KYC missing-evidence HEAD/GET no longer create a private directory; the regression case is unexecuted. Source regression files updated but not executed. Current source candidate remains uncommitted and full J01–J18 closure unproven.

**Further source work (3 Dec):** Market snapshot retention now preserves any eligible quote evidence for outstanding natural binary settlement rather than pruning it after 72 hours; source regression amended, no app run. Admin Users surfaces actual per-customer mining subscriptions, amount/status/receipt through optional validated userId query on the existing permission-guarded Admin subscription endpoint instead of treating absent entitlement fields as holdings; original historical Mining discrepancy still needs same-customer proof. KYC missing-parent read-only lookup corrected. No current acceptance status raised.

**Still open:** Complete all 18 journey source-to-consumer dispositions (notably Options Admin/config/Ongoing→genuine expiry→Ledger/Public, Spot/Margin partial-fill/repayment, Mining entitlement/yield, Loan eligibility, deposit/withdrawal authorized terms, J01/J15/J16, full notifications and market recovery). Qualify all historic concrete failures against original transaction/evidence identities without repeating operations. Reconcile every remaining original criterion and 20 legacy records semantically, residual genuine repo organization and R04/R07 dependency/scheduler evidence. Then one coordinated integration/source review and only separately authorized verification/release/Work acceptance. Do not equate local fixes with full source closure.

The dated 74-path revision-8/revision-10 and earlier 67-path intake summaries below remain **historical checkpoints**. They are not current inventory or authorization replacements.

### Current source workstream checkpoints (source-only, not application-tested)

- [x] **A:** original recipient-code committed transfer replay and changed-recipient guard; Backend regression source added.
- [x] **A/B:** Admin adjustment outbox → existing local queue → customer notification consumer source completed; regression source added.
- [x] **B:** Spot depth/Recent Trades geometry, Wallet absent-account/offset, Options balance/result semantics; Public source-regression cases updated.
- [x] **C:** 30 original mobile findings joined to the canonical acceptance authority with explicit current source classes; original 113 remain NOT_TESTED.
- [x] **D:** 207 existing test/evidence entries recounted and current source+test hashes updated without test execution; proof index updated.
- [ ] Complete the complete actual A financial/economic lifecycle, B Admin/Public and recovery, C requirements/organization, D contracts/evidence/reproducibility under the owner directive. Prior source corrections must be reused.
- [ ] Source integration review of all changed producers/consumers plus full product semantic disposition; do not claim complete from these five bounded changes.
- [ ] Separately authorized application discovery/tests/typecheck/build/release/DB/browsers, financial journeys and Work acceptance only after source closure.


## Owner-authorized source-only continuation — 3 Dec 2026

**ACTIVE — owner-authorized normal ChatGPT source-only continuation (2026-12-03).** Source, isolated development dependency corrections, source contract generation, regression-source changes and justified organization/evidence reconciliation are authorized. ZERO application tests, typechecks, builds, CI reruns, migrations, deployment, service activation, browser acceptance, provisioning, financial operations, commits/push or Work delegation. Source closure remains incomplete; source changes are not product acceptance.

- Successor source progress (December 3; unexecuted): shared Admin principal-fenced pagination; Public notification history and session fences; read-only exact scope-transfer replay before current eligibility, concurrent identical paired-transfer recovery and truthful internal-transfer replay flag. Added/updated six regression source files; no application tests run.
- Follow-up: private deposit-proof intent and upload now bound to original principal/login generation; deposit/transfer stale completions and draft/submission lock changes fenced. Two root-owned modal files edited via allowed SentinelX native edit after exact dry-run; original ownership/modes preserved, four byte-verified preimages moved outside checkout. Source regression added, not executed.
- Corrected acceptance tracker historical/current status separation, S01–S05 dispositions, historical failure and journey summaries, and twelve specific transfer/deposit/communication source dispositions. Current candidate all 113 NOT_TESTED; no semantic closure claimed.
- Fallow package-root doctor on Backend/Admin/Public dependency PASS; root remains deliberately degraded, no merged dependencies. Targeted CodeScene and source Graphify used; one Knowledge/Graphify gate returned fallback and direct exact source review was used.
- Archived three superseded October Codex claims and their old CURRENT view without deleting historical bytes. Current normal ChatGPT is sole coordinator; no Work delegation.
- Next unfinished: independently review current changed financial receipt recovery and all producer/consumer paths; reconcile remaining plan items 1–7, native dependency/fixture applicability and remaining historical receipt gaps. Do not repeat completed source packages. Source closure incomplete; separately authorized verification/release remains prohibited.

- Engineering checkout: /home/mellonelay1999/workspaces/Nexi, main at 1654e9a6ef8627618fddbf1690e5692ea75805ba; live remote main b23c6fb26f3cdb87e4094ece32d71b2a291712a2, 7 ahead/0 behind, index empty at intake. Intake 67 changed paths (56 modified, 10 deleted, 1 untracked acceptance Markdown). The continuity update adds the formerly clean NEXI_CURRENT_STATE.md; consult final manifest for exact final status.
- Recovery checkpoint outside checkout: /srv/nexi/engineering-evidence/nexi-continuity-20261203-1654e9a/. Intake manifest, full binary tracked/index/unstaged patches, complete changed-file copies (including untracked document), status and November–December Git chronology preserved. Final manifest/patch will record four continuity-only edits. Do not restore over current source; compare first.
- Native continuation sxc_TQ5KKBV5 was revision 5 at intake; save with revision guard and verify returned revision. Parent sxc_91PPJ9GX r4, master sxc_3HZRQ6NJ. No new controller. Actual readback revision is authoritative.
- Last activated staging release d59e6fb, historical only; at handover API/Admin/Public inactive. Valkey/Jaeger running, browser display auto-restarting and VNC/openbox failed; do not start/stop them during handover.
- Sole acceptance authority docs/quality/NEXI_PRODUCT_ACCEPTANCE.md; 113 immutable criteria, 15 domains, 72 P0/41 P1, 18 journeys, 7 overlays, 20 historical requirements; 21 active/13 retired Admin routes. Historical 113/mobile docs now compatibility pointers; Git original at 1654e9a. Historical research wording must be read subject to explicit current isolation/disclosure and no genuine market or financial manipulation.
- Prior FC/FI closures belong to earlier revisions; retain them, do not restart. P1–P7 and R/S/D dispositions are updated by the latest frontier continuation, not by rewriting historical evidence.

- [x] Preserve intake complete diff and all changed bytes, original Git chronology and untracked acceptance document.
- [x] Acceptance consolidation, original criteria and historical statuses, tracker links, retired pointers and verified ten deletions; do not redo.
- [x] Preserve source-only financial projection, identity/notification, withdrawal and test configuration corrections (not application-tested).
- [ ] Complete remaining financial owner/consumer review and reviewedFee compatibility; exact remaining source questions in plan items 1–2.
- [ ] Complete J01/J15/J16 semantic and communication producer/consumer coverage, all original product criteria and shared contracts; plan items 3–5.
- [ ] Finish exact evidence equivalence, remaining dependency advisory and native discovery qualification; plan item 6.
- [ ] Only justified residual organization cleanup; plan item 7. No duplicate work.
- [ ] Separately authorized source pin, verification, release preparation/activation, original Work acceptance; plan item 8. No current execution.
- [ ] Native context revision save/readback is separately recorded in handover; do not assume revision 5 is current.

Historical records below preserved without promoting their claims.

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
