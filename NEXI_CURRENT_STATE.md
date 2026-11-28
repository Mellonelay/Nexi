# NEXI — current source, verification and release checkpoint

**Reconciled:** 2026-11-28 (Myanmar). This is the maintained checkpoint; dated receipts remain historical and revision-bound.

| Layer | Current evidence |
|---|---|
| Git | Canonical VM checkout: /home/mellonelay1999/workspaces/Nexi, main. Cleanup baseline f92ccd4173c71fcc65d07fc6131fdd18031e0f63. Current cleanup source identity is the Git working tree/commit; the prior 53c3b87 clean/pushed state is historical. No new push or deployment is implied. |
| Public source | The four commits `a973ce6`, `2a4dc96`, `cf78171`, and `53c3b87` are on GitHub `main`. The frontend changes cover shared mobile UI, Wallet balances/activity/operations, market discovery, Spot/Margin, Options/Binary, and customer-facing copy; `frontend/AGENTS.md` and `frontend/DESIGN.md` record the current owner-selected Stitch authority and product invariants. Acceptance evidence in `cf78171` remains historical evidence, not current runtime proof. |
| Documentation | Admin operator guide, maintained control map, system architecture, product model, root/surface AGENTS and affected authority/source locators are reconciled to the owner-approved 21-route Admin and single-environment research model. Historical evidence is retained. |
| Verification | Admin route tree regenerated with the installed TanStack generator; 21 business routes match navigation; both existing Binary control route bodies unchanged. No application test, production build, deployment or browser acceptance in this cleanup. |
| Graph | Last reconciled graph/receipt was aligned to f92ccd4 before this cleanup. Changed Admin source and documentation make affected graph/knowledge references stale until refreshed at the coordinated source boundary. Use current source; do not regenerate during every edit. |
| Runtime and acceptance | Runtime services and the current deployed revision were not inspected in this Git/documentation cleanup. Existing deployment and acceptance receipts retain their recorded dates and are not presented as current. Public Cloud Browser/MobileViewer verification remains required after a separately authorized deployment. |
| GitHub security alerts | Historical GitHub push reported 20 open Dependabot alerts: 1 high, 18 moderate and 1 low. The high alert is in frontend `zod`; other alerts include `next`, `hono`, `minimatch`, `glob` and `uuid`. No dependency changes were included in these frontend commits; alert remediation remains separate work. |

**Next:** Owner reviews Admin cleanup and reconciled authority. Then Work completes the approved coordinated Backend–Admin–Public functional corrections, including Options settings, review-version binding, lifecycle readback and the single-environment research control contract. Preserve 21 routes, eight workspaces and both integrated controls. Consolidate source closure before application tests and one authorized release. Do not restart the historical inspection.

**Authority locations:** root/surface `AGENTS.md`, `docs/README.md`, `docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md`, `docs/architecture/NEXI_PRODUCT_OPERATING_MODEL.md`, `docs/contracts/NEXI_API_OPERATION_MAP.md`, `docs/security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md`, `frontend/DESIGN.md`, and `tasks/todo.md`.
