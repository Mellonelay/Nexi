#!/usr/bin/env python3
"""Capture CI lint and dependency audit evidence without concealing existing findings."""
import json
import os
from pathlib import Path
import subprocess
import sys

surface = sys.argv[1]
if surface not in ("backend", "frontend", "Admin"):
    raise SystemExit("unknown application surface")
root = Path(os.environ["GITHUB_WORKSPACE"]) / surface
out = Path(os.environ["RUNNER_TEMP"]) / ("nexi-quality-" + surface)
out.mkdir(parents=True, exist_ok=True)
results = []

def run(name, command, kind):
    report = out / (name + ".json")
    error_log = out / (name + ".stderr.log")
    with report.open("w") as stdout, error_log.open("w") as stderr:
        completed = subprocess.run(command, cwd=root, stdout=stdout, stderr=stderr, timeout=180)
    try:
        data = json.loads(report.read_text())
    except (ValueError, OSError):
        data = None
    if kind == "lint":
        valid = isinstance(data, list) and completed.returncode in (0, 1)
        findings = sum(x.get("errorCount", 0) + x.get("warningCount", 0) for x in data) if valid else None
    else:
        valid = isinstance(data, dict) and "error" not in data and isinstance(data.get("metadata", {}).get("vulnerabilities"), dict) and completed.returncode in (0, 1)
        findings = data["metadata"]["vulnerabilities"] if valid else None
    state = "TOOL_ERROR" if not valid else ("FINDINGS" if completed.returncode else "REPORT_GENERATED")
    results.append({"check": name, "state": state, "exit_code": completed.returncode, "findings": findings})
    print(f"{surface}/{name}: {state} {findings}", flush=True)

if surface == "backend":
    # Existing Backend lint command auto-fixes source and has no checked-in ESLint configuration.
    # Do not execute that mutating command or misreport a successful lint run.
    results.append({"check": "lint", "state": "NOT_CONFIGURED", "reason": "Backend has no checked-in ESLint config; existing lint script uses --fix"})
else:
    run("lint", ["node_modules/.bin/eslint", ".", "--format", "json"], "lint")

manager = "pnpm" if surface == "Admin" else "npm"
run("dependency-audit", [manager, "audit", "--json"], "audit")
run("production-dependency-audit", [manager, "audit", "--json", "--prod" if manager == "pnpm" else "--omit=dev"], "audit")

(out / "summary.json").write_text(json.dumps({"surface": surface, "policy": "advisory baseline; findings require separate applicability review", "checks": results}, indent=2) + "\n")
with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
    summary.write("### " + surface + " quality baseline (advisory)\n\n")
    for result in results:
        summary.write("- " + result["check"] + ": " + result["state"] + " — " + str(result.get("findings", result.get("reason", ""))) + "\n")
        if result["state"] in ("TOOL_ERROR", "NOT_CONFIGURED", "FINDINGS"):
            print("::warning::" + surface + " " + result["check"] + ": " + result["state"])
# Findings are not silently treated as a passed security or lint gate.
# A malformed report or tool failure remains an explicit CI failure.
raise SystemExit(1 if any(r["state"] == "TOOL_ERROR" for r in results) else 0)
