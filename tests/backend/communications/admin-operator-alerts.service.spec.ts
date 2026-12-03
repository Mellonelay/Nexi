import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { AdminOperatorAlertsService } from "../../../backend/src/communications/admin-operator-alerts.service";

describe("AdminOperatorAlertsService", () => {
  let db: Database.Database;
  let service: AdminOperatorAlertsService;
  const gateway = { notifyOperatorAlertsChanged: jest.fn(), notifyBinaryPositionsChanged: jest.fn() };
  const binaryGateway = { notifyConfigurationChanged: jest.fn() };
  const prisma: any = {
    $queryRawUnsafe: jest.fn((sql: string, ...params: unknown[]) =>
      db.prepare(sql).all(...params),
    ),
    atomicBatch: jest.fn((statements: Array<{ sql: string; params?: unknown[] }>) => {
      db.transaction(() => {
        for (const statement of statements) {
          db.prepare(statement.sql).run(...(statement.params ?? []));
        }
      })();
    }),
    adminRoleAssignment: {
      findUnique: jest.fn().mockResolvedValue({ roleId: "ADMIN" }),
    },
  };

  beforeEach(() => {
    db = new Database(":memory:");
    db.exec(readFileSync(new URL("../../../backend/prisma/migrations-d1/0019_admin_operator_alerts.sql", import.meta.url), "utf8"));
    db.exec(`CREATE TABLE "EventOutbox" (
      "id" TEXT PRIMARY KEY, "eventType" TEXT NOT NULL, "aggregateType" TEXT NOT NULL,
      "aggregateId" TEXT NOT NULL, "createdAt" TEXT NOT NULL, "state" TEXT NOT NULL,
      "lastErrorCode" TEXT
    )`);
    const insert = db.prepare('INSERT INTO "EventOutbox" ("id","eventType","aggregateType","aggregateId","createdAt","state","lastErrorCode") VALUES (?,?,?,?,?,?,?)');
    insert.run("evt-registration", "USER_REGISTERED", "USER", "user-1", "2026-11-05T10:00:00.000Z", "PUBLISHED", null);
    insert.run("evt-kyc", "KYC_SUBMITTED", "KYC", "kyc-1", "2026-11-05T10:01:00.000Z", "PUBLISHED", null);
    insert.run("evt-deposit", "DEPOSIT_CLAIM_SUBMITTED", "DEPOSIT_CLAIM", "deposit-1", "2026-11-05T10:02:00.000Z", "PUBLISHED", null);
    insert.run("evt-binary", "BINARY_POSITION_OPENED", "BINARY_POSITION", "position-1", "2026-11-05T10:03:00.000Z", "PUBLISHED", null);
    insert.run("evt-dead-letter", "UNRECOGNIZED_EVENT", "WORKFLOW", "private-aggregate-1", "2026-11-05T10:04:00.000Z", "DEAD_LETTERED", "DELIVERY_FAILED");
    gateway.notifyOperatorAlertsChanged.mockClear();
    gateway.notifyBinaryPositionsChanged.mockClear();
    prisma.$queryRawUnsafe.mockClear();
    prisma.atomicBatch.mockClear();
    binaryGateway.notifyConfigurationChanged.mockClear();
    service = new AdminOperatorAlertsService(prisma, gateway as any, binaryGateway as any);
  });

  afterEach(() => db.close());

  it("materializes committed outbox events once and emits only a generic invalidation", async () => {
    await service.materializeCommittedEvents();
    await service.materializeCommittedEvents();

    expect(db.prepare('SELECT COUNT(*) AS count FROM "AdminOperatorAlert"').get()).toEqual({ count: 5 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM "AdminOperatorAlertSource"').get()).toEqual({ count: 5 });
    expect(gateway.notifyOperatorAlertsChanged).toHaveBeenCalledTimes(1);
    expect(gateway.notifyBinaryPositionsChanged).toHaveBeenCalledTimes(1);

    const failure = db.prepare('SELECT "category","severity","referenceType","referenceId" FROM "AdminOperatorAlert" WHERE "title"=?').get("Event delivery failed");
    expect(failure).toMatchObject({ category: "SYSTEM", severity: "HIGH", referenceType: "WORKFLOW", referenceId: "private-aggregate-1" });
  });

  it("alerts operators and invalidates ongoing Options when settlement remains delayed", async () => {
    db.prepare('INSERT INTO "EventOutbox" ("id","eventType","aggregateType","aggregateId","createdAt","state","lastErrorCode") VALUES (?,?,?,?,?,?,?)')
      .run('evt-delayed-1', 'BINARY_SETTLEMENT_DELAYED', 'BINARY', 'position-delayed-1',
        '2026-12-03T10:00:00.000Z', 'PUBLISHED', null);
    await service.materializeCommittedEvents();
    await service.materializeCommittedEvents();
    expect(db.prepare('SELECT "title","severity","referenceId" FROM "AdminOperatorAlert" WHERE "sourceEventId"=?')
      .get('evt-delayed-1')).toEqual({
      title: 'Options settlement delayed', severity: 'HIGH', referenceId: 'position-delayed-1',
    });
    expect(gateway.notifyBinaryPositionsChanged).toHaveBeenCalledTimes(1);
    expect(db.prepare('SELECT COUNT(*) AS n FROM "AdminOperatorAlert" WHERE "sourceEventId"=?')
      .get('evt-delayed-1')).toEqual({ n: 1 });
  });

  it("materializes global Options configuration changes and invalidates Admin Binary reads", async () => {
    db.prepare('INSERT INTO "EventOutbox" ("id","eventType","aggregateType","aggregateId","createdAt","state","lastErrorCode") VALUES (?,?,?,?,?,?,?)')
      .run("evt-policy", "BINARY_GLOBAL_CONFIGURATION_UPDATED", "BinaryGlobalConfiguration",
        "version-2", "2026-12-01T15:00:00.000Z", "PUBLISHED", null);
    await service.materializeCommittedEvents();
    await service.materializeCommittedEvents();
    const policy = db.prepare('SELECT "title","referenceType","referenceId" FROM "AdminOperatorAlert" WHERE "sourceEventId"=?')
      .get("evt-policy");
    expect(policy).toEqual({
      title: "Options configuration updated",
      referenceType: "BinaryGlobalConfiguration",
      referenceId: "version-2",
    });
    expect(gateway.notifyBinaryPositionsChanged).toHaveBeenCalledTimes(1);
    expect(db.prepare('SELECT COUNT(*) AS n FROM "AdminOperatorAlert" WHERE "sourceEventId"=?').get("evt-policy"))
      .toEqual({ n: 1 });
  });

  it("invalidates both surfaces from committed pair and duration configuration events", async () => {
    const insert = db.prepare('INSERT INTO "EventOutbox" ("id","eventType","aggregateType","aggregateId","createdAt","state","lastErrorCode") VALUES (?,?,?,?,?,?,?)');
    insert.run("evt-pair", "BINARY_PAIR_AVAILABILITY_UPDATED", "MarketPair", "pair-1", "2026-12-01T15:00:00.000Z", "PUBLISHED", null);
    insert.run("evt-duration", "BINARY_CONFIGURATION_UPDATED", "BinaryConfiguration", "config-1", "2026-12-01T15:00:01.000Z", "PUBLISHED", null);
    await service.materializeCommittedEvents();
    await service.materializeCommittedEvents();
    expect(gateway.notifyBinaryPositionsChanged).toHaveBeenCalledTimes(1);
    expect(binaryGateway.notifyConfigurationChanged).toHaveBeenCalledTimes(1);
  });

  it("exposes approved operational alerts to Admin, then applies category preferences", async () => {
    await service.materializeCommittedEvents();
    const first = await service.list("admin-1");
    expect(first.items.map((item: any) => item.title).sort()).toEqual([
      "Binary position opened",
      "Deposit claim submitted",
      "Event delivery failed",
      "KYC submitted",
      "New user registered",
    ]);
    expect(first.unreadCount).toBe(5);

    const deposit = first.items.find((item: any) => item.title === "Deposit claim submitted");
    await service.markRead("admin-1", deposit.id);
    const afterRead = await service.list("admin-1");
    expect(afterRead.unreadCount).toBe(4);

    const kyc = db.prepare('SELECT "id" FROM "AdminOperatorAlert" WHERE "category"=?').get("IDENTITY") as { id: string };
    await service.markRead("admin-1", kyc.id);

    await service.updatePreferences("admin-1", ["WALLET"]);
    const afterPreference = await service.list("admin-1");
    expect(afterPreference.items.map((item: any) => item.title).sort()).toEqual([
      "Binary position opened",
      "Event delivery failed",
      "KYC submitted",
      "New user registered",
    ]);
    expect(afterPreference.unreadCount).toBe(3);
  });

  it("fails closed when a stored operator role is no longer recognized", async () => {
    await service.materializeCommittedEvents();
    prisma.adminRoleAssignment.findUnique.mockResolvedValueOnce({ roleId: "retired_unknown_role" });
    const result = await service.list("admin-1");
    expect(result.items).toEqual([]);
    expect(result.unreadCount).toBe(0);
  });

  it.each(['constructor', 'toString', '__proto__'])('rejects inherited role key %s', async (roleId) => {
    await service.materializeCommittedEvents();
    prisma.adminRoleAssignment.findUnique.mockResolvedValueOnce({ roleId });
    const result = await service.list('admin-1');
    expect(result.items).toEqual([]);
    expect(result.unreadCount).toBe(0);
  });

  it("rejects category values outside the supported preference set", async () => {
    await expect(service.updatePreferences("admin-1", ["CUSTOMERS"])).rejects.toThrow("Invalid operator alert categories");
  });
});
