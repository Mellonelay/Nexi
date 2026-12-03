# NEXI — SentinelX local structured API

Verified 2026-12-03. This is an **optional, bounded read-only observer**, not a new orchestration controller, REST listener, shell bridge, deployment service, or independent AI Code Mode runtime.

## Current verified state

- SentinelX host: `host_0fe8118651e962b9`, agent `0.23.60`, outbound WebSocket to Hub.
- Active policy: `/etc/sentinelx/config.yaml`.
- Endpoint: `nexi_observer`, `transport: stdio`, `protocol: jsonrpc`, `handshake: none`.
- Executable: `/usr/bin/python3`; fixed argument `/opt/nexi-local-observer/observer.py`. Root owns this adapter and directory; both are non-group-writable.
- Execution identity: `run_as: mellonelay1999`. No `run_as` environment-variable bridge, Docker group, network listener or generic command/filename argument is exposed.
- Compatibility gate: `nexi.version` returns protocol `1`; configured `accept.exact: 1`. The real adapter rejects unknown methods and nonempty parameters.
- Actions: `source_state` (HEAD/branch/tracked dirty state), `tool_state` (presence of 15 fixed native engineering CLI paths), `receipts` (up to five bounded execution summaries).
- All three actions were invoked through `sentinel_local_api call` after restarting the agent and returned successful structured results.
- File-source proof, semantic tool correctness, runtime product verification and release state are **not** implied by these summaries.

## Normal usage

Use the existing SentinelX connector:
1. `sentinel_local_api(operation="list", host_id="host_0fe8118651e962b9")`
2. `sentinel_local_api(operation="describe", endpoint="nexi_observer", host_id="host_0fe8118651e962b9")`
3. `sentinel_local_api(operation="call", endpoint="nexi_observer", action="source_state", params={}, host_id="host_0fe8118651e962b9")`

Select `tool_state` or `receipts` as needed. No additional API key is needed for the local_api connector. This is more useful for small structured data than invoking many text-oriented shell commands. For Knowledge/Graphify/Fallow/CodeScene queries, continue using the existing MCPC sessions and `vm_exec.py` evidence cache. For autonomous task-specific source execution, use `assignment_tools.py` / `execution_package.py` under current owner authority.

## Security and recovery

`local_apis` is opt-in. The active configuration declares **exactly three allowlisted read-only actions** for `nexi_observer`. It does not allow arbitrarily named JSON-RPC methods or arbitrary paths, shell commands, file mutations, database transactions, service control or model/tool plugins.

Backup files, taken before each config edit:
- `/etc/sentinelx/config.yaml.bak.nexi-local-api-20261203` — before enabling local API.
- `/etc/sentinelx/config.yaml.bak.nexi-local-api-pathfix-20261203` — before placing the script in the dedicated traversable root-owned directory.

A SentinelX service restart intentionally closes its current WebSocket; verify that `sentinel_ping` reconnects, then `local_api list`, `describe` and a narrow `call`. Never blindly retry an ambiguous state-mutating call. For rollback, compare the **current** policy to the backup and remove only the `nexi_observer` block if subsequent legitimate configuration changes exist. Validate YAML and the installed SentinelX Policy parser before any restart; a wholesale backup restore can discard newer legitimate changes. Do not delete the observer or restart the agent while it serves another active task.

The systemd agent currently runs as root and reports `exec_mode: unrestricted` and `exec_strict: false`. These existing broad privileges were **not changed** by the local API setup. Assess them separately before expanding access. Do not expose Docker socket access or a general `tools/call` MCP passthrough through local_apis without an explicit, security-reviewed purpose.

## Hub REST is separate

Hub REST at `https://mcp.sentinelx.app/v1` already supports scoped-duration bearer keys through `sentinel_request_api_key`. The available key-minting interface currently does not offer a read-only mode. Keys are privileged, short-lived and must not be committed, printed into logs, or persisted in repo files. `POST /v1/op` is a network client to the hub; `sentinel_local_api` is a separately configured structured endpoint on the host.

AI **Code Mode** (agent-generated programmatic tool calling) is not the same as **Codemod** (source transformations with its Butterflow-derived workflow runner). This observer adds a small structured source of host data; it does not itself provide a fully supported model-host `run_code` bridge.

## Expanding local APIs responsibly

No further setup is required for the three current actions. For any additional endpoint: identify the concrete structured service and version, its socket or stdio command, exact read/write action names, expected authentication/UID, data sensitivity, output limits, and what capability is missing from native MCPC or SentinelX. Test that endpoint directly, add only necessary actions with a compatibility gate, then reload SentinelX and verify. Do not create duplicate controllers simply to populate a large endpoint catalog.
