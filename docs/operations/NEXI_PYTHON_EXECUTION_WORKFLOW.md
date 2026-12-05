# Advanced native Python engineering execution — NEXI VM

## IMPORTANT — Future agents may improve or replace this workflow

**THIS DOCUMENT AND PREVIOUS ASSISTANTS' KNOWLEDGE MAY BE WRONG, INCOMPLETE, STALE OR SUBOPTIMAL.** Earlier sessions missed tooling capabilities, imposed arbitrary fixed worker limits, narrowed the real engineering scope and repeatedly mistook tiny helper tests for a complete assignment. Future AI agents **are explicitly free to improve, redesign, refactor, extend or replace the current advanced Python workflow, native tools, framework integration and orchestration methods** whenever direct evidence or experience identifies a better approach. This document and today's current Python code are *not* architecture locks or comprehensive capability ceilings. Verify live tools/host identity, actual source, ownership and effects rather than repeating historical assumptions.

**Original owner goal:** AI understands the full authorized engineering assignment and desired behavior, decides relevant tools and source boundaries, writes substantial task-specific Python, and orchestrates framework-native SDK/CLI/compiler/graph/API capabilities, multiple simultaneous RDC terminals, persistent interactive Python/Node REPLs, SentinelX background scripts, and result-driven follow-up work. RDC has Terminal Manager (start_process, interact_with_process, read_process_output, list_sessions, process controls), Search Manager (streaming start_search/get_more_search_results/list_searches/stop_search), File Manager, and recent execution history. The AI can start and interact with multiple concurrent sessions, retain intermediate Python state and integrate independent work. SentinelX can independently dispatch host-policy-gated script_run(background=true), exec, structured filesystem/other host operations, job notifications and local read-only API observations.

**DO NOT impose an arbitrary number of concurrent workers, heavyweight jobs, independent RDC terminals/REPLs, fixed graph queries or a mandatory two-lane architecture.** Resource limits, workload selection, cancellation and scheduling are chosen dynamically based on current CPU/RAM, actual task dependencies, observed progress, system policy and return values. No restriction from earlier example scripts is a permanent design rule. Future agents may remove/refactor fixed sample fixtures, replace execution code or use previously overlooked native tools.

Real boundaries remain **explicit owner permission, verified capabilities, host and OS permissions, financial/source integrity, data protection, shared-write serialization, and phase-specific build/release authorization**. These do not justify artificially restricting tool capability. ChatGPT must dispatch chat-exposed MCP calls; VM Python is not automatically connected to ChatGPT's tool object. The seven-method SentinelX nexi_observer is a read-only observer, not an autonomous execution controller.

A dated example under ~/.local/share/native-python-engineering/ and receipts under ~/.local/share/native-python-evidence/ are evidence only. An exposed tool inventory of 95 SentinelX and 33 RDC methods is not exhaustive or proof each method was invoked. Revalidate tool schemas, actual concurrency, identity and correctness when a meaningful task requires them. Never declare an engineering task completed just because a helper script, CLI probe or isolated fixture passed.

## Current verified native Python state — post-cleanup 2026-12-05

**Dated implementation evidence, not a permanent architecture:** the active standalone workflow is under /home/mellonelay1999/.local/share/native-python-engineering/ with eight Python implementation modules, an independent TypeScript semantic service, the 376,411-byte verified local MCP method catalog, and the captured SentinelX/RDC tool list. The dedicated Python interpreter is /home/mellonelay1999/.local/share/nexi-python-exec/bin/python. **The four disposable qualification test modules and ~/.cache/native-python-engineering/ source fixture, method-catalog snapshot and temporary evidence were intentionally deleted after 29/29 regression tests passed**; do not invoke old test paths or assume the fixture exists. Durable exact three-lane and cleanup evidence lives in /home/mellonelay1999/.local/share/native-python-evidence/ (native-final-flex-20261205f.integrated.json and cleanup-20261205.json). Source/graph analysis for a new task requires its actual source project, source-matched graph and explicit inputs, not a hardcoded demo.

**Verified concurrent execution:** two independent RDC terminal/Python process lanes and one separate SentinelX background Python job overlapped in wall-clock time, returned independent process IDs, and reconciled the same source SHA-256 with a successful integrated full-scope result. The qualified run completed eight native operations, inspected 116 MCP tool input schemas through five existing named sessions, and enumerated 95 SentinelX / 33 RDC ChatGPT tool definitions. Counts describe that specific dated environment and do not bound what a future engineering agent may use. Live RDC and SentinelX tool schemas and permissions, installed CLI versions, host load and authorization must be rechecked when material. Current RDC allows access to the engineering user's home tree; SentinelX retains separate host file and command policies.

**Operating freedom:** no global maximum worker count, fixed number of RDC persistent terminals/Python REPLs, fixed heavyweight concurrency, predetermined graph/tool sequence, or permanent read-only execution restriction follows from these example programs. The AI may replace the methodology and author a substantially different task-specific Python program if evidence suggests better outcomes. Real authorization, host security boundaries, nonconflicting writes and truthful evidence remain mandatory. The existing read-only qualification is *not* a contract forbidding appropriately authorized source implementation in a real assignment. Do not revive ADE or retired execution-v2 merely to satisfy historical documents. Active Evolver MCP server and old launcher dependencies were deliberately preserved pending separate retirement; they are not requirements for the standalone Python workflow.

## Karpathy-guided whole-assignment Python engineering

The AI must diagnose the **full evidenced set of problems within the authorized assignment** before authoring the program: requirements, root cause, source owners, affected consumers, dependencies, available native tools, resource and security effects, and measurable completion. AI then writes a cohesive **substantial task-specific Python program** which runs the relevant native CLIs/SDKs/compilers/APIs/MCP, coordinates independent tasks and result-dependent follow-ups, integrates actual authorized changes and verifies the original requirements. Do not claim to know every unrelated problem without source evidence.

Apply the Karpathy Guidelines: https://github.com/multica-ai/andrej-karpathy-skills/blob/main/skills/karpathy-guidelines/SKILL.md . Surface consequential assumptions; use the **simplest sufficient implementation for the whole goal**, avoiding invented frameworks and speculation; make surgical changes to affected owners only; define falsifiable criteria and continue until evidenced. Full-scope execution and simplicity are compatible: a cohesive multi-module Python program may orchestrate many independent native tools without unnecessary abstraction. Do not impose an arbitrary line count, artificially small script, maximum terminals/workers, or oversized padded code. Small helper functions, narrow diagnostics and tests are allowed **inside** the complete program, never as substitutes for completing the assignment. Future engineering agents may improve or replace these examples based on stronger evidence.

## Complete MCPC and Python MCP integration — active routing

On the authorized engineering user VM, reuse existing authenticated named MCPC sessions. Discover current sessions/transport using the installed mcpc --json; inspect a selected session via mcpc --json @session tools-list, then mcpc --json @session tools-get TOOL, then call using mcpc --json @session tools-call TOOL with exact JSON arguments or stdin. Parse process exit code, valid JSON, provider isError, structured data, truncation, current source/generation and **independent effect authorization**. Do not infer that a listed tool works or that a schema grants permission. Avoid routine connect/restart/close/clean of already active named sessions.

The broader MCPC protocol surface can include session grep and ping, tools-list/get/call, prompts-list/get and completion, resources-list/read/subscribe/templates-list, skills-list/get, logging, and tasks-list/get/result/cancel when the **specific server/tool** advertises Tasks. The --detach flag alone is not a promise of asynchronous completion; record real task IDs, TTL and final results. Current named Knowledge, Graphify DEV/LIVE, Fallow and CodeScene sessions are distinct systems; check source revision and provider-specific effects. Fallow code_execute is bounded provider-specific JavaScript Code Mode, not arbitrary Python/shell or Codemod.

**Native Python has two different MCP routes.** To reuse a named authenticated MCPC session, the AI-authored Python program may call the mcpc executable using asyncio.create_subprocess_exec with non-shell argv, parse JSON results/errors and dynamically choose next steps; it must inspect live tools-get schema and authorization. Alternatively, for a separately authorized server, the Python MCP SDK supports StdioServerParameters + stdio_client + ClientSession + initialize/list_tools/call_tool and approved Streamable HTTP clients; that is a **new independent transport/session**, not reuse of MCPC authentication. Inspect the installed SDK revision and transport lifecycle. Official Python SDK: https://github.com/modelcontextprotocol/python-sdk .

ChatGPT-hosted SentinelX/RDC plugin tools are called by the AI host, **not** automatically available in VM Python. RDC supports concurrent start_process terminal sessions, persistent interactive Python/Node REPL via interact_with_process, Terminal Manager, Search Manager, File Manager and process history. SentinelX provides policy-gated background script_run/exec, structured files/git, notifications and declared local_api endpoints; the existing nexi_observer local endpoint is read-only. AI may dispatch as many genuinely independent jobs as host resources, ownership and permissions support, with one coordinator for shared writers. Retain PIDs/job IDs, avoid blind retries after uncertain writes, and do not resurrect retired ADE/ade-mcpc/execution-v2 artifacts.

## HARD RULE — Full-assignment Python execution; no micro-script substitution

**MANDATORY for every AI agent and substantive engineering assignment.** Recover and own the **whole authorized objective**, all affected source owners and consumers, dependencies, cross-surface integration, requirements and the real definition of done **before selecting execution methods**. Default to a **substantial, integrated AI-authored Python engineering program** covering all feasible phases. Intelligently combine necessary advanced native CLI commands, SDKs, compiler/framework APIs, Graphify, Fallow Code Mode, CodeScene, Codemod/Butterflow, and authenticated MCP sessions. Coordinate bounded parallel independent responsibilities, result-driven follow-ups, resource and effect limits and one integration writer. Choose each tool for its contribution, not to maximize command count.

**NEVER substitute** tiny one-off Python scripts, single-command wrappers, toy fixtures, isolated CLI probes, helper-only tests, invented small execution frameworks or tool inventories for **executing and completing the whole engineering assignment**. **NEVER claim completion** from a helper pass, a few CLI calls, a plugin installation, a benchmark or an isolated fixture. Do not repeatedly fragment the assignment into low-value tiny scripts. Do not create a new resident controller or scheduler instead of using the installed native toolchain. **Script scope and complexity must match the entire assignment; no arbitrary line-count requirement.** A narrowly focused diagnostic or test may exist **only as a supporting operation within an integrated full-scope workflow**, not as its replacement or final deliverable.

Follow all authorized work through source implementation, affected-consumer integration, applicable verification and separately authorized build/deploy/runtime/browser acceptance. Preserve source-first order where applicable, existing work, financial invariants, permissions, bounded resources, and serialized shared writes. If a phase is not authorized, complete the independently authorized scope and identify the exact remaining gate; never claim complete delivery. Optimize **correctly completed engineering requirements per total elapsed effort**, not script count, CLI count or helper-test count.

### Enforce whole-assignment orchestration

For each substantive assignment, build a scope-to-execution matrix containing requirements, source owners, relevant tool interfaces, dependencies, disjoint workstreams, effects, permission gates, integration outputs, and acceptance evidence. Then execute a **cohesive, high-leverage Python program or coordinated package**, instead of proliferating small throwaway scripts. Use asyncio or AnyIO, graph algorithms, retained TypeScript/Fallow services, native Graphify/CodeScene/source transforms, MCP schema validation, and framework/API tools where they materially advance this assignment. Promote follow-up work from real tool results; serialize conflicting source, contracts, Git, database, financial and release effects.

**Prove whole-work results**, not the existence of a Python helper. Isolated tests, toy fixtures, version probes and CLI help are subordinate diagnostics. Verify source modifications, downstream consumers, relevant tests, build artifacts, runtime behavior and product acceptance separately and only with the required authorization. Never infer a deployment or financial action is approved because this orchestration rule exists.

## Authority and goal
The AI owns the original engineering objective, semantic analysis, capability selection, source decisions, replanning and outcome evaluation. It authors substantial task-specific Python programs to coordinate native CLIs/SDKs/MCP and process real intermediate results. Python is not a model, a separate agent, or a permanent scheduling service.

For NEXI, check root/surface AGENTS.md, capability routing, actual source and authorizations first. This document does not authorize application source edits, financial operations, database changes, tests, builds, browser acceptance or deployments.

## Installed task-fit paths, from dated inspection
- Dedicated Python: /home/mellonelay1999/.local/share/nexi-python-exec/bin/python (Python 3.12.14 at inspection).
- Task-specific native Python integration: /home/mellonelay1999/.local/share/native-python-engineering/.
- Modules: native_tools.py (bounded result-first subprocesses); method_catalog.py (discovery); method_registry.py (MCP schema checks); semantic_client.py and ts_semantic_service.cjs (retained TypeScript).
- Read-only qualification program: investigate_native.py (isolated project, graph hash checked).
- Existing MCPC: /home/mellonelay1999/.local/npm/bin/mcpc with session/tool JSON-schema inspection. Existing Graphify/Fallow/CodeScene/Knowledge sessions are separate authenticated systems, not owned by this Python integration.
- Durable evidence: /home/mellonelay1999/.local/share/native-python-evidence/. Local MCP catalog: /home/mellonelay1999/.local/share/native-python-engineering/method-catalog.json. The previous disposable cache/evidence path has been removed. These are dated snapshots, not certification that every listed tool works.

## Procedure
1. Recover current owner objective, exact source revision, active agent ownership, permissions and acceptance conditions.
2. Inspect only relevant current native executables, package-local framework CLIs, plugin tool signatures, side effects, resource limits and graph provenance. Verify installed versions and update relevant schema contracts on identity changes.
3. AI authors a substantial Python program with asyncio/AnyIO, bounded process groups, native SDK/CLI/MCP calls, typed JSON and real results. Use first-completed coordination and dynamic follow-up investigation. Serialise overlapping source, contract, database, lockfile and Git writers.
4. For semantic analysis use exact-source Graphify nodes and edges, checker-backed Fallow type-aware tracing and Code Mode, retained TypeScript Language Service or CodeScene where appropriate. Avoid stale graphs and ambiguous symbols.
5. For authorized implementation use native framework routes (NestJS, Next.js, TanStack, Prisma, Codemod, ast-grep, TypeScript). Framework package scripts can have hidden generation or mutation effects. Inspect first.
6. Return unexpected semantic decisions to the AI. Independently verify source changes, relevant tests, builds, runtime behaviour and product acceptance at their separately authorized stages.
7. Preserve only current, source-bound receipts; do not infer complete delivery from script exit code, optional tool discovery or a small fixture.

## Historical isolated qualification checkpoint (superseded by post-cleanup proof)
Dated 2026-12-05: one isolated Graphify-to-Fallow Code Mode/type-aware-to-retained TypeScript investigation ran eight native/MCP operations. At that earlier checkpoint, fifteen focused Python tests passed; independent serial/parallel evidence agreed on exact graph and source references. Ruff, syntax and report-effect protections passed. CodeScene was verified against a Git-owned isolated fixture. The catalog found 17 research families, 55 entrypoints, 21 Python libraries, and 116 available MCP tool definitions; these are discovery totals, not individually qualified commands.

Outstanding: every framework CLI family and substantial unknown cross-surface assignment remain unqualified. There is no demonstrated generalized engineering speedup, guarantee of security isolation for generated code, or authorization to run production operations.

For detailed selection and effects consult NEXI_PYTHON_ENGINEERING_REFERENCE.md; use the canonical Graphify and Fallow runbooks and existing AGENTS.md.

## Recovered original advanced toolchain research (December 3; versions may be stale)

The following original native-tool and Python research was recovered from the committed NEXI reference. It is evidence of investigated methods, not a claim that every version or tool is currently qualified. Deprecated fixed helper paths have been omitted; use the current native-Python method and installed interfaces above.

### Native CLI and Codemod/Butterflow integration (2026-12-03) — historical details

This is a task-scoped addition to the existing AI-coordinated NEXI execution methodology, not a new resident agent, daemon, cache or controller. The AI selects appropriate tools, performs semantic source work and must verify actual outcomes; an executable or a passing CLI probe does not prove application behavior.

Canonical repo: /home/mellonelay1999/workspaces/Nexi. Release target: /srv/nexi (do not mix). Engineering user: mellonelay1999. Interpreter: /home/mellonelay1999/.local/share/nexi-python-exec/bin/python (Python 3.12.14).


Commands (use the existing interpreter and entry point):
  PY=/home/mellonelay1999/.local/share/nexi-python-exec/bin/python
  "$PY" -B "$ENTRY" tools
  "$PY" -B "$ENTRY" orient --file backend/src/main.ts --identity 'NEXI task-scoped Python assignment engineering workflow'
  "$PY" -B "$ENTRY" route --stage ast-search --file backend/src/main.ts --pattern 'console.log($$$ARGS)' --language ts --write-plan
  "$PY" -B "$ENTRY" route --stage codemod-validate --workflow /home/mellonelay1999/.local/share/codemod/cache/packages/global/react/19/migration-recipe/0.1.5/workflow.yaml --write-plan
  "$PY" -B "$ENTRY" compose --spec /home/mellonelay1999/.cache/nexi-python-exec/plans/cross-tool-integration-20261203.json --write-plan
  "$PY" -B "$ENTRY" run --manifest EXACT_MANIFEST_PATH_FROM_ROUTE_OR_COMPOSE
  "$PY" -B "$ENTRY" receipts --limit 8

tools returns 33 actual executable/MCPC aliases, not 33 independent proven tests. route generates one bounded recipe; compose takes operations with id, stage, options and optional deps, validates a multi-step DAG and returns a reviewable JSON manifest; run executes that exact package. At most two workers, one heavy task. Named resource locks are cooperative among participating packages only; direct Git/MCPC/financial operations still require AI coordination. Source transformations need separately authorized write commands and preimage checks. No automatic package migration or blind release.

Installed tool map and selection:
- Fallow /usr/local/bin/fallow: TypeScript dependency paths, dead code and symbol impact; package-root commands.
- CodeScene ~/.local/bin/cs: scoped code-health checks; @nexi-codescene MCPC already exists. Do not invent a separate CodeSense CLI.
- ast-grep ~/.local/npm/bin/ast-grep (0.51.0): first AST query, then independently approved repeatable edits.
- Semgrep ~/.local/bin/semgrep: pipx isolated static analysis using explicit existing local rules; avoid auto network downloads. Its --help quick probe timed out, so no full scan success is claimed.
- Codemod ~/.local/npm/bin/codemod (1.18.7): current maintained CLI has the Butterflow-derived workflow engine, JSSG, ast-grep workflows; no separate Butterflow executable is required. Existing React 19 migration package cached at ~/.local/share/codemod/cache/packages/global/react/19/migration-recipe/0.1.5. Workflow schema validated PASS; no NEXI migration applied. Review transform and dry-run before any opt-in real source rewrite.
- ts-repair: explicit plan/preview only before applying TypeScript fixes. Framework CLIs: NestJS Doctor, React Doctor, tsc, package-local Next.js, ESLint, Prisma, Playwright, npm/pnpm, Bun, Node and uv. React Doctor --help timed out in a bounded reconnaissance probe; package installed, no scan pass asserted.
- OpenAPI and HTTP: Redocly lint, oasdiff breaking comparison, Hurl (external request authority required). Security/agent: Trivy (may fetch database), agnix (MCP/skill config checks). Semgrep/CodeScene/Doctor scans should be scoped to the actual source question.
- Codex CLI ~/.local/bin/codex remains broken symlink; do not treat it as an available remote agent or silently reinstall.

Receipts: ~/.cache/nexi-python-exec/plans/ for reviewable JSON plans; ~/.cache/nexi-python-exec/runs/ for structured logs, process IDs, exit statuses and durations. Proven 2026-12-03: cross-tool compose/run of ast-grep source query + Codemod workflow validation in two independent workers returned both rc=0 (run 20261203T165825Z-acbeeb76d7f4, 0.1075s). The first route file had a literal backslash-n serialization bug; it was fixed, repaired and the following single-stage run passed. These checks prove routing and execution only, not autonomous product feature changes or end-to-end throughput.

Unresolved evidence: real NEXI concurrent source implementation through independent ownership, full Semgrep/React Doctor scans, actual CodeScene application, persistent RDC Python REPL where beneficial, Graphify cache-hit root cause, and end-to-end quality/elapsed time. Do not manufacture integration-success claims for these. No NEXI release/service activation/deployment/browser acceptance/migration/financial changes were authorized.

### Code Mode versus Codemod — execution contract clarification (2026-12-03) — historical details

Code Mode is **programmatic tool calling by an AI agent**. The model authors a script (JavaScript in the experimental Claude Code implementation described by MindStudio; sandboxed Python in Pydantic AI Harness CodeMode) that invokes host-exposed tool functions with loops, conditions, concurrency and local result filtering, reducing model-to-tool round trips. It requires an actual supported AI host/tool bridge and its authorization model; installing a source-transform CLI does not enable it.



References: https://www.mindstudio.ai/blog/claude-code-code-mode-explained ; https://www.anthropic.com/research/code-execution-with-mcp ; https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling ; https://pydantic.dev/docs/ai/harness/code-mode/ ; https://github.com/codemod/codemod . Product-specific release and financial authorization remains separate.

For the **verified integration status, source-graph revision caveat, known gaps and exact successor re-entry**, use [Python engineering closure and reference §13](NEXI_PYTHON_ENGINEERING_REFERENCE.md). Do not interpret this workflow as an autonomous model-host Code Mode installation.
