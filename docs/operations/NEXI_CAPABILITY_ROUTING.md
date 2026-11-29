# NEXI — capability and skill routing (current)

Use this guide for every substantive NEXI engineering task. Repository AGENTS.md defines architecture, owner authorization and proof requirements. Current owner decisions supersede historical instructions and plugin transport defaults. ChatGPT Work is the single controller; SentinelX and Remote Desktop Commander (RDC) execute on the same VM. No additional controller, daemon or duplicate checkout.

## 1. Select the method before execution

1. Recover the current objective, authorized scope, task checkpoint, Git HEAD/dirty state and live jobs. Read applicable AGENTS.md; select the specialist runbooks below. Reuse unchanged evidence and skill bodies.
2. Load NEXI Work Engineering's controller. On the Work host, run its bundled selector when a permitted local Python executor exists: `python3 ../../scripts/nexi_work.py route --task 'EXACT TASK' --max-skills 5` from the controller skill directory. Otherwise read its routes catalog and select manually. The selector proposes skills; read the selected bodies, resolve exact external skill requests through the native skill reader and apply the methods. Never execute VM commands on the Work host.
3. Select one engineering method per responsibility from Agent Skills or EngineeringSuite; combine distinct methods and NEXI domain specialists when the task crosses boundaries. Use the actual current skill catalog and tool schemas, not stale names or assumed access.
4. Before consequential edits, follow root AGENTS.md's Knowledge + source graph gate. Trace the real causal owner, contracts and consumers. Define disjoint script-sized work packages, execute independent packages concurrently, then integrate and verify. No fixed number of skills, ceremonial agents or repeated warmups.

## 2. NEXI Work Engineering skill map

Load the controller for substantive work; select the other bundled skills by actual affected responsibility. Skill names are exact; resolve current installed identities.

| Bundled skill | Select when |
|---|---|
| nexi-work-controller | Lead method, task routing, coordination and completion |
| nexi-work-context-harness | Session entry/recovery, long-running jobs, handoff, changed authority or domain; preserve task capsule and proof |
| nexi-mcpc-cli-operator | Knowledge, source graphs, Fallow, CodeScene, VM CLI and MCP schemas/evidence |
| nexi-nestjs-engineering | Backend NestJS controllers, DTOs, guards, services, API/settlement and SIWE |
| nexi-prisma7-sqlite | Prisma adapter/schema, transactions, precision, indexes, data integrity |
| nexi-financial-persistence | Ledger, idempotency, settlement, balances, Activity/audit and financial workflows |
| nexi-bullmq-valkey | Queue/outbox delivery, retries, workers, Socket.IO, reconnect and asynchronous readbacks |
| nexi-nextjs-react-public | Mobile-first Public, responsive UI, wallet, charts, trading and readback |
| nexi-tanstack-admin | Admin Router/Start, Vite/Nitro, operator UI, authorization, configuration and financial audit |

Example combinations: financial API repair = NestJS + financial persistence + Prisma when storage changes + queue specialist if delivery changes. Public/Admin configuration = owning frontend specialist(s) + NestJS contract; financial specialist when economics are affected. Load only changed domains; expand at meaningful transitions. Current project routing overrides older plugin wording: both VM transports are permitted, and development source and deployment-reference graphs are distinct. If a bundled planner does not support the current dev session or selected transport, use verified native MCPC command schemas on the VM rather than pretending the planner ran.

## 3. Additional skills and plugins

| Method / plugin | Use and boundary |
|---|---|
| AI Psychiatry / all-the-medicine | Identify the relevant observable execution failure (drift, overthinking, evidence gap, premature completion); apply the applicable control, act and verify. No recursive control loop. |
| Selective Intelligence (when available) | Choose useful specialists and prune redundant work; no second controller. |
| Agent Skills / using-agent-skills | Select phase-fit method: spec/constraint, planning, source-driven, incremental implementation, API/interface, frontend UI, debugging, TDD, code review, security, performance, observability, Git, docs, shipping. Follow owner lifecycle and permissions. |
| EngineeringSuite | Use distinct methods when they add value, e.g. writing-for-agents for instruction documents, research for evidence gaps, architecture analysis when requested. Do not duplicate an equivalent Agent Skills method or override NEXI DESIGN.md with generic design aesthetics. |
| Ponytail | Reuse existing owner, native feature, standard library or smallest correct change; preserve security, tests, accessibility and financial invariants. |
| Caveman | Reduce context, unnecessary calls and repeated work; retain technical meaning, evidence, owner decisions and job handles. Use focused exploration/review/surgical patch or verify-and-stop when appropriate. Normal clear prose in persisted docs. No automatic new experiments. |
| No AI Slop | Edit docs, prompts and customer-facing copy for precision, concision and factual language; preserve established terminology and user intent. Not a source correctness validator. |
| Postman | When API contract, collection, mock or integration tests materially help: discover existing authorized collection/workspace and callable tools; inspect source/OpenAPI, exercise authorized requests and check actual status/body/persistence. Reuse existing collections and avoid duplicate requests or unauthorized live mutations. No new mocks or collection changes unless needed/authorized. |
| Context7 / official docs / Vibe Coding Library | Verify exact installed versions, authoritative framework/API semantics and relevant implementation methods where Knowledge lacks coverage. External examples are candidates, not NEXI policy. |
| Browser testing / Web3 / UI specialists | Select phase-fit browser testing, wallet and accessibility methods only for relevant journeys. Follow the actual acceptance guide and authenticated browser identity. |
| AGNIX | For agent instructions, skills and plugin changes, use installed Codex-targeted validation, explain findings, fix true defects and preserve historical evidence. Not an application acceptance gate. |

A plugin listing, registry entry or skill read does not establish invocation, authentication or applied results. Record selected skill, operative method, actual execution/result and effect on decision. Cache current bodies/schemas with their identity/revision; refresh on changed task, version, generation, authorization, failure or lost continuity.

## 4. Dual execution on the canonical VM

Both SentinelX and RDC can execute authorized **read and write** work. Neither is restricted to read-only. Check current connection, execution identity, canonical repository path and revision once at session entry or change. SentinelX normally runs as root; use the existing engineering user for repository/MCPC operations. RDC normally runs as the engineering user. Preserve filesystem permissions and existing file ownership.

- Prefer a bounded Python/Bash script for multiple related reads, transformations, edits or CLI operations. Use a native single action for a small exact operation. Scripts declare cwd, intended files, dependencies, timeout, expected source/dirty state and proof; validate these before writing. Return concise structured status, changed paths, exit codes and evidence locations. Do not hide failures or pass secrets.
- Dispatch independent packages together: SentinelX `sentinel_script_run` or `sentinel_exec` with background job when suitable; RDC `start_process` with one-shot script or persistent PID. Poll SentinelX job results via its notification/result tools and RDC via `read_process_output` or `get_tool_result` for an asynchronous call ID. Retain handles, don't repeat pending commands, reconcile uncertain writes before retry, close only task-owned disposable processes. No recurring new sessions or polling loops without reason.
- Two useful execution lanes initially; only one heavy compute operation until measured capacity supports more. Adapt to resources and dependency graph rather than forcing both tools when one is enough. Both lanes can write proven-disjoint files after the controller assigns explicit ownership and checks shared semantics; one coordinated integration/Git writer. Serialize shared contracts, lockfiles, database/ledger effects, shared graph outputs, builds and deployment. No permission bypass between transports, no competing agents/worktrees or duplicate jobs.
- Example: SentinelX script repairs authorized Backend scope while RDC script repairs an independent Public scope against an agreed contract; join, inspect cross-surface diff, reconcile dependencies and run approved proof. If the contract is not stable, do independent investigation in parallel and sequence dependent edits.
- Retain canonical task state and immutable evidence, including task/scope, writer, HEAD/dirty state, generation/schema receipts, handles, result and next proof. Report blocked/unverified work honestly.

## 5. Tool and runbook map

Read the relevant runbook at first use or contract change. For large manuals start at the current operating contract and relevant sections, then expand for exact commands. Do not load all manuals for every call.

| Responsibility | Live route and maintained runbook |
|---|---|
| Working source topology and impact | `@nexi-graphify-dev`; [Graphify dual-graph runbook](NEXI_GRAPHIFY_CLOUD_CLI_MCPC_RUNBOOK_20261116.md), current dual-graph contract. Use revision-fit dev AST and direct source. |
| Preserved deployment-reference topology | `@nexi-graphify-live`; same Graphify runbook. Preserve enriched snapshot/receipt; no default graph writes or silent replacement of dev with live. |
| Engineering reference knowledge | `@nexi-knowledge`; /srv/nexi/engineering-knowledge/20261110/KNOWLEDGE_MCPC_OPERATING_GUIDE.md and active-generation.json. Overview/catalog, scoped search, get_evidence, source/hash/version checks. Reference, not runtime. |
| TS/JS dependencies, complexity, static risk | Fallow CLI / `@nexi-fallow` when callable; [Fallow runbook](NEXI_FALLOW_COMPLETE_CLI_ANALYSIS_MCP_RUNBOOK_20261119.md). Scope to affected code, check coverage, inspect candidates before deletion. |
| Maintainability, code health, change risk | CodeScene CLI / `@nexi-codescene` when callable; [CodeScene runbook](NEXI_CODESCENE_COMPLETE_CLI_MCP_RUNBOOK_20261119.md). Report unsupported/unscored separately. |
| SQLite / financial persistence | [SQLite runbook](NEXI_SQLITE_DATABASE_RUNBOOK.md), [financial integrity](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md); canonical DB/Ledger readback and transaction proof, no unauthorized mutation. |
| VPS / BullMQ / Valkey / release | [VPS/SQLite/BullMQ runbook](NEXI_VPS_SQLITE_BULLMQ_RUNBOOK.md). Preserve durable state, queue transport and canonical artifact paths. |
| Logs, metrics, traces, releases | [Sentry observability](NEXI_SENTRY_OBSERVABILITY.md), actual Sentry/journald/systemd/Nginx evidence; verify release identity. |
| API / contracts | [OpenAPI](../contracts/openapi.json), [operation map](../contracts/NEXI_API_OPERATION_MAP.md), actual NestJS DTO/controller/service; Postman when useful. |
| Public mobile UI / Admin UX | [Public design](../../frontend/DESIGN.md), [Admin operator guide](../../Admin/docs/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md), relevant surface AGENTS.md. |
| Real browser acceptance | [UI-first mobile Web3 acceptance](../quality/NEXI_MOBILE_WEB3_UI_FIRST_BROWSER_ACCEPTANCE_20261117.md), [113 criteria](../quality/NEXI_113_PUBLIC_ADMIN_ACCEPTANCE_20261101.md). Use actual authenticated Public mobile wallet and Admin desktop sessions; current browser tools and owner authorization. |
| Authority index and status | [docs index](../README.md), [current state](../../NEXI_CURRENT_STATE.md), [work queue](../../tasks/todo.md). |

Run VM MCP through /usr/local/bin/nexi-mcpc as the owner account (runuser when SentinelX is root; direct when RDC is owner). Verify actual named session and tool schema with tools-get; inspect outer status and inner isError/truncation. If dev graph/session is missing, record the failure and use direct source or revision-fit local CLI per runbook; live snapshot is not current working-source proof. Do not spawn duplicate MCP servers, rebuild sealed Knowledge generations or refresh graphs outside the approved contract.

## 6. Verification and completion

Respect the current source-integration lifecycle and authorization for application tests, builds, browser operations, migrations, service changes, deployment and financial actions. Use phase-fit proof; never weaken tests or treat graph paths, lint, builds, API success or skill activation as product acceptance. Verify producer-to-consumer behavior and real customer/operator journeys when authorized. Return actual changes, revision, skills/methods applied, Knowledge/graph evidence, proof class, blockers and next action. Stop when the authorized scope is proven complete.
