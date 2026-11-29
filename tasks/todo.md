# NEXI — active engineering queue

**Current authority:** 30 Nov 2026 local integration checkpoint; see [current state](../NEXI_CURRENT_STATE.md), [plan](plan.md) and [recovery/verification receipt](evidence/NEXI_FC_FI_RECOVERY_20261130.md). Use actual Git HEAD and revision-matched dev graph. Historical checkpoints and previous failed attempts remain evidence, not active task instructions.

## FC/FI coverage

| ID | Evidence-grade status | Remaining condition |
|---|---|---|
| FC01 | COMPLETE | Prior scope and candidate reconciled. |
| FC02 | IMPLEMENTED + FOCUSED_TESTED | SQLite partition, nonwithdrawability, mixed natural settlement, adjustment replay and rollback proved in selected fixtures; exhaustive escape-path and runtime readback proof remain. |
| FC03 | IMPLEMENTED + FOCUSED_TESTED | Reviewed-version fence, concurrent intent replay, config-scale atomic bridge and stale intent tests pass; full global-policy competition/materialization review remains. |
| FC04 | IMPLEMENTED + FOCUSED_TESTED | Admin lifecycle and permissions source regressions pass; integrated authenticated operator/browser journey remains. |
| FC05 | IMPLEMENTED + FOCUSED_TESTED | Private Query generation, intent recovery, wallet Activity and source regressions pass; actual mobile cross-route/session/financial lifecycle proof remains. |
| FC06 | PARTIAL | Existing withdrawal/RBAC/active-operation regressions pass; exhaustively reconcile remaining approved active-operation and permission coverage. |
| FC07 | IMPLEMENTED + TARGETED_CONTRACT_PROOF | Swagger snapshot equality, generated declarations byte equality, affected consumers and regressions proved; remaining operation-level coverage and Prisma reproducibility remain. |
| FC08 | CHECKPOINT_READY; FULL REVIEW OPEN | Confirm all FC acceptance conditions independently; local preservation checkpoint is not full source closure. |
| FI01 | PARTIAL | Canonical npm/pnpm ownership and generator lock pin; isolated lock-based dependency reproduction and Prisma generation remain. |
| FI02 | IMPLEMENTED + FOCUSED_TESTED (affected scope) | All production-source TypeScript checks pass; remaining active guard/DTO/serialization/error contracts require full review. |
| FI03 | IMPLEMENTED + FOCUSED_TESTED (affected scope) | Scheduler no-overlap, provider timeout/cancellation, Outbox retry and selected real SQLite tests pass; complete queue/worker/readiness/reconnect proof remains. |
| FI04 | IMPLEMENTED + FOCUSED_TESTED | All 48 Admin Query migrations preserved; 46 Admin tests pass; complete shared cache/RBAC lifecycle and Router integration proof remains. |
| FI05 | IMPLEMENTED + FOCUSED_TESTED | 98 Public tests pass; complete cross-route identity/freshness and real mobile Web3 behavior proof remains. |
| FI06 | IMPLEMENTED + TARGETED_CONTRACT_PROOF | Generated contract adoption in affected Binary clients, four read-only Postman requests matched, CI drift gate wired; broader operation/event coverage and CI execution remain. |
| FI07 | PARTIAL | Known cross-surface compiler/test failures repaired; complete independent whole-candidate source review remains. |
| FI08 | CHECKPOINT_AUTHORIZED | Pin current candidate and refresh development graph under exact revision. Read current external graph receipt; complete dependency reproduction and consolidated verification before release. |

## Other active work

- [x] FC01 scope reconciliation and preservation of approved Admin cleanup.
- [x] Historical Public mobile design/source reconciliation and 21-route Admin cleanup (recorded earlier commits; not current product acceptance).
- [ ] Dependency security and lock reproducibility: historical Dependabot 20 alerts require fresh evidence; scoped isolated installation, Prisma generation and dependency resolution before release. No changes to production-shared stores.
- [ ] Close remaining FC/FI coverage above using the existing plan; do not repeat successful migration or repair batches.
- [ ] Complete authorized consolidated verification against the exact candidate, including Backend-wide isolated suites, contract/lock verification and necessary builds.
- [ ] Separately authorized release using canonical VM workflow; record exact release identity.
- [ ] Actual authenticated Public mobile Web3 wallet DApp-browser and Admin desktop UI-first acceptance, 18 journeys, 7 overlays and original 113 cases; preserve historical results with revision-bound evidence.

Historical Backend-wide Jest receipt (136 suites/819 tests) is not current candidate proof. No new duplicate tracker.
