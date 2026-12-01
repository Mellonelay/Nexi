import Database from "better-sqlite3";
import { D1FinancialCommandGateway } from "../../src/d1/d1-financial-command.gateway";

describe("Admin governed role assignment, audit and session fencing", () => {
  let db: Database.Database;
  let gateway: D1FinancialCommandGateway;

  beforeEach(() => {
    db = new Database(":memory:");
    db.exec(`
      CREATE TABLE "User" ("id" TEXT PRIMARY KEY, "role" TEXT NOT NULL);
      CREATE TABLE "AdminRoleAssignment" (
        "id" TEXT PRIMARY KEY, "userId" TEXT UNIQUE NOT NULL, "roleId" TEXT NOT NULL,
        "assignedBy" TEXT, "createdAt" TEXT NOT NULL, "updatedAt" TEXT NOT NULL
      );
      CREATE TABLE "AuthSession" (
        "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "surface" TEXT NOT NULL,
        "revokedAt" TEXT, "revokeReason" TEXT
      );
      CREATE TABLE "AdminAuditLog" (
        "id" TEXT PRIMARY KEY, "adminId" TEXT NOT NULL, "action" TEXT NOT NULL,
        "target" TEXT, "details" TEXT, "createdAt" TEXT NOT NULL
      );
      INSERT INTO "User" VALUES ('actor','ADMIN'),('target','ADMIN'),('other','ADMIN');
      INSERT INTO "AdminRoleAssignment" VALUES
        ('ar','actor','super_admin',NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
        ('tr','target','market_operator',NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
        ('or','other','readonly_operator',NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
      INSERT INTO "AuthSession" VALUES
        ('target-admin','target','ADMIN',NULL,NULL),
        ('target-public','target','PUBLIC',NULL,NULL);
    `);
    const bridge = {
      isEnabled: () => true,
      select: async (sql: string, params: unknown[] = []) => ({
        results: db.prepare(sql).all(...params),
      }),
      batchGuardedByFirstRow: async (statements: Array<{ sql: string; params: unknown[] }>) =>
        db.transaction(() => {
          const result: Array<{ success: boolean; results: unknown[]; meta: { changes: number } }> = [];
          for (const [index, item] of statements.entries()) {
            const stmt = db.prepare(item.sql);
            if (stmt.reader) {
              const rows = stmt.all(...item.params);
              result.push({ success: true, results: rows, meta: { changes: rows.length } });
              if (index === 0 && rows.length !== 1) return { results: [result[0]] };
            } else {
              const changes = db.prepare(item.sql).run(...item.params).changes;
              result.push({ success: true, results: [], meta: { changes } });
            }
          }
          return { results: result };
        }).immediate(),
    };
    gateway = new D1FinancialCommandGateway(bridge as any);
  });

  afterEach(() => {
    db.close();
    gateway = undefined as unknown as D1FinancialCommandGateway;
    db = undefined as unknown as Database.Database;
  });

  const command = (key = "role-change-abc") => ({
    userId: "target", roleId: "finance_operator", expectedRoleId: "market_operator",
    adminId: "actor", reason: "Authorized operator role reassignment",
    idempotencyKey: key,
  });

  it("updates a role atomically with its audit and revokes only Admin sessions", async () => {
    const result = await gateway.changeAdminRoleGoverned(command());
    expect(result).toEqual({ ok: true, auditId: expect.any(String), replayed: false });
    expect(db.prepare('SELECT "roleId" FROM "AdminRoleAssignment" WHERE "userId"=?').get("target"))
      .toEqual({ roleId: "finance_operator" });
    expect(db.prepare('SELECT "revokedAt" FROM "AuthSession" WHERE "id"=?').get("target-admin"))
      .toMatchObject({ revokedAt: expect.any(String) });
    expect(db.prepare('SELECT "revokedAt" FROM "AuthSession" WHERE "id"=?').get("target-public"))
      .toEqual({ revokedAt: null });
    expect(db.prepare('SELECT "action","target" FROM "AdminAuditLog"').all())
      .toEqual([{ action: "ADMIN_ROLE_CHANGED", target: "target" }]);
    await expect(gateway.changeAdminRoleGoverned(command())).resolves.toEqual({
      ...result, replayed: true,
    });
    await expect(gateway.changeAdminRoleGoverned({ ...command(), roleId: "support_agent" }))
      .rejects.toThrow("idempotency key");
    expect(db.prepare('SELECT COUNT(*) AS n FROM "AdminAuditLog"').get()).toEqual({ n: 1 });
  });

  it("blocks stale, unauthorized self, and last-super-admin role changes", async () => {
    await expect(gateway.changeAdminRoleGoverned({
      ...command("stale"), expectedRoleId: "support_agent",
    })).rejects.toThrow("reload");
    await expect(gateway.changeAdminRoleGoverned({
      ...command("self"), userId: "actor", expectedRoleId: "super_admin",
    })).rejects.toThrow("own role");
    db.prepare('UPDATE "AdminRoleAssignment" SET "roleId"=? WHERE "userId"=?')
      .run("super_admin", "target");
    db.prepare('UPDATE "AdminRoleAssignment" SET "roleId"=? WHERE "userId"=?')
      .run("readonly_operator", "actor");
    await expect(gateway.changeAdminRoleGoverned({
      ...command("last-super-admin"), expectedRoleId: "super_admin",
    })).rejects.toThrow("reload");
    expect(db.prepare('SELECT COUNT(*) AS n FROM "AdminAuditLog"').get()).toEqual({ n: 0 });
  });

  it("assigns the first role to an unassigned Admin with an exact expected state", async () => {
    db.prepare('DELETE FROM "AdminRoleAssignment" WHERE "userId"=?').run("other");
    const result = await gateway.changeAdminRoleGoverned({
      ...command("initial-role"), userId: "other", roleId: "support_agent",
      expectedRoleId: "unassigned",
    });
    expect(result.ok).toBe(true);
    expect(db.prepare('SELECT "roleId" FROM "AdminRoleAssignment" WHERE "userId"=?').get("other"))
      .toEqual({ roleId: "support_agent" });
  });
});
