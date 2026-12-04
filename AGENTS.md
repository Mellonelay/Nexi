# NEXI engineering rules — current

Last reconciled: 2026-12-01 (execution intelligence v2.3.0; source-sync, database-ownership and release evidence clarified). This file contains **standing engineering rules only**; it is not a rolling Git, service or test-status report.

## Authority and scope
1. Latest explicit NEXI owner instructions and current execution authorization.
2. Applicable current repository and surface-specific AGENTS.md rules.
3. Actual source, Git, environment and executed evidence.
4. Dated receipts and research as historical evidence; official framework documentation for external semantics.

Historical phase notes: Dated campaign and maintenance-stop records describe only their recorded phase. They do not remain active authorization or prohibit a later owner-authorized build. Complete the source scope before coordinated application build/release when that is the task sequence. Focused source checks are allowed when they answer a concrete question. Use current owner authorization and live service/Git evidence for builds, service changes, migrations, data writes, deployments, tests, and browser actions.

## Product identity
NEXI is a single-environment research and educational reconstruction of DEXI. Client, customer, user, deposit, withdrawal and trading are product-model terms; production-style describes engineering and presentation quality, not a commercial customer platform. The same Backend, Public, Admin, SQLite and Ledger architecture supports the research workflows. Do not introduce a second deployment environment, database, Ledger engine, Admin application or settlement engine. Preserve the simplified Admin route set and integrated Options controls specified in Admin/AGENTS.md and the operator guide.

## Three surfaces and owners
- Canonical checkout: /home/mellonelay1999/workspaces/Nexi, one coordinated Git/source writer. Preserve unrelated tracked and untracked changes.
- Backend: backend/, NestJS 12, Prisma 7 + native SQLite. Accounting truth is SQLite LedgerAccount/LedgerPosting with idempotent financial commands and durable audit/Activity/EventOutbox/Inbox. Redis/Aiven Valkey, BullMQ and Socket.IO are transport/projections, not financial authority.
- Public: frontend/, Next.js 16 / React, mobile-first web application in actual Web3 wallet DApp browsers. Its visual source is frontend/DESIGN.md; wallet authentication is Ethereum mainnet SIWE chain ID 1.
- Admin: Admin/, React/TanStack Router/Start and Vite/Nitro. Backend guards/DTOs/services own policy, mutations, settlement and persisted configuration. Admin route/UI presence alone does not establish live support.
- Build/runtime Node versions are surface-specific; check the current release receipt and service unit instead of assuming one version. The 1 Dec staging receipt records API runtime 24.22.0 and Admin/Public runtime 24.21.0. Distinct dependency stores are /srv/nexi/backend/shared/node_modules, /srv/nexi/public/shared/node_modules, /srv/nexi/admin/shared/node_modules; checkout development node_modules links now use independent lock-aligned caches, not deployment stores. Development runtime: existing Node 24.22.0. Never merge development and release stores. During owner-authorized maintenance with all three application services stopped and restart prevention verified, direct lock-aligned maintenance of these distinct canonical stores is permitted; otherwise preserve them.
- Canonical outputs are /srv/nexi/backend/dist, /srv/nexi/public/current and /srv/nexi/admin/current. Do not create shadow release/build roots.

## Canonical source sync and release workflow

The engineering checkout is /home/mellonelay1999/workspaces/Nexi. /srv/nexi is the canonical VM build/runtime workspace. Before a release build, synchronize each surface's tracked source and required build inputs from the checkout into its existing canonical root:

| Surface | Checkout source | Canonical build/runtime root | Build output |
|---|---|---|---|
| Backend | backend/ | /srv/nexi/backend/ | /srv/nexi/backend/dist/ |
| Admin | Admin/ | /srv/nexi/admin/current/ | Existing Admin Nitro output under that root |
| Public | frontend/ | /srv/nexi/public/current/ | Existing Next.js output under that root |

The roots are mixed source/runtime locations. Inspect the service unit, symlinks, current output and build configuration before copying. Use the existing per-surface manifest or a tracked-file manifest and compare source/destination hashes before building. Never use a broad recursive copy or rsync --delete over these roots. Keep .env*, shared dependency stores and symlinks, persistent state, logs, rollback artifacts, and currently served output out of the source copy. Remove a path only after confirming it is a deleted tracked source input and not runtime data. Admin Nitro output is isolated at `/srv/nexi/admin/current/.nitro/public`; do not point `nitro.output.publicDir` at tracked `/srv/nexi/admin/current/public`, which is the source-asset input. Verify favicon and robots responses after the build. The 1 Dec 2026 manifest receipt records complete source synchronization for all three surfaces.

For an authorized coordinated release, finish and identify the source revision first; pause the affected applications and verify their state before replacing files they read. Synchronize and build serially Backend → Admin → Public with each surface's pinned package manager/runtime and project script. Verify artifact identity, then start/read back applications Backend → Admin → Public. Do not restart unaffected services. Keep build, deployment, runtime and browser evidence separate. Do not remove the engineering checkout until the intended source revision is committed/published and /srv/nexi source plus activated artifact identities are reconciled.

SQLite is not copied among the three surfaces. Backend alone opens the configured canonical database, currently /var/lib/nexi/sqlite/nexi-staging.sqlite; Admin and Public use NestJS APIs and realtime feeds. Prisma schema/client generation is a build input. Database copy/restore and schema migration are separate data operations and are never part of source synchronization.


For substantive independent source engineering, use the existing [Python execution workflow](docs/operations/NEXI_PYTHON_EXECUTION_WORKFLOW.md) and the on-demand assignment_tools.py when task fit warrants it. Recover exact source-bound methodology; coordinate real implementation packages with one Git/shared-contract writer. Code/tool execution is not product proof.

## Method
Use SentinelX and RDC for authorized VM work. At substantive task entry, recover the existing objective, pending handles and valid evidence; use the current capability-routing guide and NEXI Work Engineering v2.3.0+ task-fit methods. Read complete selected skill instructions and required references as mandated by the host, digest once with exact source identity/revision/hash, and reuse unchanged active methods or matching cache records. Do not repeat skill reads, tool discovery or completed investigation without invalidation. Execute independent bounded script packages concurrently when useful. Read current Git state and only the relevant source and prior immutable receipt. Trace producer -> NestJS policy -> SQLite transaction/ledger/outbox -> Public/Admin readback for consequential changes. Use Graphify for revision-matched topology, Fallow/CodeScene for bounded static quality, and version-matched framework sources when needed. A scanner result is not proof of runtime behavior. One coordinated integration/Git writer; independent authorized read and proven-disjoint source writes may run concurrently via both transports. Serialize shared contracts, financial/data writes, lockfiles, shared graph output, builds and releases.

Do not weaken an accepted security, ownership, idempotency, settlement or audit invariant to satisfy outdated tests. Preserve open orders, financial balances, wallet sessions and other owner state. Do not fabricate verification, external transfer success or reference market prices. Explicitly modeled research outcomes use the approved simulation provenance and canonical accounting path.

Proof classes are separate: SOURCE_IMPLEMENTED, FOCUSED_TESTED, BROAD_TESTED, INTEGRATED, BUILT, DEPLOYED, RUNTIME_VERIFIED, BROWSER_VERIFIED, OWNER_ACCEPTED. Report the actual revision, test scope and deployment identity before upgrading status. Reuse previous PASS only if its causal source and environment remain equivalent.

## Documentation discipline
- docs/README.md: single documentation/authority index, including current source frontier and proof-reuse index. Preserve original dated evidence; never convert historical passes into current-release status.
- docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md: maintained cross-surface architecture.
- docs/security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md: financial invariants.
- frontend/DESIGN.md: Public visual contract.
- docs/admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md and docs/admin/NEXI_ADMIN_CONTROL_ARCHITECTURE.png: Admin operator and approved control map.
- [Product acceptance](docs/quality/NEXI_PRODUCT_ACCEPTANCE.md): sole maintained requirements and results record. Preserve original IDs and dated evidence; track later owner-approved checkpoints here, using the journeys, mobile findings, overlays and release gates. Do not restore the retired CSV or treat the original criterion count as a scope cap.
- NEXI_CURRENT_STATE.md: **one** bounded current execution/proof checkpoint; tasks/todo.md: **one** current work queue. Detailed dated execution receipts stay in tasks/evidence, not in active instructions.

**Never append another dated 'CURRENT OWNER OVERRIDE' section or create a competing architecture/status/handover document.** Update the existing owner in place; preserve previous versions through Git history. Documentation consolidation does not change runtime, permissions or financial authorization.

## Mandatory MCPC knowledge + source-graph work-slice gate

For each meaningful NEXI engineering slice, retrieve task-specific reference knowledge through the existing VM session `@nexi-knowledge` and inspect actual source owners/consumers through `@nexi-graphify-dev` for development, or `@nexi-graphify-live` for the preserved deployment-reference snapshot. Apply the retrieved contracts to the decision; never treat retrieval as proof of implementation. Cache the generation, relevant tool schemas and evidence until relevant scope or authoritative state changes. Use the VM execution intelligence helper as the preferred repeatable fast path: it batches Knowledge and revision-fit Graphify, verifies dataset/passage identity, reports source freshness and retains reusable receipts. It does not authorize or perform source writes.

Knowledge is a general engineering reference library: API/security/MCP, framework integration, financial and exchange invariants, Ethereum/SIWE, mobile Web3 UX, observability, Graphify and verification playbooks. The verified 2026-11-29 v3 release contains 639 documents across 16 domains, 11,397 graph nodes, 24,906 relationships, 8,926 retrieval passages (8,850 active), 1,567 dense rows and all 17 MCP tools. These are dated release facts, not hardcoded live expectations. Discover current coverage and generation with knowledge_overview and list_knowledge. The overview corpus.indexed_passages counts a separate legacy index; use the retrieval_index and generation manifest for passage totals.

Run on the VM via authorized SentinelX or RDC, as the existing owner service account (use runuser -u mellonelay1999 -- when operating as root; RDC normally runs as the engineering user). Run on the VM, not the Work host. Use the existing distinct dev/live/knowledge sessions; do not create duplicates.

Preferred VM fast path (engineering user, replace placeholders):

    python3 /home/mellonelay1999/.local/share/sentinelx-vm-kernel/execution-v2/vm_exec.py prepare --task ACTUAL_PACKAGE --question "EXACT_REFERENCE_QUESTION" --symbol "ACTUAL_SOURCE_SYMBOL" --file REPO_RELATIVE_FILE

Use the execution intelligence and reuse section of the capability-routing guide for method storage, recovery and scoped inspection. Reuse sufficient current receipts; do not repeat preflight for ceremony. Check truncation and actual owner/consumer source. The following native commands are for missing or invalidated contracts, deeper investigation and helper fallback, not a mandatory sequence on every task:

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-knowledge tools-call knowledge_overview '{}' --json
"$MCPC" @nexi-knowledge tools-call list_knowledge '{"limit":100}' --json
"$MCPC" @nexi-knowledge tools-get search_knowledge
"$MCPC" @nexi-knowledge tools-call search_knowledge '{"question":"TASK-SPECIFIC QUESTION","limit":6}' --json
"$MCPC" @nexi-knowledge tools-call get_evidence '{"node_id":"RETURNED_PASSAGE_ID","max_chars":4000}' --json
"$MCPC" @nexi-knowledge tools-call explore_relationships '{"node_id":"RETURNED_NODE_ID","limit":10}' --json
"$MCPC" @nexi-graphify-dev tools-get query_graph
"$MCPC" @nexi-graphify-dev tools-call query_graph '{"question":"ACTUAL SYMBOL OR ROUTE","mode":"bfs","depth":1,"token_budget":1200}' --json
```

Replace placeholders. Check outer exit status and inner MCP isError, truncation, generation, source revision, manifest_sha_matches and passage_matches_source where provided. Use exact evidence and supporting_passages; check source_catalog authority, version_scope and source_refs. Scope searches with domain when useful: 20_FRAMEWORKS (integration), 21_NESTJS_OFFICIAL_20261129, 22_NEXTJS_VERSIONED, 23_TANSTACK_QUERY_VERSIONED (Public/Admin release versions differ), 24_TANSTACK_START_ROUTER_VERSIONED, 25_BULLMQ_VERSIONED, 10_PUBLIC_UI, 40_PRODUCT_CORRECTNESS, 60_GENERAL_ENGINEERING_KNOWLEDGE, 70_EXCHANGE_PRODUCT_REFERENCE and 80_IMPLEMENTATION_PLAYBOOKS. Versioned documentation is primarily lexical; curated references combine active FTS5 and offline dense ranking. Historical revisions are excluded from active search but exact evidence remains accessible. Use include_history only for explicit historical relationship investigation. Graph links are not runtime dependencies unless independently established.

Confirm actual installed versions and current source; use Context7/official versioned documentation for gaps or conflicts. Search results do not authorize writes, prove financial completion or replace live acceptance. If MCP fails or returns no useful evidence, record the exact failure and use bounded authoritative source fallback. Verify development graph freshness against Git/source. Preserve the unified deployment-reference artifact; never overwrite it with standard extraction. Follow the dual-graph operating contract in docs/operations/NEXI_GRAPHIFY_CLOUD_CLI_MCPC_RUNBOOK_20261116.md. Refresh dev only at pinned checkpoints.

Full guide: /srv/nexi/engineering-knowledge/20261110/KNOWLEDGE_MCPC_OPERATING_GUIDE.md. Active authority: /srv/nexi/engineering-knowledge/20261110/active-generation.json and the generation it names. Root v4.0, manifest and graph are legacy rollback artifacts. Do not modify sealed generations, rebuild legacy indexes, remove historical passage DBs, restart sessions or publish a new generation without task-specific authorization. Quality limits: v3 development recall 45/54, scenario anchor coverage 17/20, no independent human relevance labels; use evidence judgment rather than ranking alone.

The on-demand native tool catalog is ~/.local/share/sentinelx-vm-kernel/execution-v2/tool_catalog.py. The single assignment_tools.py entry point offers tools, route, compose and run for installed task-fit local and MCPC engineering tools. Includes Codemod 1.18.7 (Butterflow workflow engine), ast-grep, Fallow, CodeScene, Semgrep, NestJS and React doctors, TypeScript, Redocly, oasdiff, Trivy, agnix and package-native tools. Reference docs/operations/NEXI_PYTHON_EXECUTION_WORKFLOW.md; no tool installation automatically authorizes source edits, release, financial or browser operations.
