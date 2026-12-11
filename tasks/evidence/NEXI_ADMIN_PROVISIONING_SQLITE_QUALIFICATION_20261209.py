#!/usr/bin/env python3
"""Qualify the built Admin operator CLI on an isolated synthetic SQLite database."""
from __future__ import annotations
import json, os, pathlib, pty, re, select, sqlite3, subprocess, tempfile, termios, time
ROOT = pathlib.Path("/home/mellonelay1999/workspaces/Nexi")
BACKEND = ROOT / "backend"
CLI = BACKEND / "dist/src/admin/admin-role-provisioning.main.js"
MIGRATOR = BACKEND / "scripts/nexi_sqlite_release_migrate.py"

def command(args, **kw):
    return subprocess.run(args, cwd=BACKEND, text=True, capture_output=True, check=True, **kw)

def main():
    assert CLI.is_file(), f"built CLI missing: {CLI}"
    run_id = f"admin-cli-qualification-{int(time.time())}"
    result = {"run_id":run_id,"source_sha":subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip(),
              "scope":"isolated synthetic SQLite only","steps":[]}
    with tempfile.TemporaryDirectory(prefix="nexi-admin-cli-") as td:
        dbpath = pathlib.Path(td)/"qualification.sqlite"
        db = sqlite3.connect(dbpath)
        db.execute("PRAGMA foreign_keys=ON")
        migration_paths=[]
        for p in (BACKEND/"prisma/migrations-d1").iterdir():
            if not p.name[:4].isdigit() or int(p.name[:4])>15: continue
            sql=p/"migration.sql" if p.is_dir() else p
            if sql.is_file(): migration_paths.append(sql)
        migration_paths.sort(key=lambda p:p.parent.name if p.name=="migration.sql" else p.name)
        assert len(migration_paths)==15, f"expected 15 base migrations, got {len(migration_paths)}"
        for p in migration_paths: db.executescript(p.read_text())
        db.execute('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
        for i,p in enumerate(migration_paths,1):
            name=p.parent.name if p.name=="migration.sql" else p.stem
            db.execute("INSERT OR IGNORE INTO d1_migrations(id,name) VALUES(?,?)",(i,name))
        db.commit(); db.close()
        # Use the repository's guarded additive migration path on this disposable DB.
        command(["python3",str(MIGRATOR),"--db",str(dbpath),"--apply","--acknowledge-quiesced-owner-waives-backup"])
        db=sqlite3.connect(dbpath); db.execute("PRAGMA foreign_keys=ON")
        db.execute('INSERT INTO "User"(id,userCode,email,role,updatedAt) VALUES(?,?,?,?,CURRENT_TIMESTAMP)',
                   ("synthetic-normal-admin",700001,"admin@nexitrading.app","ADMIN"))
        db.execute('INSERT INTO "AuthSession"(id,userId,surface,tokenFamilyId,refreshTokenHash,absoluteExpiresAt,idleExpiresAt) VALUES(?,?,?,?,?,?,?)',
                   ("synthetic-stale-session","synthetic-normal-admin","ADMIN","synthetic-family","synthetic-refresh-hash","2099-01-01","2099-01-01"))
        db.commit()
        schema_ok = {t: bool(db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",(t,)).fetchone())
                     for t in ("User","AuthSession","AdminRoleAssignment","AdminAuditLog","Wallet")}
        assert all(schema_ok.values()),schema_ok
        db.close()
        env=os.environ.copy(); env["NEXI_LOCAL_SQLITE_PATH"]=str(dbpath)
        inspected=command(["node",str(CLI),"inspect"],env=env)
        snap=json.loads(inspected.stdout)["accounts"]
        assert snap[0]["id"]=="synthetic-normal-admin" and snap[0]["assignedRole"] is None
        assert snap[1]["id"] is None
        result["steps"].append({"step":"built_cli_inspect_unmapped","exit":inspected.returncode,"normal_role":snap[0]["assignedRole"],"superadmin_exists":snap[1]["id"] is not None})
        # pty.fork gives the CLI a controlling terminal for its hidden credential prompt.
        pid,master=pty.fork()
        if pid==0:
            os.chdir(BACKEND)
            os.execvpe("node",["node",str(CLI),"reconcile"],env)
        attrs=termios.tcgetattr(master); attrs[3] &= ~(termios.ECHO|termios.ECHONL); termios.tcsetattr(master,termios.TCSANOW,attrs)
        transcript=bytearray(); secret=("SyntheticOnly-"+os.urandom(12).hex()).encode()
        prompts=[b"New Superadmin password",b"Confirm new Superadmin password"]
        for prompt in prompts:
            deadline=time.time()+60
            while prompt not in transcript and time.time()<deadline:
                ready,_,_=select.select([master],[],[],1)
                if ready:
                    try: transcript.extend(os.read(master,4096))
                    except OSError: break
            if prompt not in transcript:
                os.kill(pid,9); os.waitpid(pid,0)
                raise RuntimeError("built CLI did not reach expected hidden TTY prompt")
            os.write(master,secret+bytes([13]))
        deadline=time.time()+60
        status=None
        while time.time()<deadline:
            waited,status=os.waitpid(pid,os.WNOHANG)
            if waited==pid: break
            ready,_,_=select.select([master],[],[],1)
            if ready:
                try: transcript.extend(os.read(master,4096))
                except OSError: pass
        if status is None:
            os.kill(pid,9); os.waitpid(pid,0)
            raise RuntimeError("built CLI reconcile timed out")
        try:
            while True: transcript.extend(os.read(master,4096))
        except OSError: pass
        os.close(master)
        returncode=os.waitstatus_to_exitcode(status)
        output=transcript.decode("utf-8","replace")
        assert returncode==0, re.sub(r"(?i)syntheticonly-[a-f0-9]+","[redacted]",output)
        assert secret.decode() not in output
        # Final built CLI readback and independent synthetic DB assertions.
        verified=command(["node",str(CLI),"inspect"],env=env)
        final=json.loads(verified.stdout)["accounts"]
        assert [(x["email"],x["assignedRole"]) for x in final]==[
            ("admin@nexitrading.app","ADMIN"),("superadmin@nexitrading.app","SUPER_ADMIN")]
        db=sqlite3.connect(dbpath); db.row_factory=sqlite3.Row
        normal=db.execute('SELECT id,role,password FROM "User" WHERE email=?',("admin@nexitrading.app",)).fetchone()
        superadmin=db.execute('SELECT id,role,password FROM "User" WHERE email=?',("superadmin@nexitrading.app",)).fetchone()
        roles=list(db.execute('SELECT u.email,a.roleId FROM AdminRoleAssignment a JOIN "User" u ON u.id=a.userId ORDER BY u.email'))
        audit=list(db.execute('SELECT action,target,details FROM AdminAuditLog ORDER BY createdAt'))
        session=db.execute('SELECT revokedAt,revokeReason FROM AuthSession WHERE id=?',("synthetic-stale-session",)).fetchone()
        wallet=db.execute('SELECT balance,frozenBalance,balances FROM Wallet WHERE userId=?',(superadmin["id"],)).fetchone()
        assert normal["role"]=="ADMIN" and normal["password"] is None
        assert superadmin["role"]=="ADMIN" and superadmin["password"] and superadmin["password"]!=secret.decode()
        assert [(r["email"],r["roleId"]) for r in roles]==[("admin@nexitrading.app","ADMIN"),("superadmin@nexitrading.app","SUPER_ADMIN")]
        assert len(audit)==2 and all(r["action"]=="ADMIN_ROLE_RECONCILED" for r in audit)
        assert session["revokedAt"] and session["revokeReason"]=="ADMIN_ROLE_RECONCILIATION"
        assert wallet and wallet["balance"]=="0" and wallet["frozenBalance"]=="0"
        integrity=db.execute("PRAGMA integrity_check").fetchone()[0]
        assert integrity=="ok",integrity
        result["steps"].append({"step":"built_cli_reconcile_and_readback","exit":0,"roles":dict((r["email"],r["roleId"]) for r in roles),
            "audit_entries":len(audit),"stale_session_revoked":True,"synthetic_wallet_zero":True,"sqlite_integrity":integrity})
        db.close()
    receipt=ROOT/"tasks/evidence"/f"{run_id}.json"
    receipt.write_text(json.dumps(result,indent=2)+"\n")
    print(json.dumps({"run_id":run_id,"source_sha":result["source_sha"],"receipt":str(receipt.relative_to(ROOT)),
                      "steps":result["steps"]},indent=2))
if __name__=="__main__": main()
