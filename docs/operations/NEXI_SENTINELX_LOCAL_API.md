# NEXI — SentinelX local structured API

Originally verified 2026-12-03; current reader and Unified Observer projection reconciled 2026-12-09. This is an **optional, bounded read-only observer**, not a new orchestration controller, REST listener, shell bridge, deployment service, or independent AI Code Mode runtime.

## Integrated Advanced Python Engineering — 2026-12-09

Use current NEXI Work Engineering together with Advanced Python Engineering v1.0.0 (or verified successor). Its three skills are engineering-workstream-decomposition, adaptive-python-execution and programmatic-engineering-intelligence. NEXI retains authority and domain acceptance; one principal AI owns the complete assignment. Apply the relevant skill and references, map requirements, causal owners, dependencies, conflicts and proof, then author cohesive task-specific Python. Dispatch independent RDC retained processes and SentinelX finite jobs concurrently when useful; advance ready work from actual results, serialize shared writers and preserve existing financial and release boundaries. Reuse valid evidence rather than rediscovering.

Dedicated interpreter: /home/mellonelay1999/.local/share/nexi-python-exec/bin/python. Existing native modules: ~/.local/share/native-python-engineering/. The auxiliary_intelligence.py adapter exposes async Intelligence.analyze(request, semantic_check) in a finite assignment context; routes and profiles are auxiliary_routes.json and auxiliary_profiles.json. Four modes: requirement_comprehension, workstream_decomposition, intermediate_result_analysis, completion_criticism. Use deterministic native intelligence first; auxiliary advice is optional, receiver-validated and cannot authorize tools. Current synthetic-only-v1 policy permits approved synthetic free-only input, explicit eligible routes, no implicit paid fallback or server tools. Do not disclose private source, credentials or prompts. Read current schema/policy and reconcile actual generation metadata; local admission is not account-wide quota. Historical Phase 3 handoff: ~/.local/share/native-python-evidence/advanced-python-phase3-handoff-20261209.json. Phase 5 changed adapter telemetry, so the prior hash is historical. Twenty post-instrumentation auxiliary tests passed; live new inference telemetry and fresh Work-session adherence remain unqualified. No routine live qualification at startup.

Unified Observer: run nexi-watch (Ctrl-C stops monitoring only), nexi-watch --once, nexi-watch --json, or nexi-watch --assignment ACTUAL_ASSIGNMENT_ID. Existing SentinelX nexi_observer retains seven read-only actions; python_overview adds unified_observation (nexi.unified-observation.v1). The configured reader is /opt/nexi-local-observer/observer_v2.py, protocol 2. Actual independent RDC/SentinelX read-only overlap was observed. Native task programs/coordinator report metadata through /opt/nexi-local-observer/unified_observer.py emit(kind, **fields): scope, operation, handle, requirement. Read live validator for fields/enums. Bind actual assignment_id, authority_revision, operation_id, attempt_id and returned handles; use real evidence references for implemented/verified requirements. Adapter emits best-effort auxiliary metadata for non-mocked inference. Missing events remain unknown; continue with native receipts when observation fails. No raw prompts, source, secrets or arbitrary payloads in events. Process activity, reported progress and exit status are not independent acceptance. See VM Python workflow/reference and SentinelX local API guide for maintained details.

## Current verified state

- SentinelX host: `host_0fe8118651e962b9`, agent `0.23.60`, outbound WebSocket to Hub.
- Active policy: `/etc/sentinelx/config.yaml`.
- Endpoint: `nexi_observer`, `transport: stdio`, `protocol: jsonrpc`, `handshake: none`.
- Executable: `/usr/bin/python3`; fixed argument `/opt/nexi-local-observer/observer_v2.py`. Root owns this adapter and directory; both are non-group-writable.
- Execution identity: `run_as: mellonelay1999`. No `run_as` environment-variable bridge, Docker group, network listener or generic command/filename argument is exposed.
- Current reader: `nexi.version` returns protocol `2`; method-specific parameters are validated and unknown methods rejected.
- Current seven read-only actions verified via live sentinel_local_api describe on 2026-12-05: observer_health, python_overview, python_processes, python_run, source_state, tool_state, receipts. They expose bounded metadata, not arbitrary commands.
- The three original source/tool/receipt actions were invoked in the 2026-12-03 setup receipt. The present schema describes all seven; discovery alone does not prove execution.
- File-source proof, semantic tool correctness, runtime product verification and release state are **not** implied by these summaries.

## Normal usage

Use the existing SentinelX connector:
1. `sentinel_local_api(operation="list", host_id="host_0fe8118651e962b9")`
2. `sentinel_local_api(operation="describe", endpoint="nexi_observer", host_id="host_0fe8118651e962b9")`
3. `sentinel_local_api(operation="call", endpoint="nexi_observer", action="source_state", params={}, host_id="host_0fe8118651e962b9")`

Select `tool_state` or `receipts` as needed. No additional API key is needed for the local_api connector. This is more useful for small structured data than invoking many text-oriented shell commands. For Knowledge/Graphify/Fallow/CodeScene use existing authenticated mcpc sessions and current tool schemas. For task-specific Python work, use the original dedicated Python interpreter and native-tool modules; the retired fixed-recipe execution-v2 helpers must not be invoked.

## Unified Observer producer contract

Run `nexi-watch` as the engineering user (default refresh 2 seconds), `nexi-watch --once`, `nexi-watch --json`, `nexi-watch --interval 1`, or `nexi-watch --assignment ACTUAL_ASSIGNMENT_ID`. Ctrl-C exits only the monitor. The existing SentinelX `nexi_observer` endpoint retains seven allowlisted read-only actions; `python_overview` returns additive `unified_observation` (schema `nexi.unified-observation.v1`). The existing sampler interval is 10 seconds. Do not restart services merely to observe execution.

Use the actual installed `/opt/nexi-local-observer/unified_observer.py` validator. Within an authorized substantive Python program, import `emit(kind, **fields)` from that module (add its installed directory to the import path). Every event requires the real `assignment_id` and `authority_revision`. Scope events contain the actual unique requirement IDs (up to 256 per scope record); operations contain `operation_id`, `attempt_id`, actual `status`, optional `role`, `workstream_id`, `evidence_ref`, `error_class`; handle events bind the same operation/attempt to an actual returned `rdc_pid`, `rdc_session`, `sentinelx_job`, `mcp_task` or `call_id`; requirement events contain `requirement_id`, `status`, and real `proof_level` and `evidence_ref` for implemented/verified claims. Use the live module's allowed statuses and proof levels. Never substitute invented IDs, truncate a larger scope into a falsely complete assignment, or infer verification from process exit. Example inside a real workload:

```python
import sys
sys.path.insert(0, '/opt/nexi-local-observer')
from unified_observer import emit
# Values below come from the current authorized task record and real result.
common = dict(assignment_id=assignment_id, authority_revision=authority_revision)
emit('scope', **common, requirements=actual_requirement_ids)
emit('operation', **common, operation_id=operation_id, attempt_id=attempt_id,
     status='started', role='verification')
# Execute the actual authorized operation; qualify its native receipt.
emit('operation', **common, operation_id=operation_id, attempt_id=attempt_id,
     status=actual_terminal_status, evidence_ref=actual_receipt_id)
```

Emit returns a boolean; a failed or missing observation is not a failed engineering operation. Retain native results and continue. The reader correlates PID, boot/start identity, cgroup and reported handles; it cannot automatically recover every cloud job/session or short-lived command. The OpenRouter adapter attempts automatic metadata-only auxiliary events for non-mock requests. No prompt, source, credential, arbitrary tool result or command body belongs in the observation store. The owner-private unified event logs rotate at 2 MiB per file; retained observations are bounded, not complete audit history. Do not use reported counts as independent acceptance or historical costs as account totals.

Verification boundary (2026-12-09): 12 focused Observer tests and 20 post-instrumentation adapter regressions passed; terminal and actual SentinelX API projection, independent RDC/SentinelX read-only workloads and overlapping operation intervals verified. Historical OpenRouter receipts project successfully. Live new OpenRouter telemetry and fresh Work behavior remain unqualified; no routine live inference at startup.

## Security and recovery

`local_apis` is opt-in. The active configuration declares **seven allowlisted read-only actions** for `nexi_observer`. It does not allow arbitrarily named JSON-RPC methods or arbitrary paths, shell commands, file mutations, database transactions, service control or model/tool plugins.

Backup files, taken before each config edit:
- `/etc/sentinelx/config.yaml.bak.nexi-local-api-20261203` — before enabling local API.
- `/etc/sentinelx/config.yaml.bak.nexi-local-api-pathfix-20261203` — before placing the script in the dedicated traversable root-owned directory.

A SentinelX service restart intentionally closes its current WebSocket; verify that `sentinel_ping` reconnects, then `local_api list`, `describe` and a narrow `call`. Never blindly retry an ambiguous state-mutating call. For rollback, compare the **current** policy to the backup and remove only the `nexi_observer` block if subsequent legitimate configuration changes exist. Validate YAML and the installed SentinelX Policy parser before any restart; a wholesale backup restore can discard newer legitimate changes. Do not delete the observer or restart the agent while it serves another active task.

The systemd agent currently runs as root and reports `exec_mode: unrestricted` and `exec_strict: false`. These existing broad privileges were **not changed** by the local API setup. Assess them separately before expanding access. Do not expose Docker socket access or a general `tools/call` MCP passthrough through local_apis without an explicit, security-reviewed purpose.

## Hub REST is separate

Hub REST at `https://mcp.sentinelx.app/v1` already supports scoped-duration bearer keys through `sentinel_request_api_key`. The available key-minting interface currently does not offer a read-only mode. Keys are privileged, short-lived and must not be committed, printed into logs, or persisted in repo files. `POST /v1/op` is a network client to the hub; `sentinel_local_api` is a separately configured structured endpoint on the host.

AI **Code Mode** (agent-generated programmatic tool calling) is not the same as **Codemod** (source transformations with its Butterflow-derived workflow runner). This observer adds a small structured source of host data; it does not itself provide a fully supported model-host `run_code` bridge.

## Expanding local APIs responsibly

No further setup is required for the seven currently declared actions. For any additional endpoint: identify the concrete structured service and version, its socket or stdio command, exact read/write action names, expected authentication/UID, data sensitivity, output limits, and what capability is missing from native MCPC or SentinelX. Test that endpoint directly, add only necessary actions with a compatibility gate, then reload SentinelX and verify. Do not create duplicate controllers simply to populate a large endpoint catalog.

## Concurrent RDC sessions and editable Python methodology

The local nexi_observer is read-only; it does not replace the AI's use of many independent RDC terminal/Python REPL processes plus simultaneous SentinelX jobs. Correlate observed source/host/process metadata with actual job/PID and completed result receipts. Future agents may redesign the current Python workflow when a superior method is verified, without expanding this observer's permissions. Historical host/dashboard instructions referencing retired execution-v2 are not authority to resurrect it.
