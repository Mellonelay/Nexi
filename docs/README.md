# NEXI documentation — one entry point

This page is the **only maintained documentation index**. It does not supersede the current owner's decisions or the actual source. The November 19 Architecture & Product Correctness Blueprint is a coverage/design reference, not product-policy authority; its stale questions or proposals cannot reopen approved owner decisions. Dated logs, plans, proposals and test receipts are evidence at their own revision, not simultaneous authority.

| Purpose | Maintained owner |
|---|---|
| Engineering constraints and approved boundaries | [Repository AGENTS](../AGENTS.md) and relevant Backend/Public/Admin AGENTS.md |
| Current source, Git, deployment and verification status | [NEXI_CURRENT_STATE.md](../NEXI_CURRENT_STATE.md) and [latest staging receipt](../tasks/evidence/NEXI_STAGING_RELEASE_20261204.md) |
| Active engineering plan and tasks | [tasks/plan.md](../tasks/plan.md), [tasks/todo.md](../tasks/todo.md), [P1–P7 source frontier](../tasks/evidence/nexi-p1-p7-source-frontier-20261202.json) |
| Revision-specific evidence reuse | [Existing proof index](../tasks/evidence/NEXI_PROOF_REUSE_RECEIPT_INDEX_20261116.json); immutable receipts under tasks/evidence; prior methodology in the [proof register](../tasks/evidence/archive/source-board-before-20261115/NEXI_PROOF_REUSE_REGISTER.md) |
| Application test catalog and coordinated relocation | [Central tests index](../tests/README.md) and [per-file inventory](../tests/inventory.json); physical centralization, framework-native exceptions and actual post-relocation hosted execution are recorded. |
| Three-surface source architecture and ownership | [System architecture](architecture/NEXI_SYSTEM_ARCHITECTURE.md) |
| Product and platform architecture views | [Product operating model](architecture/NEXI_PRODUCT_OPERATING_MODEL.md); detailed source-linked Public, Backend, Admin, SQLite, journey and integrated diagrams in the [Platform Architecture Atlas](architecture/platform-atlas/README.md). |
| Financial security and accounting invariants | [Financial integrity](security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md) |
| Product behavior and cross-domain journeys | [Product operating model](architecture/NEXI_PRODUCT_OPERATING_MODEL.md) |
| API contract and consumers | [OpenAPI](contracts/openapi.json) and [operation-to-source map](contracts/NEXI_API_OPERATION_MAP.md) |
| Current market architecture decision | [Market-data ADR](architecture/ADR-2026-11-18-NEXI-MARKET-DATA-RESOURCE-ARCHITECTURE.md) (implemented/conditional parts distinguished) |
| Public mobile-first design | [frontend/DESIGN.md](../frontend/DESIGN.md) |
| Admin operator behavior | [Admin operator guide](admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md) and [maintained control map](admin/NEXI_ADMIN_CONTROL_ARCHITECTURE.png) and [Graphviz source](admin/NEXI_ADMIN_CONTROL_ARCHITECTURE.dot) |
| Sole product acceptance authority and results | [Product acceptance](quality/NEXI_PRODUCT_ACCEPTANCE.md), with expanded checkpoints, original criteria, journeys, UX overlays and mobile proof. The historical CSV is no longer maintained. |
| Last historical component/global test evidence | [Component correctness report](quality/NEXI_PRODUCT_ACCEPTANCE.md#historical-component-and-release-evidence); live failure artifacts under the VM's validation cache |
| Production platform/release controls | [VPS/SQLite/BullMQ](operations/NEXI_VPS_SQLITE_BULLMQ_RUNBOOK.md), [SQLite maintenance](operations/NEXI_SQLITE_DATABASE_RUNBOOK.md), [Sentry](operations/NEXI_SENTRY_OBSERVABILITY.md) |
| Skill selection, dual execution, tool route and bounded source traversal | [Capability routing](operations/NEXI_CAPABILITY_ROUTING.md), [Advanced Python execution](operations/NEXI_PYTHON_EXECUTION_WORKFLOW.md), [Python engineering closure/reference](operations/NEXI_PYTHON_ENGINEERING_REFERENCE.md), [SentinelX local API and Unified Observer](operations/NEXI_SENTINELX_LOCAL_API.md), [Graphify runbook](operations/NEXI_GRAPHIFY_CLOUD_CLI_MCPC_RUNBOOK_20261116.md) |
| Structural/dependency analysis | [Fallow CLI and MCP runbook](operations/NEXI_FALLOW_COMPLETE_CLI_ANALYSIS_MCP_RUNBOOK_20261119.md) |
| Code health and maintainability | [CodeScene CLI and MCP runbook](operations/NEXI_CODESCENE_COMPLETE_CLI_MCP_RUNBOOK_20261119.md) |
| Tool reference qualification | The Graphify, Fallow and CodeScene runbooks are dated operating records; verify the live CLI, session and source revision before relying on their recorded state. |
| Mandatory Knowledge MCPC + live source graph | [Repository AGENTS](../AGENTS.md), surface AGENTS and [capability routing](operations/NEXI_CAPABILITY_ROUTING.md). VM guide: /srv/nexi/engineering-knowledge/20261110/KNOWLEDGE_MCPC_OPERATING_GUIDE.md; active-generation.json selects the live sealed corpus. 2026-11-29 v3: 639 documents, 16 domains, 17 tools. |

**History without duplicate working-tree authorities:** Older Admin draft maps, previous architecture reconciliations, workflow prompts, browser plans, and bulk CLI/documentation captures were removed from the active documentation tree after provenance/ownership review. Their exact bytes remain recoverable from the commit immediately preceding this documentation cleanup (for example, git show ed2496efaa63:<original-path>). Original dated receipts remain under tasks/evidence/; do not rewrite them as if they were current execution instructions.

**Hygiene rule:** update these existing owners in place. Never append dated CURRENT headers or make a new handover authority for every session. A new ADR is warranted only for a genuinely new owner-approved architectural decision; new evidence receipts should be scoped and immutable. Always distinguish implemented source, passing tests, deployed artifacts and real customer acceptance.

### Architecture and evidence ownership

The system architecture describes stable boundaries; the Platform Architecture Atlas provides source-linked domain diagrams. The API map owns revision-specific operation-to-handler reconciliation. The current-state checkpoint and unified acceptance record own volatile release and customer-proof results. Keep those authorities separate when updating documentation.

## Repository organization

Each application owns its framework configuration. The obsolete root Next.js, PostCSS, Tailwind and TypeScript configs and retired Worker0/source-closure launchers are removed from the active tree. October snapshot/R2 reconciliation scripts are archived through Git, not executed. Exact originals remain available at git show 1654e9a6ef8627618fddbf1690e5692ea75805ba:<original-path>. The importable tasks/reconcile_sql.py helper stays because tests/operations/test_reconcile_sql.py depends on it.

Keep package manifests and native config, centralized tests and separate dependency stores, generated contracts, Semgrep and CodeQL rules/fixtures, release configuration and current Graphify/Fallow/MCPC tooling. Historical receipts remain immutable; no private proof or live release directory is moved or deleted.

### Current documentation hierarchy — Revision 2 reconciliation

Latest explicit owner decisions govern product intent. AGENTS files govern execution; Product Operating Model owns product behavior, Financial Integrity Requirements own economic/security invariants, System Architecture and Platform Atlas describe actual boundaries/owners, and frontend/DESIGN.md owns Public geometry, tokens, interaction and candidate design targets. The Admin operator guide describes actual enforced operator behavior. API contracts remain source-derived and are not changed by a design proposal. Product Acceptance is the sole requirements/results register; tasks/plan.md and tasks/todo.md sequence the work without duplicating outcomes. Dated evidence is immutable. Candidate targets and unresolved deviations are not implemented or accepted until independently verified. The active phase is documentation-only; no repair, build, deployment or financial action follows automatically. Exact source references: [Revision 2 original](../tasks/evidence/NEXI_Consolidated_UI_UX_Repair_Specification_2026-12-11.rev2.zip) (SHA-256 d137baa7c63fba619166f41bffd11a4f17af27f9cc368e8349d60df5590a1361), [Deferred Fix Review original](../tasks/evidence/NEXI_Deferred_Fix_Review_2026-12-11.original.docx) and [supplied final Stitch HTML](../tasks/evidence/nexi_full_connected_interactive_prototype_Final.original.html). The Revision 2 ZIP contains the exact original Markdown; verify the extracted member SHA-256 above (not the outer ZIP hash). The originals are inert evidence under tasks/evidence, not parallel active authority; latest owner, DESIGN and Product Acceptance resolve target, historical and proof status.
