# NEXI engineering rules — current

## Source and document precedence

**Current entry:** [Current state](NEXI_CURRENT_STATE.md) and [task queue](tasks/todo.md) govern the current assignment. Existing behavior and older instructions describe their recorded revision; they do not overrule newer owner decisions. This handoff authorizes neither a release nor financial actions.

For the active slice, use the latest explicit owner decision and the matching reviewed source plus generated contract. Correct conflicting guidance in its owning document; do not restore superseded behavior to satisfy an archived diagram, checklist or report. Use [NEXI_CURRENT_STATE.md](NEXI_CURRENT_STATE.md) to distinguish the application candidate, deployed artifacts and historical evidence; [Product Acceptance](docs/quality/NEXI_PRODUCT_ACCEPTANCE.md) owns acceptance results, not implementation authority.

## Integrated Advanced Python Engineering — 2026-12-09

Use current NEXI Work Engineering together with Advanced Python Engineering v1.2.0 (or verified successor). Its three skills are engineering-workstream-decomposition, adaptive-python-execution and programmatic-engineering-intelligence. NEXI retains authority and domain acceptance; one principal AI owns the complete assignment. Apply the relevant skill and references, map requirements, causal owners, dependencies, conflicts and proof, then author cohesive task-specific Python. Dispatch independent RDC retained processes and SentinelX finite jobs concurrently when useful; advance ready work from actual results, serialize shared writers and preserve existing financial and release boundaries. Reuse valid evidence rather than rediscovering.

Read the [integrated Advanced Python Engineering and Unified Observer contract](docs/operations/NEXI_CAPABILITY_ROUTING.md) for the exact interpreter, adapter, inference limits, telemetry and evidence rules. No private source, paid fallback or raw prompts/credentials in events; auxiliary advice cannot authorize tools.

Use the maintained Unified Observer route in the same guide; process activity is not independent acceptance.

## HARD RULE — Full-assignment Python execution; no micro-script substitution

**MANDATORY for every AI agent and substantive engineering assignment.** Recover and own the **whole authorized objective**, all affected source owners and consumers, dependencies, cross-surface integration, requirements and the real definition of done **before selecting execution methods**. Default to a **substantial, integrated AI-authored Python engineering program** covering all feasible phases. Intelligently combine necessary advanced native CLI commands, SDKs, compiler/framework APIs, Graphify, Fallow Code Mode, CodeScene, Codemod/Butterflow, and authenticated MCP sessions. Coordinate bounded parallel independent responsibilities, result-driven follow-ups, resource and effect limits and one integration writer. Choose and combine task-relevant capabilities to maximize useful engineering intelligence and evidence coverage. Minimize redundant work, not meaningful analysis; example limits and default scopes are not analytical ceilings.

**NEVER substitute** tiny one-off Python scripts, single-command wrappers, toy fixtures, isolated CLI probes, helper-only tests, invented small execution frameworks or tool inventories for **executing and completing the whole engineering assignment**. **NEVER claim completion** from a helper pass, a few CLI calls, a plugin installation, a benchmark or an isolated fixture. Do not repeatedly fragment the assignment into low-value tiny scripts. Do not create a new resident controller or scheduler instead of using the installed native toolchain. **Script scope and complexity must match the entire assignment; no arbitrary line-count requirement.** A narrowly focused diagnostic or test may exist **only as a supporting operation within an integrated full-scope workflow**, not as its replacement or final deliverable.

Follow all authorized work through source implementation, affected-consumer integration, applicable verification and separately authorized build/deploy/runtime/browser acceptance. Preserve source-first order where applicable, existing work, financial invariants, permissions, bounded resources, and serialized shared writes. If a phase is not authorized, complete the independently authorized scope and identify the exact remaining gate; never claim complete delivery. Optimize **correctly completed engineering requirements per total elapsed effort**, not script count, CLI count or helper-test count.

Last reconciled: 2026-12-09 (Advanced Python Engineering and Unified Observer integration; existing source-sync, database-ownership and release rules preserved). This file contains **standing engineering rules only**; it is not a rolling Git, service or test-status report.

## Authority and scope
1. Latest explicit NEXI owner instructions and current execution authorization.
2. Applicable current repository and surface-specific AGENTS.md rules.
3. Actual source, Git, environment and executed evidence.
4. Dated receipts and research as historical evidence; official framework documentation for external semantics.

Historical phase notes: Dated campaign and maintenance-stop records describe only their recorded phase. They do not remain active authorization or prohibit a later owner-authorized build. Complete the source scope before coordinated application build/release when that is the task sequence. Focused source checks are allowed when they answer a concrete question. Use current owner authorization and live service/Git evidence for builds, service changes, migrations, data writes, deployments, tests, and browser actions.

## Product identity
NEXI is a single-environment research and educational reconstruction of DEXI. Client, customer, user, deposit, withdrawal and trading are product-model terms; production-style describes engineering and presentation quality, not a commercial customer platform. The same Backend, Public, Admin, SQLite and Ledger architecture supports the research workflows. Do not introduce a second deployment environment, database, Ledger engine, Admin application or settlement engine. Preserve the simplified Admin route set and integrated Options controls specified in Admin/AGENTS.md and the operator guide.

**Options legacy-field retirement (RQ-01, 2026-12-11):** Source retirement is implemented and qualified. Migration 0023 removes all four retired funding-origin columns; it refuses nondefault legacy markers and preserves historical journals. Do not recreate the fields, a second balance, or their superseded eligibility rule from old migrations, archived evidence or conversations. One unified test-funds Options/BINARY account, authoritative distinction between genuine market and simulated settlement in Backend, Admin and audit evidence, accepted terms, authorization, original intent, audit and exactly-once accounting remain authoritative. The VM SQLite migration journal was read on 21 December and contains 0023 and 0024. Do not reapply them; source qualification and any future migration authority are separate. Read D05 and the current release gate.

## Three surfaces and owners
- Canonical source: private GitHub repository Mellonelay/Nexi; one coordinated Git/source writer. The former persistent DEV checkout was retired on 29 December. Use a separately authorized temporary checkout for new engineering; preserve unrelated changes. Do not automatically recreate a persistent VM workspace.
- Backend: backend/, NestJS 12, Prisma 7 + native SQLite. Accounting truth is SQLite LedgerAccount/LedgerPosting with idempotent financial commands and durable audit/Activity/EventOutbox/Inbox. Redis/Aiven Valkey, BullMQ and Socket.IO are transport/projections, not financial authority.
- Public: frontend/, Next.js 16 / React, mobile-first web application in actual Web3 wallet DApp browsers. Its visual source is frontend/DESIGN.md; wallet authentication is Ethereum mainnet SIWE chain ID 1.
- Admin: Admin/, React/TanStack Router/Start and Vite/Nitro. Backend guards/DTOs/services own policy, mutations, settlement and persisted configuration. Admin route/UI presence alone does not establish live support.
- Build/runtime Node versions are surface-specific; check the current release receipt and service unit instead of assuming one version. The 1 Dec staging receipt records API runtime 24.22.0 and Admin/Public runtime 24.21.0. Distinct dependency stores are /srv/nexi/backend/shared/node_modules, /srv/nexi/public/shared/node_modules, /srv/nexi/admin/shared/node_modules; future checkout development node_modules must use independent lock-aligned stores rather than deployment stores. The former DEV dependency stores were retired. Verify the task-specific development runtime. Never merge development and release stores. During owner-authorized maintenance with all three application services stopped and restart prevention verified, direct lock-aligned maintenance of these distinct canonical stores is permitted; otherwise preserve them.
- Canonical outputs are /srv/nexi/backend/dist, /srv/nexi/public/current and /srv/nexi/admin/current. Do not create shadow release/build roots.

## Canonical source sync and release workflow

GitHub main is the persistent source authority; materialize a separately authorized, pinned temporary checkout for future source work. /srv/nexi is the canonical VM build/runtime workspace. Before a separately authorized release build, synchronize each surface's tracked source and required build inputs from that verified checkout into its existing canonical root:

| Surface | Checkout source | Canonical build/runtime root | Build output |
|---|---|---|---|
| Backend | backend/ | /srv/nexi/backend/ | /srv/nexi/backend/dist/ |
| Admin | Admin/ | /srv/nexi/admin/current/ | Existing Admin Nitro output under that root |
| Public | frontend/ | /srv/nexi/public/current/ | Existing Next.js output under that root |

**Generated API input gate:** Before any build, compare both tracked files under `shared/contracts/generated/` with the three existing actual destinations: `/srv/nexi/shared/contracts/generated/` (Backend tooling/common root), `/srv/nexi/admin/shared/contracts/generated/` (Admin consumer imports), and `/srv/nexi/public/shared/contracts/generated/` (Public consumer imports). These are separate resolved consumer paths, not interchangeable with their shared node_modules directories. Synchronize and hash all three; do not infer parity from the root copy. Verify the affected consumer types against their canonical runtime source and lock before build. If Prisma regeneration only changes whitespace in tracked declarations, verify semantic equivalence and restore tracked bytes for manifest parity; never edit schema or migrate to satisfy a release check.

The roots are mixed source/runtime locations. Inspect the service unit, symlinks, current output and build configuration before copying. Use the existing per-surface manifest or a tracked-file manifest and compare source/destination hashes before building. Never use a broad recursive copy or rsync --delete over these roots. Keep .env*, shared dependency stores and symlinks, persistent state, logs, rollback artifacts, and currently served output out of the source copy. Remove a path only after confirming it is a deleted tracked source input and not runtime data. Admin Nitro output is isolated at `/srv/nexi/admin/current/.nitro/public`; do not point `nitro.output.publicDir` at tracked `/srv/nexi/admin/current/public`, which is the source-asset input. Verify favicon and robots responses after the build. The 1 Dec 2026 manifest receipt records complete source synchronization for all three surfaces.

For an authorized coordinated release, finish and identify the source revision first; pause the affected applications and verify their state before replacing files they read. Synchronize and build serially Backend → Admin → Public with each surface's pinned package manager/runtime and project script. Verify artifact identity, then start/read back applications Backend → Admin → Public. Do not restart unaffected services. Keep build, deployment, runtime and browser evidence separate. Do not remove the engineering checkout until the intended source revision is committed/published and /srv/nexi source plus activated artifact identities are reconciled.

SQLite is not copied among the three surfaces. Backend alone opens the configured canonical database, currently /var/lib/nexi/sqlite/nexi-staging.sqlite; Admin and Public use NestJS APIs and realtime feeds. Prisma schema/client generation is a build input. Database copy/restore and schema migration are separate data operations and are never part of source synchronization.


For substantive source engineering, use the project-independent native Python execution method in docs/operations/NEXI_PYTHON_EXECUTION_WORKFLOW.md, including the Karpathy-guided complete-scope and Python MCPC execution contracts. AI authors substantial task-specific Python using the dedicated Python interpreter, selected native CLIs/SDKs and existing authenticated MCPC sessions. Preserve current source-first rules and authorization.

## Method
Use SentinelX and RDC for authorized VM work. At substantive task entry, recover the existing objective, pending handles and valid evidence; use the current capability-routing guide, NEXI Work Engineering and Advanced Python Engineering task-fit methods. Read complete selected skill instructions and required references as mandated by the host, digest once with exact source identity/revision/hash, and reuse unchanged active methods or matching cache records. Do not repeat skill reads, tool discovery or completed investigation without invalidation. Execute independent bounded script packages concurrently when useful. Read current Git state and only the relevant source and prior immutable receipt. Trace producer -> NestJS policy -> SQLite transaction/ledger/outbox -> Public/Admin readback for consequential changes. Use the maintained Graphify, Fallow and CodeScene capability runbooks linked in docs/operations/NEXI_CAPABILITY_ROUTING.md to select and combine native CLI, MCP, advanced analyses and optional capabilities. Graphify supplies topology, traversal, architecture and impact intelligence; Fallow supplies structural, semantic, framework, architecture, runtime and test-quality evidence; CodeScene supplies code health, behavioral history, coupling and architectural evidence. Choose breadth, depth, filters and interfaces for the actual objective, including full-repository analysis when warranted. Reuse sufficient evidence and expand incomplete, truncated or ambiguous results; verify consequential conclusions in source and phase-appropriate evidence. Use version-matched framework sources when needed. A scanner result is not proof of runtime behavior. One coordinated integration/Git writer; independent authorized read and proven-disjoint source writes may run concurrently via both transports. Serialize shared contracts, financial/data writes, lockfiles, shared graph output, builds and releases.

**Standing advanced execution protocol (owner, 2026-12-16):** Automatically select and meaningfully apply relevant installed skills, plugins, native CLI/SDK/MCP capabilities and cached engineering methods for every substantive NEXI task; do not wait for tool mentions. Resume the first unfinished verified responsibility, revalidate only invalidated or volatile evidence, reuse the existing Python kernel and retained sessions, and correlate Graphify owner/path/impact evidence with Fallow Code Mode (measured versus estimated coverage), CodeSense semantic analysis where verified available, separate CodeScene quality/history evidence and applicable native framework diagnostics. Use Selective Intelligence for continuity and drift prevention. Run independent dependency-aware workstreams through RDC and SentinelX, serialize conflicting writes, preserve financial/authentication invariants, and maintain responsibility-to-capability-to-execution-to-evidence mapping. Treat discovery, reading, invocation, meaningful application and outcome as distinct. Continue through all authorized responsibilities, diagnose recoverable failures and advance independent work; a milestone, validation result or saved checkpoint is not an end condition. Do not invent unavailable capabilities, suppress findings, refactor solely for metrics, or expand into an unauthorized phase.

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

For every meaningful slice, read and apply the [full MCPC knowledge/source-graph gate](docs/operations/NEXI_CAPABILITY_ROUTING.md#mandatory-mcpc-knowledge--source-graph-work-slice-gate). Retrieve task-fit evidence via @nexi-knowledge; inspect owners/consumers through revision-qualified Graphify Cloud plus published source; native DEV is on-demand only for separately authorized temporary source work, and @nexi-graphify-live is deployed-reference only. Use authorized SentinelX/RDC as engineering user; validate schemas, generation, output and direct source. Reuse valid evidence, record exact failures and fall back to authoritative source. Preserve sealed Knowledge, LIVE, one DEV writer and phase authority.

## Future-agent Python improvement and full RDC capability

The existing advanced Python example is not canonical forever: future AI agents may freely improve or replace it if direct engineering evidence supports better methods. No previous assistant's assumptions or preset parallelism caps govern a new task. AI must understand and finish the full authorized assignment, using multiple independent RDC terminal/Python REPL sessions, Terminal/Search/File Manager facilities and concurrent SentinelX background jobs when appropriate. Dynamically select methods and resource budgets; serialize conflicting source, financial, schema and Git writes and honor exact owner authorization. Use the maintained docs/operations/NEXI_PYTHON_EXECUTION_WORKFLOW.md for adaptive execution and docs/operations/NEXI_PYTHON_ENGINEERING_REFERENCE.md for native analytical mechanisms, Multi-View, cross-tool correlation and worked patterns. Treat their examples as adaptable methods, not architecture locks.

RDC canonical onboarding: /home/mellonelay1999/RDC_ONBOARDING.md. Read on RDC session entry or changed contract; covers multiple persistent Python REPL/terminal sessions, Search/File/Terminal Managers, and parallel SentinelX script jobs. It is not a fixed concurrency ceiling or another controller.

## Graphify project routing

Use the [existing NEXI Graphify runbook](docs/operations/NEXI_GRAPHIFY_CLOUD_CLI_MCPC_RUNBOOK_20261116.md) as technical and historical guidance. After 29 December retirement, Cloud is the persistent published-source graph; verify indexed SHA against actual source. The former native DEV watcher and session are retired and the graph privately archived. Native DEV may be materialized in a temporary authorized checkout when genuinely needed; do not recreate it by default. `@nexi-graphify-live` remains an independent deployed-source reference, a separate dataset and writer. Use def/callers/callees, queries, hubs/communities, paths and explain as useful, but corroborate consequential relationships in current source. Stale or missing graph evidence cannot prohibit direct source inspection. Do not auto-build, publish, commit or overwrite a graph from documentation activity.

## Agent skills

### Issue tracker
GitHub Issues in Mellonelay/Nexi are the issue tracker. See `docs/agents/issue-tracker.md`.

### Triage labels
Use the five canonical Matt Pocock triage roles. See `docs/agents/triage-labels.md`.

### Domain docs
Use a single-context glossary/ADR layout, preserving existing NEXI governing documents. See `docs/agents/domain.md`.
