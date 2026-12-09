#!/usr/bin/env python3
"""Task-specific NEXI Admin source-closure and release-preflight workload.

Runs bounded, independent Graphify, Fallow, Git, GitHub, and host preflight
reads concurrently. It does not alter source, Git refs, services, roles, or data.
"""
from __future__ import annotations
import asyncio, hashlib, json, os, sys, time
from pathlib import Path
ROOT = Path("/home/mellonelay1999/workspaces/Nexi")
GRAPH = Path("/srv/nexi/graph-enrichment/dev/graphify-out/graph.json")
GRAPHIFY = "/home/mellonelay1999/.local/bin/graphify"
RUN_ID = f"admin-release-{int(time.time())}"
RESULTS = {"run_id": RUN_ID, "scope": "Admin authorization source closure and read-only release preflight", "lanes": {}}

async def run(name: str, argv: list[str], cwd: Path = ROOT, timeout: int = 180) -> dict:
    started = time.monotonic()
    try:
        proc = await asyncio.create_subprocess_exec(*argv, cwd=str(cwd), stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT)
        out, _ = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        return {"name": name, "argv": argv, "cwd": str(cwd), "rc": proc.returncode,
                "seconds": round(time.monotonic()-started, 3), "output": out.decode("utf-8","replace")[-10000:]}
    except Exception as exc:
        return {"name": name, "argv": argv, "cwd": str(cwd), "seconds": round(time.monotonic()-started,3), "error":repr(exc)}

async def graph_lane() -> dict:
    lane = {"graph_path": str(GRAPH), "graph_sha256": hashlib.sha256(GRAPH.read_bytes()).hexdigest() if GRAPH.is_file() else None}
    query = await run("DEV Graphify Admin role query", [GRAPHIFY,"query",
        "AdminRoleProvisioningService persisted role assignment audit session revocation AdminPermissionGuard",
        "--graph",str(GRAPH),"--budget","1200","--depth","2"], timeout=90)
    lane["query"] = query
    symbols = []
    for line in query.get("output","").splitlines():
        if line.startswith("NODE ") and " [src=" in line:
            symbols.append(line[5:line.index(" [src=")].strip())
    symbols = list(dict.fromkeys(symbols))
    lane["returned_symbols"] = symbols[:12]
    if any("AdminRoleProvisioningService" in symbol for symbol in symbols):
        lane["explain"] = await run("DEV Graphify exact provisioning owner",
            [GRAPHIFY,"explain","AdminRoleProvisioningService","--graph",str(GRAPH)],timeout=60)
        lane["affected"] = await run("DEV Graphify provisioning impact",
            [GRAPHIFY,"affected","AdminRoleProvisioningService","--depth","2","--graph",str(GRAPH)],timeout=60)
        lane["path"] = await run("DEV Graphify writer to permission reader",
            [GRAPHIFY,"path","AdminRoleProvisioningService","AdminService.getAdminIdentity","--graph",str(GRAPH)],timeout=60)
    else:
        lane["followups_skipped"] = "The query did not return the exact provisioning class; source remains authoritative."
    return lane

async def fallow_lane() -> dict:
    guard, inspect = await asyncio.gather(
        run("Fallow guard provisioning owner",["fallow","guard","backend/src/admin/admin-role-provisioning.service.ts","--format","json"],timeout=180),
        run("Fallow inspect provisioning owner",["fallow","inspect","--file","backend/src/admin/admin-role-provisioning.service.ts","--format","json"],timeout=180))
    return {"guard":guard,"inspect":inspect,"target":"canonical Admin provisioning source","working_directory":str(ROOT)}

async def source_lane() -> dict:
    backend = ROOT / "backend"
    checks = await asyncio.gather(
        run("Canonical source HEAD",["git","rev-parse","HEAD"]),
        run("Canonical source status",["git","status","--short","--branch"]),
        run("Tracked whitespace check",["git","diff","--check"]),
        run("Focused Admin provisioning tests",["bash","-lc","NODE_OPTIONS=--experimental-vm-modules npm exec -- jest --runInBand ../tests/backend/admin/admin-role-provisioning.spec.ts"],cwd=backend,timeout=240),
        run("GitHub main SHA",["gh","api","repos/Mellonelay/Nexi/commits/main","--jq",".sha"],timeout=45),
        run("Latest GitHub workflow runs",["gh","run","list","--limit","12","--json","databaseId,workflowName,headSha,status,conclusion,createdAt,url"],timeout=45))
    files = ["backend/src/admin/admin-role-provisioning.service.ts",
             "backend/src/admin/admin-role-provisioning.module.ts",
             "backend/src/admin/admin-role-provisioning.main.ts",
             "tests/backend/admin/admin-role-provisioning.spec.ts"]
    hashes = {rel: hashlib.sha256((ROOT/rel).read_bytes()).hexdigest() for rel in files}
    return {"state_reads":checks,"new_source_sha256":hashes,
            "hosted_gate":"Must run on the final committed candidate; existing hosted CI applies only to unchanged source."}

async def runtime_preflight_lane() -> dict:
    return await run("Runtime and traffic read-only preflight",["bash","-lc",
        "printf 'services\\n'; systemctl is-active nexi-api nexi-admin nexi-public nginx nexi-graphify-dev-watch.service; "
        "printf 'roots\\n'; readlink -f /srv/nexi/backend /srv/nexi/admin/current /srv/nexi/public/current; "
        "printf 'disk\\n'; df -Pk /srv/nexi /var/lib/nexi; "
        "printf 'maintenance-config\\n'; rg -n 'maintenance|return 503' /etc/nginx/conf.d/nexi-staging.conf /etc/nginx/conf.d/nexi-api.conf || true; "
        "printf 'sqlite-size\\n'; stat -c '%s %n' /var/lib/nexi/sqlite/nexi-staging.sqlite /var/lib/nexi/sqlite/nexi-staging.sqlite-wal; "
        "printf 'rollback-dirs\\n'; find /srv/nexi -maxdepth 3 -type d -iname '*rollback*' -print"],timeout=60)

async def main() -> None:
    EVIDENCE = ROOT/"tasks/evidence"
    sys.path.insert(0,"/opt/nexi-local-observer")
    import unified_observer
    assignment="nexi-source-closure-20261209"
    revision="owner-task-20261209-admin-release"
    attempt="A1"
    RESULTS["observer_start"]=unified_observer.emit("operation",assignment_id=assignment,
        authority_revision=revision,operation_id=RUN_ID,attempt_id=attempt,role="verification",
        status="started",workstream_id="admin-release",
        evidence_ref="tasks/evidence/NEXI_ADAPTIVE_SOURCE_CLOSURE_20261209.py")
    lanes=await asyncio.gather(graph_lane(),fallow_lane(),source_lane(),runtime_preflight_lane(),return_exceptions=True)
    for name,value in zip(("graphify","fallow","source","runtime"),lanes):
        RESULTS["lanes"][name]={"error":repr(value)} if isinstance(value,BaseException) else value
    EVIDENCE.mkdir(parents=True,exist_ok=True)
    out=EVIDENCE/f"NEXI_ADAPTIVE_SOURCE_CLOSURE_{RUN_ID}.json"
    out.write_text(json.dumps(RESULTS,indent=2,ensure_ascii=False))
    RESULTS["receipt"]=str(out.relative_to(ROOT))
    RESULTS["observer_finish"]=unified_observer.emit("operation",assignment_id=assignment,
        authority_revision=revision,operation_id=RUN_ID,attempt_id=attempt,role="verification",
        status="incomplete",workstream_id="admin-release",evidence_ref=RESULTS["receipt"])
    out.write_text(json.dumps(RESULTS,indent=2,ensure_ascii=False))
    watch="/usr/local/bin/nexi-watch"
    if Path(watch).is_file():
        p=await run("Unified Observer assignment readback",[watch,"--json","--assignment",assignment],timeout=30)
        RESULTS["observer_readback"]=p
        out.write_text(json.dumps(RESULTS,indent=2,ensure_ascii=False))
    print(json.dumps({"run_id":RUN_ID,"receipt":str(out),"lanes":{
        key:{name:value.get("rc") for name,value in lane.items() if isinstance(value,dict) and "rc" in value}
        for key,lane in RESULTS["lanes"].items() if isinstance(lane,dict)
    }},indent=2))

if __name__=="__main__":
    asyncio.run(main())
