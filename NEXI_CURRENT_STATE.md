# NEXI — current source, verification and release checkpoint

**Reconciled:** 30 Nov 2026 (Myanmar). Local integration checkpoint of coordinated FC/FI recovery. This document describes the containing source commit; read actual Git HEAD, not a historical hardcoded revision.

| Layer | Current evidence |
|---|---|
| Git | Canonical VM checkout /home/mellonelay1999/workspaces/Nexi. Parent a31f29c55250c787c876137d4dcfb75de8a4b28c. Local checkpoint authorized; no push/deploy. |
| Source | All 48 Admin Query migrations preserved, private Public Query/session generation, Binary/Wallet contracts, bounded provider HTTP and scheduler/outbox recovery. Compiler defects, ledger Activity identity, audit replay and zero-synthetic-payout defect repaired. |
| Verification | Three application-source TypeScript checks exit 0; selected 251 tests pass (46 Admin, 98 Public, 106 Backend Jest, 1 Postman contract). Actual local SQLite fixtures, not deployed data. No broad Backend suite, clean-lock install, production build or browser verification in this checkpoint. |
| Contracts | 254 OpenAPI paths; isolated Swagger JSON equality, isolated Hey API 0.99.0 regenerated declarations byte equality. CI drift gate added; remote CI unrun. |
| Graph | Development authority /srv/nexi/graph-enrichment/dev/current-run-report.json and @nexi-graphify-dev. Refresh after this clean local commit; accept only matching HEAD and graph hash. Preserved unified @nexi-graphify-live f92ccd4 is a deployment reference, never overwritten by this source refresh. |
| Knowledge | Existing 20261129-intelligence-v3 reference generation remains authoritative as reference; no corpus rebuild. |
| Acceptance | FC/FI matrix in tasks/todo.md. Source checkpoint and focused proof do not establish complete independent source closure or product acceptance. Actual mobile Web3/Public and desktop Admin UI-first acceptance after separately authorized release. |
| Dependency security | Historical Dependabot inventory is not current proof; lock-based dependency alignment and security reconciliation remain. |

**Maintenance:** all three application services stopped and runtime-masked; ports 3000–3002 closed at shutdown. Recheck before dependency writes. Canonical store maintenance authorized; no restart or release.

**Maintenance:** all three application services stopped and runtime-masked; canonical dependency preparation authorized. Recheck before writes; no service restart in this phase.

**Next (owner realignment):** prepare compatible canonical maintenance dependencies and native CLI foundations first; finish one coordinated integrated source campaign, reconcile FC/FI against actual source, commit locally and refresh the development graph. Stop before application tests/builds; consolidated verification/release require separate authorization. Preserve previous recovery and newer execution-intelligence instructions.

**Authority:** root/surface AGENTS.md, docs/README.md, docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md, docs/architecture/NEXI_PRODUCT_OPERATING_MODEL.md, docs/contracts/NEXI_API_OPERATION_MAP.md, docs/security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md, frontend/DESIGN.md, tasks/plan.md, tasks/todo.md. Evidence: tasks/evidence/NEXI_FC_FI_RECOVERY_20261130.md.
