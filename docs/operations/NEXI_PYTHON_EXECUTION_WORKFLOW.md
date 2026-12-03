# NEXI advanced Python execution — 2026-12-03

Canonical workspace: /home/mellonelay1999/workspaces/Nexi. Release: /srv/nexi (not an engineering checkout). Read applicable AGENTS.md and NEXI_CAPABILITY_ROUTING.md; recover current owner authority and unfinished frontier before work.


For the complete accumulated capability inventory, modern Python and agent research, transport methods, helper classification and existing qualification receipts, consult [Python engineering reference](NEXI_PYTHON_ENGINEERING_REFERENCE.md) selectively. Do not rerun qualifications or reload all references by default.

## Existing execution infrastructure
- Engineering identity: mellonelay1999. SentinelX script execution observed root; use runuser -u mellonelay1999 -- for engineering commands. RDC: verify device and uid.
- Python: /home/mellonelay1999/.local/share/nexi-python-exec/bin/python (3.12.14 verified).
- Intelligence helper: /home/mellonelay1999/.local/share/sentinelx-vm-kernel/execution-v2/vm_exec.py (2.3.0). Read/evidence/cache only. Use prepare, inspect, recover, verify, method, status per routing guide. Do not extend into arbitrary command execution.
- Qualification recipe: same directory, python_workflow_qualification.py. Run with the dedicated interpreter and -B as owner. Disposable fixture only; not a production scheduler or security sandbox.
- Cache: same directory, state/execution-cache.sqlite3. Reuse valid source-bound methods; no duplicate database.
- MCPC: /usr/local/bin/nexi-mcpc; use existing Knowledge, Graphify DEV, Fallow, CodeScene sessions and the linked runbooks in routing. Native CLI where appropriate. Verify exact schema/version and inspect source; do not regenerate graphs indiscriminately.

## Assignment-level execution
Map entire authorized assignment to substantive packages, actual file owners, read/write dependencies, shared resources and proof. Reuse intelligence and obtain missing authoritative knowledge concurrently. Start ready independent implementation packages while resolving other packages. Generate finite task-specific Python scripts with exact preimages, explicit cwd, bounded inputs, atomic writes preserving ownership/mode, structured results and logs. Prefer native operations for small actions and native framework CLI or syntax-aware transformations for bulk changes. Never infer arbitrary semantic repairs from a graph or codemod match.

Use asyncio subprocesses with argv (not shell interpolation), TopologicalSorter and FIRST_COMPLETED to dispatch ready work; distinguish completion from success, block failed descendants and continue unrelated work. Reject missing dependencies, cycles and conflicting ownership before dispatch. Declare read dependencies and shared resources as well as writes; serialize shared contracts, Git, lockfiles, databases and graph outputs. Start with two useful lanes and one heavy workload; adjust using measured RAM/CPU/disk. Use bounded log storage, timeout and owned process-group cleanup; reconcile uncertain writes before retry. Preserve pending handles and actual receipts in existing context. No permanent controller or new orchestration service. The qualification recipe illustrates only a subset of these controls.

SentinelX finite background scripts return job IDs; RDC start_process returns PID for ongoing remote work. Retain handles and collect actual terminal status; do not duplicate pending jobs. Cloud plugins are not inherited by VM Python; use native ChatGPT tool calls or authorized existing local MCPC/API interfaces. No credentials copied into scripts. The coordinator remains responsible for semantic decisions and integration.

## On-demand assignment execution package

The AI may import the VM-local execution_package.py when a coherent authorized assignment benefits from finite dependency-aware subprocess execution. This is an **importable library**, not a new daemon, model, controller, or mandatory wrapper around every action. Existing vm_exec.py and method_cache.py retain Knowledge/Graphify evidence and source-bound method-cache ownership. Existing python_workflow_qualification.py remains an isolated earlier demonstration.

Module: /home/mellonelay1999/.local/share/sentinelx-vm-kernel/execution-v2/execution_package.py
Focused unit fixture: /home/mellonelay1999/.local/share/sentinelx-vm-kernel/execution-v2/test_execution_package.py
Interpreter: /home/mellonelay1999/.local/share/nexi-python-exec/bin/python (3.12.14). Execute as mellonelay1999, with the helper directory on PYTHONPATH when importing from elsewhere.

The AI writes actual task-specific implementation scripts or chooses precise native CLIs; it then declares one Step per substantive operation: id, argv, deps, cwd, reads, writes, preimages (SHA-256), resources, timeout, heavy flag, and effect (read_only, workspace_write, external_effect). The AI must inspect the real source and consumers and select ast-grep, TypeScript AST, LibCST, Tree-sitter, framework generators or exact guarded edits as appropriate. A source-writing step must verify its preimage immediately at the write, preserve file ownership/mode and run only under the applicable owner authority. The library validates declared file overlap and dependency ordering, rejects cycles, applies FIRST_COMPLETED, permits independent successful work after localized failure, blocks failed descendants, caps total and heavy work, serializes named resources, drains bounded logs and reaps timed-out POSIX subprocess groups.

A minimal read-only example:

~~~python
import asyncio, json
from pathlib import Path
from execution_package import Step, run_package
root = Path("/home/mellonelay1999/workspaces/Nexi")
steps = [
    Step(id="rules", argv=("/usr/bin/sed", "-n", "1,35p", "AGENTS.md"),
         reads=("AGENTS.md",)),
    Step(id="head", argv=("/usr/bin/git", "rev-parse", "HEAD"),
         reads=(".git",)),
    Step(id="status", argv=("/usr/bin/git", "status", "--short"),
         deps=("head",), reads=(".git",)),
]
report = asyncio.run(run_package(
    steps, workspace=root, workers=2, heavy_slots=1,
    run_dir=Path("/home/mellonelay1999/.cache/nexi-python-exec/runs/UNIQUE_TASK_ATTEMPT"),
))
print(json.dumps(report.as_dict(), indent=2))
raise SystemExit(report.exit_code)
~~~

The run directory must be unique and owner-writable, and the script must propagate report.exit_code: a failed internal DAG cannot exit 0. Each run records events.jsonl (timestamps, transitions, process IDs), logs/ with per-process byte limits, and summary.json (explicit status and timing). The library refuses existing run directories rather than blindly replay uncertain effects. An external_effect step also requires an explicit caller flag, but this **does not confer owner authorization**.

This checks declared contracts; it is NOT a security sandbox, complete shell/CLI side-effect detector, durable distributed workflow engine, or bridge to ChatGPT-only plugins. Shared resources across separate packages/transports require the single AI coordinator. Source/model reasoning stays with the AI; subprocess tasks do not gain independent semantic reasoning. On interruption or ambiguous remote response, recover job/PID/call IDs, source and receipts before dispatch. Prefer a single native action for a small bounded operation, a persistent RDC REPL when retained interpreter state is valuable, and SentinelX finite scripts/jobs for independent work. No artificial research-before-implementation barrier: start source-ready disjoint implementation while remaining knowledge is acquired.

Qualification 2026-12-03: six isolated Python 3.12 tests passed after fixing an initially detected keyword-only report-construction error. Cases cover dependency failures and continuation, exclusive resources, hash preconditions, cycles/conflicts, bounded output, timeout cleanup, and no repeat execution of an existing run directory. This is isolated library proof, not full NEXI source-work, release, or throughput proof. The earlier audit showed predominantly verification DAGs; adoption must be judged by substantial correct implemented requirements, concurrent progression and total assignment completion time—not a tally of asyncio invocations.

Sources for precise semantics: https://docs.python.org/3.12/library/graphlib.html and https://docs.python.org/3.12/library/asyncio-subprocess.html. Effect recovery principles: Agentic Atlas effect-discipline#definition and the-contract-keystone#model-and-claims-one-move-three-names.

## Qualification evidence
2026-12-03 SentinelX receipt hreq not exposed in result; script_job_3f011544e5c34193b00b476d574c885c, exit 0. Python 3.12.14, isolated LibCST contract rename and two consumer transformations plus integration assertions passed in serial (1.1811 s) and two-worker mode (0.9990 s). Failed prerequisite blocked, unrelated task passed, missing executable reported, timeout child reaped, cycle and overlapping write declarations rejected. Single fixture timing is not a production throughput benchmark. RDC persistent REPL, REST bridge, Codemod/Butterflow and real campaign throughput not newly qualified by this receipt. Do not make these prerequisites to useful work.

## Resume
Product frontier remains separate. No application source, dependencies, builds, services, database, financial operations or Git integration authorized by this workflow preparation alone. Revalidate current context and owner phase before resuming. Record actual completed requirements, wall time, overlap, failures and integration proof rather than tool count.

## Assignment-scale Python execution entry point (2026-12-03)

Preferred interpreter: /home/mellonelay1999/.local/share/nexi-python-exec/bin/python (3.12.14); run as engineering user mellonelay1999.
Existing helper directory: /home/mellonelay1999/.local/share/sentinelx-vm-kernel/execution-v2.
New finite CLI assignment_tools.py reuses execution_package.py, vm_exec.py, method_cache.py and the existing state/database; it is not a daemon, another AI controller or persistent service.

1. orient: batch bounded source HEAD/status/file fingerprints, current source-bound method-cache candidate recovery and conservative development Graphify manifest change signals. Example arguments: orient --file backend/src/example.ts --identity exact-identity. Only pass real affected paths/identities. An mtime match is NOT full Graphify provenance or current source proof; explicit git revision and relevant graph evidence still apply.
2. run: --manifest /path/to/authorized-package.json --allow-workspace-write. Manifest steps declare argv arrays, repo-relative reads/writes, sha256 preimages, dependencies, resource names, heavy flag, timeout and effect. This deliberately rejects external-effect commands and requires a dedicated flag for source writes; it does not grant user authority or sandbox arbitrary commands.
3. receipts --limit 8: inspect execution summaries and incomplete attempts under /home/mellonelay1999/.cache/nexi-python-exec/runs. A package uses at most two concurrent operations, one heavy; return code is nonzero when any step fails, times out or is blocked. Never replay an ambiguous write.

The existing execution_package.py now uses POSIX flock on named resources in the shared state/resource-locks directory. These locks only coordinate cooperating execution_package processes. Direct RDC, SentinelX, Git, database and graph operations remain the single AI coordinator's responsibility; shared locks, contracts, lockfiles and ledger state must be serialized.
Select source-editing methods by task fit: ast-grep/TypeScript AST for structural TS/TSX changes, LibCST for Python, Tree-sitter for inspection, native generators/compilers for framework boundaries, guarded text edits for unambiguous unique replacements. No installed tool is mandatory solely for usage metrics.
Use the RDC managed Python REPL when a live assignment genuinely benefits from retained interpreter state, retaining PID/output and shutting it down on completion. Do not run an idle resident REPL now. Continue ready independent implementation while other AI reasoning and knowledge/graph work proceeds. Choose substantial work packages instead of hundreds of tiny round trips.
Store procedural success in the existing method_cache only with exact source identities, current reference digests, applied action and verification receipts. Retrieval is not method application. Record step timestamps, PID, output bounds, completed requirements, causal integration checks and total assignment elapsed time; do not claim throughput speedup without equivalent real campaign comparison.
Graphify cache diagnosis: previous campaign re-extracted many files after a documentation-only commit; this is an unresolved internal cache reuse issue, not proof a rebuild was needed. The new read-only manifest gate reduces unnecessary rebuild requests; it is not a Graphify cache repair. No graph build or reindex executed.

Current scope is tooling and documentation only; application release, staging services, deployments, migrations, browser acceptance and financial operations are not authorized by this workflow.
