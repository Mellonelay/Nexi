import Database from "better-sqlite3";
import { SqliteFinancialCommandGateway } from "../../../backend/src/sqlite/sqlite-financial-command.gateway";

describe("Admin governed role assignment, audit and session fencing", () => {
  let db: Database.Database;
  let gateway: SqliteFinancialCommandGateway;

  beforeEach(() => {
    db = new Database(":memory:");
    db.exec(`
      CREATE TABLE "User" ("id" TEXT PRIMARY KEY, "role" TEXT NOT NULL, "email" TEXT);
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
      INSERT INTO "User" VALUES ('actor','ADMIN',NULL),('target','ADMIN',NULL),('other','ADMIN',NULL);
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
      batch: async (statements: Array<{ sql: string; params: unknown[] }>) =>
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
    gateway = new SqliteFinancialCommandGateway(bridge as any);
  });

  afterEach(() => {
    db.close();
    gateway = undefined as unknown as SqliteFinancialCommandGateway;
    db = undefined as unknown as Database.Database;
  });

  it("preserves legacy records and cannot replace an existing role using bootstrap", async () => {
    await expect(gateway.assignAdminRole({userId:"target", roleId:"SUPER_ADMIN"})).rejects.toThrow();
    expect(db.prepare('SELECT "roleId" FROM "AdminRoleAssignment" WHERE "userId"=?').get("target"))
      .toEqual({roleId:"market_operator"});
    await expect(gateway.assignAdminRole({userId:"other", roleId:"finance_operator"})).rejects.toThrow();
    expect(db.prepare('SELECT COUNT(*) AS n FROM "AdminAuditLog"').get()).toEqual({n:0});
    expect(db.prepare('SELECT "revokedAt" FROM "AuthSession" WHERE "id"=?').get("target-public")).toEqual({revokedAt:null});
  });
});
