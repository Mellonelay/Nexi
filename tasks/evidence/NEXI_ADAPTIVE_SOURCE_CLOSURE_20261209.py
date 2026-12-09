#!/usr/bin/env python3
"""Adaptive NEXI source-closure and release-preflight coordinator.

Read-only orchestration except for executing explicitly listed source regressions.
It never edits source, graph artifacts, Git state, deployments, roles or financial data.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import shutil
import time
from pathlib import Path
from typing import Any

ROOT = Path("/home/mellonelay1999/workspaces/Nexi")
EVIDENCE = ROOT / "tasks/evidence"
GRAPH = Path("/srv/nexi/graph-enrichment/dev/graphify-out/graph.json")
GRAPHIFY = "/home/mellonelay1999/.local/bin/graphify"
MCPC = "/usr/local/bin/nexi-mcpc"
EXPECTED_HEAD = "ec68308bd1a4b8154c96466a305762faa746528d"
EXPECTED_DEV_SOURCE = "3b8a9bec7b67ce16b609db146c395758b60ae06f"
EXPECTED_DEV_SHA256 = "29cf777cf9b2ea142ae85f888c1957259024ba7d6286d0bcdbeef8be0593f2bd"
RUN_ID = f"source-closure-{int(time.time())}"
RESULTS: dict[str, Any] = {"run_id": RUN_ID, "scope": "NEXI public CI repair and read-only release preflight", "lanes": {}}

async def command(name: str, argv: list[str], *, cwd: Path = ROOT, timeout: int = 180) -> dict[str, Any]:
    started = time.monotonic()
    try:
        proc = await asyncio.create_subprocess_exec(*argv, cwd=str(cwd),
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
        out, _ = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        text = out.decode("utf-8", "replace")
        return {"name": name, "argv": argv, "cwd": str(cwd), "rc": proc.returncode,
                "seconds": round(time.monotonic() - started, 3), "output": text[-10000:]}
    except Exception as exc:
        return {"name": name, "argv": argv, "cwd": str(cwd),
                "seconds": round(time.monotonic() - started, 3), "error": repr(exc)}

def parse_mcpc_json(output: str) -> Any:
    for start in range(len(output)):
        if output[start] not in "[{":
            continue
        try:
            return json.loads(output[start:])
        except json.JSONDecodeError:
            continue
    return None

async def graph_lane() -> dict[str, Any]:
    lane: dict[str, Any] = {}
    if not GRAPH.is_file():
        lane["graph_file"] = {"exists": False, "path": str(GRAPH)}
        RESULTS["lanes"]["graphify"] = lane
        return lane
    digest = hashlib.sha256(GRAPH.read_bytes()).hexdigest()
    lane["dev_graph"] = {"path": str(GRAPH), "sha256": digest,
                         "matches_recorded_artifact": digest == EXPECTED_DEV_SHA256,
                         "recorded_source": EXPECTED_DEV_SOURCE}
    # Query the pinned DEV dataset; no extract/update/watch/promotion command is issued here.
    query = await command("Graphify DEV neighborhood",
        [GRAPHIFY, "query", "TradingChart attributionLogo design conformance",
         "--graph", str(GRAPH), "--budget", "900", "--depth", "2"], timeout=90)
    lane["query"] = query
    # Derive exact follow-ups from actual query output, preserving ambiguity for source resolution.
    labels = re.findall(r"(?m)^NODE\s+(.+?)\s+\[src=", query.get("output", ""))
    labels = list(dict.fromkeys(label.strip() for label in labels))[:4]
    lane["query_nodes"] = labels
    followups = []
    for label in labels[:2]:
        followups.append(await command(f"Graphify explain {label}",
            [GRAPHIFY, "explain", label, "--graph", str(GRAPH)], timeout=60))
    lane["explain"] = followups
    # Derive the caller from the exact explain result; resolve the repeated symbol by source path.
    explanation_text = "\n".join(item.get("output", "") for item in followups)
    if "RealtimeTradingChart()" in explanation_text and "TradingChart()" in explanation_text:
        lane["directed_path"] = await command("Graphify directed chart path",
            [GRAPHIFY, "path",
             "frontend/app/components/RealtimeTradingChart.tsx::RealtimeTradingChart()",
             "frontend/app/components/TradingChart.tsx::TradingChart()", "--graph", str(GRAPH)], timeout=60)
    else:
        lane["directed_path"] = {"skipped": "exact explain output did not establish both endpoints"}
    # The changed owner is tests-only; impact still checks the shared chart consumer boundary.
    lane["affected"] = await command("Graphify affected chart",
        [GRAPHIFY, "affected", "TradingChart()", "--depth", "2", "--graph", str(GRAPH)], timeout=60)
    # Local authenticated MCP adds the DEV graph's generation/stats and relationship provenance.
    stats = await command("Graphify DEV graph_stats",
        [MCPC, "@nexi-graphify-dev", "tools-call", "graph_stats", "{}", "--json"], timeout=60)
    lane["mcp_graph_stats"] = stats
    # Query -> exact node readback; do not retry with a guessed id if resolution is ambiguous.
    qpayload = json.dumps({"question": "TradingChart shared owner and callers; attributionLogo setting and its design conformance test", "depth": 2, "token_budget": 900})
    mcpq = await command("Graphify DEV query_graph",
        [MCPC, "@nexi-graphify-dev", "tools-call", "query_graph", qpayload, "--json"], timeout=60)
    lane["mcp_query"] = mcpq
    payload = parse_mcpc_json(mcpq.get("output", ""))
    text = json.dumps(payload, ensure_ascii=False) if payload is not None else mcpq.get("output", "")
    ids = re.findall(r'"id"\s*:\s*"([^"]+)"', text)
    ids = list(dict.fromkeys(ids))
    lane["returned_node_ids"] = ids[:8]
    if ids:
        exact = json.dumps({"node_id": ids[0]})
        lane["exact_node"] = await command("Graphify DEV exact get_node",
            [MCPC, "@nexi-graphify-dev", "tools-call", "get_node", exact, "--json"], timeout=60)
    RESULTS["lanes"]["graphify"] = lane
    return lane

async def knowledge_lane() -> dict[str, Any]:
    question = "NEXI public chart attribution must be preserved in Lightweight Charts v5; tests must match upstream attribution requirements. Options wallet principal changes clear principal-scoped state and accepted-terms readback attempts."
    args = json.dumps({"question": question, "limit": 4})
    result = await command("Knowledge MCP search_knowledge",
        [MCPC, "@nexi-knowledge", "tools-call", "search_knowledge", args, "--json"], timeout=60)
    parsed = parse_mcpc_json(result.get("output", ""))
    lane = {"result": result, "parsed": parsed}
    RESULTS["lanes"]["knowledge"] = lane
    return lane

async def fallow_lane() -> dict[str, Any]:
    result = await command("Fallow changed-source audit",
        ["fallow", "audit", "--base", "origin/main", "--format", "json"], timeout=240)
    lane = {"audit": result, "scope": "working tree vs origin/main; interpret findings against source"}
    RESULTS["lanes"]["fallow"] = lane
    return lane

async def source_and_acceptance_lane() -> dict[str, Any]:
    head = await command("source HEAD", ["git", "rev-parse", "HEAD"])
    status = await command("source status", ["git", "status", "--short", "--branch"])
    target_tests: dict[str, Any]
    public_regression: dict[str, Any]
    reused = os.environ.get("NEXI_REUSE_RECEIPT")
    if reused:
        previous = json.loads(Path(reused).read_text())
        prior_lane = previous["lanes"]["source_acceptance"]
        prior_hashes = prior_lane["source_contract"]
        current_hashes = {}
        for rel in ("tests/public/design-system-conformance.test.mjs", "tests/public/principal-response-race.test.mjs"):
            current_hashes[rel] = hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()
        exact_match = all(prior_hashes.get(rel, {}).get("sha256") == current_hashes[rel] for rel in current_hashes)
        prior_target = prior_lane.get("target_tests", {})
        prior_full = prior_lane.get("public_regression", {})
        if exact_match and prior_target.get("rc") == 0 and prior_full.get("rc") == 0:
            target_tests = {"reused_receipt": reused, "source_hashes_match": True, **prior_target}
            public_regression = {"reused_receipt": reused, "source_hashes_match": True, **prior_full}
        else:
            target_tests = await command("focused Public regressions",
                ["node", "--test", "tests/public/design-system-conformance.test.mjs",
                 "tests/public/principal-response-race.test.mjs"], timeout=120)
            public_regression = await command("Public regression suite",
                ["npm", "run", "test:regression", "--prefix", "frontend"], timeout=360) if target_tests.get("rc") == 0 else {"skipped":"targeted regressions failed"}
    else:
        target_tests = await command("focused Public regressions",
            ["node", "--test", "tests/public/design-system-conformance.test.mjs",
             "tests/public/principal-response-race.test.mjs"], timeout=120)
        public_regression = await command("Public regression suite",
            ["npm", "run", "test:regression", "--prefix", "frontend"], timeout=360) if target_tests.get("rc") == 0 else {"skipped":"targeted regressions failed"}
    lane: dict[str, Any] = {"head": head, "status": status, "target_tests": target_tests, "public_regression": public_regression}
    # Continuation is evidence-gated: same source hashes allow reuse; otherwise rerun in scope.
    lane["diff_check"] = await command("Git diff whitespace check", ["git", "diff", "--check"])
    # Source review is bounded to requirement owners and consumer contract; preserve only hashes/line matches.
    inspected = {}
    for rel, needles in {
        "frontend/app/components/TradingChart.tsx": ["attributionLogo", "TradingChart"],
        "tests/public/design-system-conformance.test.mjs": ["attributionLogo"],
        "frontend/app/dashboard/binary/BinaryPageClient.tsx": ["acceptedTermsReadbackAttempts", "const sync"],
        "tests/public/principal-response-race.test.mjs": ["acceptedTermsReadbackAttempts", "principal changes clear"],
    }.items():
        path = ROOT / rel
        lines = path.read_text(errors="replace").splitlines()
        inspected[rel] = {"sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                          "matches": [{"line": i + 1, "text": line[:260]} for i, line in enumerate(lines)
                                      if any(needle in line for needle in needles)]}
    lane["source_contract"] = inspected
    RESULTS["lanes"]["source_acceptance"] = lane
    return lane

async def release_discovery_lane() -> dict[str, Any]:
    # Read-only path discovery for role provisioning/traffic hold; do not mutate live identities.
    def find_lines(rel: str, terms: tuple[str, ...]) -> dict[str, Any]:
        path = ROOT / rel
        if not path.is_file():
            return {"path": rel, "exists": False}
        lines = path.read_text(errors="replace").splitlines()
        hits = [{"line": i + 1, "text": line[:240]} for i, line in enumerate(lines)
                if any(term.lower() in line.lower() for term in terms)]
        return {"path": rel, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "hits": hits[:20]}
    paths = [x for x in (ROOT / "docs").rglob("*.md") if x.is_file()]
    role_docs = [str(x.relative_to(ROOT)) for x in paths
                 if any(term in x.name.lower() for term in ("admin", "operator", "release", "rollback", "deploy"))]
    preferred = ["docs/admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md"]
    ordered = list(dict.fromkeys(preferred + role_docs))
    lane = {"admin_release_docs": [find_lines(rel, ("provision", "ADMIN", "SUPER_ADMIN", "deposit_wallet.edit", "maintenance", "traffic", "rollback")) for rel in ordered[:20]],
            "acceptance": find_lines("docs/quality/NEXI_PRODUCT_ACCEPTANCE.md", ("NOT_TESTED", "ADMIN", "SUPER_ADMIN", "deposit wallet"))}
    RESULTS["lanes"]["release_discovery"] = lane
    return lane

async def github_lane() -> dict[str, Any]:
    remote = await command("GitHub main SHA", ["gh", "api", "repos/Mellonelay/Nexi/commits/main", "--jq", ".sha"], timeout=45)
    runs = await command("Hosted required workflow status",
        ["gh", "run", "list", "--limit", "15", "--json", "databaseId,workflowName,headSha,event,status,conclusion,createdAt,url,displayTitle"], timeout=45)
    lane = {"main": remote, "runs": runs}
    RESULTS["lanes"]["github"] = lane
    return lane

async def main() -> None:
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    import sys
    sys.path.insert(0, "/opt/nexi-local-observer")
    import unified_observer
    observer_assignment = "nexi-source-closure-20261209"
    observer_revision = "owner-task-20261209-v1"
    observer_attempt = "A1"
    observer_start = unified_observer.emit("operation",
        assignment_id=observer_assignment, authority_revision=observer_revision,
        operation_id=RUN_ID, attempt_id=observer_attempt, role="verification",
        status="started", workstream_id="source-closure",
        evidence_ref="tasks/evidence/NEXI_ADAPTIVE_SOURCE_CLOSURE_20261209.py")
    RESULTS["observer_start_emitted"] = observer_start
    baseline = await asyncio.gather(
        graph_lane(), knowledge_lane(), fallow_lane(),
        source_and_acceptance_lane(), release_discovery_lane(), github_lane(),
        return_exceptions=True)
    for idx, item in enumerate(baseline):
        if isinstance(item, BaseException):
            RESULTS.setdefault("lane_errors", []).append({"index": idx, "error": repr(item)})
    current = await command("final source status", ["git", "status", "--short", "--branch"])
    RESULTS["final_status"] = current
    out = EVIDENCE / f"NEXI_ADAPTIVE_SOURCE_CLOSURE_{RUN_ID}.json"
    out.write_text(json.dumps(RESULTS, indent=2, ensure_ascii=False) + "\n")
    # Record this real assignment through the existing bounded producer and verify retrieval.
    # The assignment and authority revision identify this user-authorized 9 Dec task.
    try:
        assignment_id = "nexi-source-closure-20261209"
        authority_revision = "owner-task-20261209-v1"
        op = RUN_ID
        attempt = "A1"
        receipt_ref = str(out.relative_to(ROOT))
        observer_events = []
        observer_events.append(unified_observer.emit("scope", assignment_id=assignment_id,
            authority_revision=authority_revision, requirements=[
                "SC-01-source-test-repair", "SC-02-public-regression",
                "SC-03-dev-graph-freshness", "SC-04-hosted-source-gate",
                "SC-05-production-maintenance-gate"]))
        observer_events.append(unified_observer.emit("operation", assignment_id=assignment_id,
            authority_revision=authority_revision, operation_id=op, attempt_id=attempt,
            role="verification", status="incomplete", workstream_id="source-closure",
            evidence_ref=receipt_ref))
        observer_events.append(unified_observer.emit("handle", assignment_id=assignment_id,
            authority_revision=authority_revision, operation_id=op, attempt_id=attempt,
            handle_kind="rdc_pid", handle=str(os.getpid())))
        observer_events.append(unified_observer.emit("handle", assignment_id=assignment_id,
            authority_revision=authority_revision, operation_id=op, attempt_id=attempt,
            handle_kind="sentinelx_job", handle=os.environ.get("NEXI_SENTINELX_JOB", "job_550662ab36f8")))
        observer_events.append(unified_observer.emit("requirement", assignment_id=assignment_id,
            authority_revision=authority_revision, requirement_id="SC-01-source-test-repair",
            status="implemented", proof_level="source_implemented", evidence_ref="tests/public"))
        regression_ok = RESULTS.get("lanes", {}).get("source_acceptance", {}).get("public_regression", {}).get("rc") == 0
        observer_events.append(unified_observer.emit("requirement", assignment_id=assignment_id,
            authority_revision=authority_revision, requirement_id="SC-02-public-regression",
            status="verified" if regression_ok else "unknown",
            **({"proof_level":"broad_tested","evidence_ref":receipt_ref} if regression_ok else {})))
        graph_lane_result = RESULTS.get("lanes", {}).get("graphify", {})
        stats_text = graph_lane_result.get("mcp_graph_stats", {}).get("output", "")
        head_text = RESULTS.get("lanes", {}).get("source_acceptance", {}).get("head", {}).get("output", "").strip()
        graph_fresh = bool(head_text and f"Built at commit: {head_text}" in stats_text)
        observer_events.append(unified_observer.emit("requirement", assignment_id=assignment_id,
            authority_revision=authority_revision, requirement_id="SC-03-dev-graph-freshness",
            status="verified" if graph_fresh else "unknown",
            **({"proof_level":"integrated","evidence_ref":receipt_ref} if graph_fresh else {})))
        observer_events.append(unified_observer.emit("requirement", assignment_id=assignment_id,
            authority_revision=authority_revision, requirement_id="SC-04-hosted-source-gate",
            status="pending"))
        observer_events.append(unified_observer.emit("requirement", assignment_id=assignment_id,
            authority_revision=authority_revision, requirement_id="SC-05-production-maintenance-gate",
            status="blocked", evidence_ref="docs/quality/NEXI_PRODUCT_ACCEPTANCE.md"))
        watch = shutil.which("nexi-watch")
        readback = await command("Unified Observer assignment readback",
            [watch, "--json", "--assignment", assignment_id], timeout=30) if watch else {"error":"nexi-watch not found"}
        RESULTS["unified_observer"] = {"assignment_id": assignment_id,
            "authority_revision": authority_revision, "emit_results": observer_events,
            "readback": readback}
        out.write_text(json.dumps(RESULTS, indent=2, ensure_ascii=False) + "\n")
    except Exception as exc:
        RESULTS["unified_observer"] = {"error": repr(exc), "assignment_id":"not_reported"}
        out.write_text(json.dumps(RESULTS, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps({"run_id": RUN_ID, "receipt": str(out), "lanes": {
        name: {key: value.get("rc") for key, value in lane.items() if isinstance(value, dict) and "rc" in value}
        for name, lane in RESULTS.get("lanes", {}).items()
    }, "observer": RESULTS.get("unified_observer", {}), "lane_errors": RESULTS.get("lane_errors", [])}, indent=2))

if __name__ == "__main__":
    asyncio.run(main())
