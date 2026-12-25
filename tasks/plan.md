# NEXI — active engineering and acceptance plan

## Current Phase 1 — 26 December 2026

Owner-corrected full repository and VM cleanup, resource optimization, SSOT and selective Git integration only: use [Current State](../NEXI_CURRENT_STATE.md), [Phase 2 repair handoff](todo.md#26-december--phase-2-repair-handoff-not-authorized-in-phase-1) and [Product Acceptance](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md). Historical 19 December source checkpoint is superseded by 21 December release evidence. No product repair, build/deploy, BrowserStack or TinyBrowser execution. Classify artifacts by actual consumers; retain source and minimal essential proof, delete obsolete raw data/archives, verify staged content, then validate DEV against the final source commit and publish the existing branch only. No LIVE refresh.

## Historical source handoff — 19 December 2026

Application code is locally pinned at `31cfbe7`; the last verified Public build is `cf76f52`. Follow [the current state](../NEXI_CURRENT_STATE.md), [commit reconciliation](evidence/NEXI_DOC_AUTHORITY_RECONCILIATION_20261219.md) and [canonical acceptance](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md). The updated Wallet, Transfer, Deposit/Withdrawal, Spot and Options source is not a repeat backlog from earlier evidence. Treat remaining candidate-matched authorization, physical-device and authenticated workflow verification as separate.

## Historical source handoff — 18 December 2026

The Admin readback, governance, outbox and notification fixes are consolidated in the commit containing this note. See the [current state](../NEXI_CURRENT_STATE.md#current-checkpoint--18-december-2026) and [qualified source receipt](evidence/NEXI_ADMIN_RUNTIME_READBACK_SOURCE_20261218.json). Prior phase checkpoints below are historical. The next separately authorized phase is exact-candidate qualification; do not assume deployment, a current published graph, or acceptance.

**Current phase:** EEC revision 19 independent-review source follow-up committed as `9fe34bb0d03401b3d23dfe24c07358b6cefb4775`, based on audited HEAD `710e4b7d3c9087c808fd4af95f0d42f6ded73972`; comparison baseline `374ba1079640c397bd720183be65a1e39e86b971` remains historical. Canonical OpenAPI/shared-client generation and Backend/Admin/Public no-emit TypeScript checks passed. Regression files were corrected but not executed. No full builds, runtime sync, deployment, migration or acceptance were performed. Consolidated qualification remains separate.

## Scope separation

Ten Deferred fixes, three historical investigations, original Revision 2 frontend requirements and architecture alignment are distinct. Preserve completed work, especially Options, manual Deposit and FINANCE-only Mining. FIX-08/FIX-09 are Public wording issues; RQ-04 now records the simple internal approval/debit workflow. The 482 rows are traceability, not a coding backlog.

Original [R2](evidence/NEXI_Consolidated_UI_UX_Repair_Specification_2026-12-11.rev2.zip), [Deferred Review](evidence/NEXI_Deferred_Fix_Review_2026-12-11.original.docx), [Stitch](evidence/nexi_full_connected_interactive_prototype_Final.original.html), [crosswalk](evidence/NEXI_COORDINATED_REPAIR_PREPARATION_20261211.json) and historical reconciliation entries remain intact.

## R2 — preserved source closure and qualification boundary

| Scope | Preserve / remaining responsibility |
|---|---|
| GEO/REACT | Existing shell, RootClientRuntime, header/dock, overlay, selector and navigation mechanisms; do not restart. S01 current-principal/session render and action fence completed; Q01 backend guard assessed. Q02 session-denial behavior corrected. |
| GLASS/HAPTIC/DS | Existing CSS/token generator and shared semantic primitives. Q03/Q04 source predicates reconciled in the completed R2 source checkpoint; actual visual/device proof remains later. |
| CHART/SPOT/MARGIN | Existing chart host, density, native panes/indicators, stream/worker recovery, depth/reference format, Spot and Margin controls remain preserved. The S01 owner fence is complete; Q01 required no policy change. T04 is the Product Acceptance modal focus/scroll-containment and dock-interaction requirement; its interaction proof remains pending. The separately named historical chart range regression is not T04. |
| OPT | Protected completed Options source. Original R2 OPT IDs guide future coverage, not repeat repair. Preserve accepted terms, research-only truthful outcome provenance, actual-value safeguards and audit. |
| WALLET/ASSET/MINING/LOAN/NOTIFY | Existing route/component implementations; S02 exact Wallet Activity type choices completed; Q05 producer-to-receipt mapping completed for verified Margin references. RQ-05 confirmed-zero policy/evidence remains distinct. Preserve actual financial behavior, provider precision and sourced descriptions. |
| Manual Withdrawal | Public submits a withdrawal request; Admin is notified; Pending until Approve or Reject. Approve finalizes the applicable Funding debit once, including the existing configured fee, and shows Approved. Reject shows Rejected without a final debit. External wallet payment is outside NEXI. Source follow-up committed at `9fe34bb0d03401b3d23dfe24c07358b6cefb4775`; qualification remains pending. |
| Investigations | Historical RQ-02/03/05, INV-01/02 and provider/profile questions are not required source tasks; INV-03 is physical qualification. Preserve existing source unless evidence demonstrates a current defect or owner authorizes work. |
| Integration | Existing source-derived contracts and causally affected consumers. The actual Deposit readiness regression declarations are aligned in source. Product Acceptance T01–T03 are Options requirements. T04 is modal focus/scroll containment and dock interaction; its proof remains pending, separate from the historical chart range regression. No test execution during source closure. |

Apply original R2 §20 and DESIGN, including five compact depth rows and adaptive primary-scroll Wallet. Change TSX, CSS, TS, tokens and existing JS runtime only where a demonstrated source gap warrants it. Backend support requires an actual indispensable authoritative data gap. Missing rendered/external/physical proof alone is not a coding task. Original grouped IDs retain their stated meaning; do not invent individual requirements or interpret review coverage as qualification.

The named S/Q findings were the source-completion frontier, not independent backlog items. Preserve the retained 195 requirements, 64 source groups and recorded scoped R2 closure. Rendered/physical and consolidated qualification remain separate; do not restart the R2 audit or redesign because later proof is pending.

## Engineering method

Follow [Python workflow](../docs/operations/NEXI_PYTHON_EXECUTION_WORKFLOW.md), [engineering reference](../docs/operations/NEXI_PYTHON_ENGINEERING_REFERENCE.md), [capability routing](../docs/operations/NEXI_CAPABILITY_ROUTING.md) and specialist runbooks. One principal AI; Skill 1 identifies obligations and causal owners, Skill 3 correlates native intelligence through Base/Focus/Native/Observation/Historical views, Skill 2 advances qualified result-dependent operations. Use DEV Graphify, Knowledge MCPC, Fallow framework/CSS/semantic analysis, TypeScript/Tailwind, Impeccable and CodeScene as appropriate. Graphify coverage is not computed CSS proof. Reuse qualified methods and source evidence, meaningful parallel disjoint responsibilities and serialized shared effects. No duplicate controller, arbitrary concurrency limits, micro-script substitution or repeated discovery. Resume EEC `sxc_Q9J5BBWG` and linked method contexts `sxc_91NEFD26` rev25, `sxc_23JY8HSV` rev4, `sxc_558K0TQ2` rev6 as relevant; revalidate changed authority, tool schemas, revision and graph identity. Reuse the five reconstructed runbooks and source-qualified frontend manifest. Use Graphify multi-view/impact and single DEV Watch (refresh for material source changes only, preserve LIVE), Fallow framework/style/dependency and qualified Code Mode, CodeScene historical/change intelligence, package-local Next route/typegen when needed, Tailwind v3 actual utility generation, TypeScript native semantics, LWC v5 and Impeccable Operate/Adapt/Layout/Typeset/Harden plus native detector. Apply Financial UI Patterns, Ssych, React/Next, Web3 and mobile design specialist methods. Distinguish source intelligence from formal qualification; no dependency upgrade or new infrastructure.

## Phase order

1. **Integrated source correction (committed):** Backend, Admin, Public, generated API contracts, directly affected regression declarations, product/operator/task/evidence docs and affected Atlas evidence are committed at source candidate `9fe34bb0d03401b3d23dfe24c07358b6cefb4775`. The revision 19 replay, state, boolean and response-contract corrections are integrated. No application tests, full builds, runtime sync, deployment, migration or acceptance were performed.
2. **Consolidated qualification (separate authorization):** run relevant regressions, contract/type and quality checks against the exact committed source revision. Historical passes remain revision-bound.
3. **Candidate and runtime (separate authorization):** build and synchronize the integrated candidate, then verify runtime identity and health. No migration or real financial action without its separate authority.
4. **Fresh product acceptance (separate authorization):** begin candidate-matched acceptance from the start with exact artifacts, roles, device and evidence. Renderer, physical wallet proof, deployed runtime and owner acceptance remain distinct.

The R2 source phase is closed at `1f59f2c4c2bc31d543a45f568f6caaf0168843e4`; its scoped checks remain historical evidence for that revision, not proof for this candidate.

Prior G0–G15 lanes, Stitch inventory and dated source histories remain in Git at 4f5638d:tasks/plan.md and tasks/evidence; not an active implementation assignment.
