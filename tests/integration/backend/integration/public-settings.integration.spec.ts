import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { AppController } from "../../../../backend/src/app.controller";
import { AdminService } from "../../../../backend/src/admin/admin.service";
import { SqliteFinancialCommandGateway } from "../../../../backend/src/sqlite/sqlite-financial-command.gateway";
import { SqlitePrismaService } from "../../../../backend/src/sqlite/sqlite-prisma.service";
import { SqliteBridgeService } from "../../../../backend/src/sqlite/sqlite-bridge.service";
import { LocalSqliteBridgeService } from "../../../../backend/src/sqlite/local-sqlite-bridge.service";

describe("Admin Public settings SQLite readback", () => {
  let root: string;
  let bridge: LocalSqliteBridgeService;
  let prisma: SqlitePrismaService;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "nexi-public-settings-"));
    const filename = join(root, "settings.sqlite");
    const database = new Database(filename);
    database.exec(`
      CREATE TABLE "SystemConfig" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "key" TEXT NOT NULL UNIQUE,
        "value" TEXT NOT NULL,
        "description" TEXT,
        "updatedAt" DATETIME NOT NULL
      );
      CREATE TABLE "AdminAuditLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "adminId" TEXT NOT NULL,
        "action" TEXT NOT NULL,
        "target" TEXT,
        "details" TEXT,
        "ipAddress" TEXT,
        "createdAt" DATETIME NOT NULL
      );
    `);
    database.close();

    const config = { get: (key: string) => key === "NEXI_LOCAL_SQLITE_PATH" ? filename : undefined };
    bridge = new LocalSqliteBridgeService(config as never);
    prisma = new SqlitePrismaService(bridge as unknown as SqliteBridgeService, config as never);
  });

  afterEach(async () => {
    await prisma?.$disconnect();
    bridge?.onModuleDestroy();
    rmSync(root, { recursive: true, force: true });
  });

  it("persists Admin quotes categories and reads only safe Public values back", async () => {
    await prisma.$connect();
    const gateway = new SqliteFinancialCommandGateway(bridge as never);
    const admin = Object.assign(Object.create(AdminService.prototype), { d1: gateway }) as AdminService;
    await admin.updateSystemConfig(
      "admin.frontend.quoteCategories",
      JSON.stringify([
        { id: "Stocks", label: "Stocks", visible: true, order: 1 },
        { id: "Crypto", label: "Crypto", visible: false, order: 0 },
        { id: "unsupported", label: "External", visible: true, order: 2 },
      ]),
      "Public Quotes categories",
      "operator test",
      "admin-test",
      "settings-contract-0001",
    );

    const controller = new AppController({} as never, {} as never, prisma);
    await expect(controller.getPublicQuotesCategories()).resolves.toEqual([
      { id: "Stocks", visible: true, order: 1 },
    ]);
    await expect(prisma.adminAuditLog.count({ where: { target: "admin.frontend.quoteCategories" } })).resolves.toBe(1);
  });

  it("rejects hiding the final visible Quotes category and preserves the saved setting", async () => {
    await prisma.$connect();
    const gateway = new SqliteFinancialCommandGateway(bridge as never);
    const admin = Object.assign(Object.create(AdminService.prototype), { d1: gateway }) as AdminService;
    const categories = ["Crypto", "Metals", "Forex", "Stocks"].map((id) => ({
      id,
      label: id,
      visible: id === "Stocks",
      order: 1,
    }));
    await admin.updateSystemConfig(
      "admin.frontend.quoteCategories",
      JSON.stringify(categories),
      "Public Quotes categories",
      "operator test",
      "admin-test",
      "settings-contract-0002",
    );

    await expect(admin.updateSystemConfig(
      "admin.frontend.quoteCategories",
      JSON.stringify(categories.map((category) => ({ ...category, visible: false }))),
      "Public Quotes categories",
      "hide all categories",
      "admin-test",
      "settings-contract-0003",
    )).rejects.toThrow("At least one Quotes category must remain visible");
    await expect(admin.updateSystemConfig(
      "admin.frontend.quoteCategories",
      "{",
      "Public Quotes categories",
      "invalid config test",
      "admin-test",
      "settings-contract-0004",
    )).rejects.toThrow("Invalid Quotes category configuration");

    const controller = new AppController({} as never, {} as never, prisma);
    await expect(controller.getPublicQuotesCategories()).resolves.toEqual([
      { id: "Stocks", visible: true, order: 1 },
    ]);
    await expect(prisma.adminAuditLog.count({ where: { target: "admin.frontend.quoteCategories" } })).resolves.toBe(1);
  });

  it("persists Admin translations and limits Public readback to supported shell keys and locales", async () => {
    await prisma.$connect();
    const gateway = new SqliteFinancialCommandGateway(bridge as never);
    const admin = Object.assign(Object.create(AdminService.prototype), { d1: gateway }) as AdminService;
    await admin.updateSystemConfig(
      "admin.localization.translations",
      JSON.stringify([
        {
          id: "translation-dashboard",
          namespace: "shell",
          key: "dashboard",
          defaultValue: "Dashboard",
          values: { en: "Home", "zh-CN": "首页", fr: "Accueil" },
          updatedAt: "2026-10-22T00:00:00.000Z",
        },
        {
          id: "translation-internal",
          namespace: "internal",
          key: "internalSecret",
          defaultValue: "Internal",
          values: { en: "hidden" },
          updatedAt: "2026-10-22T00:00:00.000Z",
        },
      ]),
      "Admin localization catalog",
      "operator test",
      "admin-test",
      "settings-contract-0005",
    );

    const controller = new AppController({} as never, {} as never, prisma);
    await expect(controller.getPublicLocalization()).resolves.toEqual([
      { key: "dashboard", values: { en: "Home", "zh-CN": "首页" } },
    ]);
    await expect(prisma.adminAuditLog.count({ where: { target: "admin.localization.translations" } })).resolves.toBe(1);
  });

  it("persists allowlisted route states and banners for Public readback", async () => {
    await prisma.$connect();
    const gateway = new SqliteFinancialCommandGateway(bridge as never);
    const admin = Object.assign(Object.create(AdminService.prototype), { d1: gateway }) as AdminService;
    const definitions = [
      ["dashboard", "/dashboard", "Dashboard"],
      ["spot", "/dashboard/spot", "Spot/Margin"],
      ["binary", "/dashboard/binary", "Options"],
      ["wallet", "/dashboard/wallet", "Wallet"],
      ["mining", "/dashboard/mining", "Earn"],
      ["loans", "/dashboard/loans", "Loans"],
      ["messages", "/dashboard/messages", "Messages"],
      ["announcements", "/dashboard/announcement", "Announcements"],
      ["learn", "/dashboard/learn", "Learn"],
      ["support", "/dashboard/support", "Support"],
      ["settings", "/dashboard/settings", "Settings"],
    ];
    const routes = definitions.map(([id, path, label], index) => ({
      id,
      path,
      label,
      state: id === "wallet" ? "maintenance" : "public",
      unavailableMessage: id === "wallet" ? "Wallet maintenance" : undefined,
      order: index + 1,
    }));
    await admin.updateSystemConfig(
      "admin.frontend.routes",
      JSON.stringify(routes),
      "Public route states",
      "operator test",
      "admin-test",
      "settings-contract-0006",
    );
    await expect(admin.updateSystemConfig(
      "admin.frontend.routes",
      JSON.stringify([...routes, { id: "external", path: "/admin", label: "Admin", state: "hidden", order: 12 }]),
      "Public route states",
      "invalid route test",
      "admin-test",
      "settings-contract-0007",
    )).rejects.toThrow();

    const banners = [
      { id: "spot-notice", message: "Spot maintenance", severity: "warning", active: true, scope: "spot" },
      { id: "global-notice", message: "Service update", severity: "info", active: true, scope: "global" },
      { id: "disabled-notice", message: "Hidden notice", severity: "critical", active: false, scope: "global" },
    ];
    await admin.updateSystemConfig(
      "admin.frontend.banners",
      JSON.stringify(banners),
      "Public banners",
      "operator test",
      "admin-test",
      "settings-contract-0008",
    );
    await expect(admin.updateSystemConfig(
      "admin.frontend.banners",
      JSON.stringify([{ ...banners[0], scope: "internal" }]),
      "Public banners",
      "reject unsupported banner scope",
      "admin-test",
      "settings-contract-0009",
    )).rejects.toThrow();

    const controller = new AppController({} as never, {} as never, prisma);
    await expect(controller.getPublicRouteSettings()).resolves.toEqual(
      routes.map(({ id, path, state, unavailableMessage, order }) => ({ id, path, state, unavailableMessage, order })),
    );
    await expect(controller.getPublicBanners()).resolves.toEqual([
      { id: "spot-notice", message: "Spot maintenance", severity: "warning", scope: "spot", active: true },
      { id: "global-notice", message: "Service update", severity: "info", scope: "global", active: true },
    ]);
    await expect(prisma.adminAuditLog.count({ where: { target: "admin.frontend.routes" } })).resolves.toBe(1);
    await expect(prisma.adminAuditLog.count({ where: { target: "admin.frontend.banners" } })).resolves.toBe(1);
  });
});
