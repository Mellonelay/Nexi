import { ServiceUnavailableException } from "@nestjs/common";
import { AppController } from "../../../backend/src/app.controller";
import { ReadinessService } from "../../../backend/src/observability/readiness.service";

describe("AppController runtime probes", () => {
  const originalSqliteRuntimeEnabled = process.env.D1_RUNTIME_ENABLED;

  const createController = (d1: boolean, redis: boolean, localSqlite = false) =>
    new AppController(
      { getHello: jest.fn() } as any,
      new ReadinessService(
        {
          isReady: jest.fn().mockResolvedValue(d1),
          isLocalMode: jest.fn().mockReturnValue(localSqlite),
        } as any,
        { isReady: jest.fn().mockResolvedValue(redis) } as any,
      ),
      {
        systemConfig: { findUnique: jest.fn().mockResolvedValue(null) },
      } as any,
    );

  afterEach(() => {
    if (originalSqliteRuntimeEnabled === undefined) {
      delete process.env.D1_RUNTIME_ENABLED;
      return;
    }
    process.env.D1_RUNTIME_ENABLED = originalSqliteRuntimeEnabled;
  });

  it("documents response shapes for consumed Public UI configuration", () => {
    const responseSchema = (method: keyof AppController) => {
      const responses = Reflect.getMetadata(
        "swagger/apiResponse",
        AppController.prototype[method],
      );
      return responses?.[200]?.schema;
    };

    expect(responseSchema("getPublicBanners")).toMatchObject({
      type: "array",
      items: {
        type: "object",
        required: ["id", "message", "severity", "scope", "active"],
        properties: {
          id: { type: "string" },
          message: { type: "string" },
          severity: { type: "string", enum: ["info", "warning", "critical"] },
          scope: { type: "string", enum: ["global", "spot", "binary", "wallets"] },
          active: { type: "boolean", enum: [true] },
        },
      },
    });
    expect(responseSchema("getPublicLocalization")).toMatchObject({
      type: "array",
      items: {
        type: "object",
        required: ["key", "values"],
        properties: {
          key: { type: "string" },
          values: { type: "object", additionalProperties: { type: "string" } },
        },
      },
    });
    expect(responseSchema("getPublicNavigation")).toMatchObject({
      type: "array",
      nullable: true,
      items: {
        type: "object",
        required: ["id", "surface", "target", "audience", "visible", "order"],
      },
    });
    expect(responseSchema("getPublicQuotesCategories")).toMatchObject({
      type: "array",
      items: {
        required: ["id", "visible", "order"],
        properties: {
          id: { enum: ["Crypto", "Metals", "Forex", "Stocks"] },
          visible: { enum: [true] },
          order: { minimum: 0, maximum: 1000 },
        },
      },
    });
  });

  it("reports process liveness without requiring dependencies", () => {
    expect(createController(false, false, false).getLiveness()).toEqual({
      status: "UP",
    });
  });

  it("reports readiness from D1 only when it and Redis are ready", async () => {
    process.env.D1_RUNTIME_ENABLED = "true";

    await expect(createController(true, true).getReadiness()).resolves.toEqual({
      status: "READY",
      dependencies: { database: true, redis: true, authority: "D1" },
    });
  });

  it("reports SQLite as the authority when the local adapter is selected", async () => {
    process.env.D1_RUNTIME_ENABLED = "true";

    await expect(
      createController(true, true, true).getReadiness(),
    ).resolves.toEqual({
      status: "READY",
      dependencies: { database: true, redis: true, authority: "SQLite" },
    });
  });

  it("rejects readiness when an active dependency is unavailable", async () => {
    process.env.D1_RUNTIME_ENABLED = "true";

    await expect(
      createController(false, true).getReadiness(),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("serves only allowlisted public navigation settings", async () => {
    const prisma = {
      systemConfig: {
        findUnique: jest.fn().mockResolvedValue({
          value: JSON.stringify([
            {
              id: "bottom:wallet",
              target: "/dashboard/wallet",
              surface: "bottom",
              audience: "public",
              visible: true,
              order: 2,
            },
            {
              id: "bottom:external",
              target: "https://example.com",
              surface: "bottom",
              audience: "public",
              visible: true,
              order: 1,
            },
            {
              id: "drawer:internal",
              target: "/dashboard/settings",
              surface: "drawer",
              audience: "internal",
              visible: true,
              order: 1,
            },
          ]),
        }),
      },
    };
    const controller = new AppController(
      { getHello: jest.fn() } as any,
      {} as ReadinessService,
      prisma as any,
    );

    await expect(controller.getPublicNavigation()).resolves.toEqual([
      {
        id: "bottom:wallet",
        surface: "bottom",
        target: "/dashboard/wallet",
        audience: "public",
        visible: true,
        order: 2,
      },
    ]);
    expect(prisma.systemConfig.findUnique).toHaveBeenCalledWith({
      where: { key: "admin.navigation.items" },
      select: { value: true },
    });
  });

  it("applies configured Public route states only to known dashboard paths", async () => {
    const controller = new AppController(
      { getHello: jest.fn() } as any,
      {} as ReadinessService,
      {
        systemConfig: {
          findUnique: jest.fn().mockResolvedValue({
            value: JSON.stringify([
              {
                id: "wallet",
                path: "/dashboard/wallet",
                state: "maintenance",
                unavailableMessage: "Wallet maintenance",
                order: 4,
              },
              {
                id: "external",
                path: "/admin",
                state: "hidden",
                unavailableMessage: "Private",
                order: 0,
              },
              {
                id: "spot",
                path: "/dashboard/spot",
                state: "unknown",
                order: 2,
              },
            ]),
          }),
        },
      } as any,
    );

    const routes = await controller.getPublicRouteSettings();
    expect(routes.find((route) => route.id === "wallet")).toEqual({
      id: "wallet",
      path: "/dashboard/wallet",
      state: "maintenance",
      unavailableMessage: "Wallet maintenance",
      order: 4,
    });
    expect(routes.find((route) => route.id === "spot")?.state).toBe("public");
    expect(routes).toHaveLength(11);
    expect(routes.some((route) => route.id === "external")).toBe(false);
  });

  it("serves only active, current, allowlisted Public banners in saved order", async () => {
    const controller = new AppController(
      { getHello: jest.fn() } as any,
      {} as ReadinessService,
      {
        systemConfig: {
          findUnique: jest.fn().mockResolvedValue({
            value: JSON.stringify([
              { id: "first", message: "Market notice", severity: "warning", active: true, scope: "spot" },
              { id: "expired", message: "Old notice", severity: "info", active: true, scope: "global", endsAt: "2020-01-01T00:00:00.000Z" },
              { id: "internal", message: "Do not expose", severity: "critical", active: true, scope: "admin" },
              { id: "inactive", message: "Disabled", severity: "info", active: false, scope: "global" },
            ]),
          }),
        },
      } as any,
    );

    await expect(controller.getPublicBanners()).resolves.toEqual([
      { id: "first", message: "Market notice", severity: "warning", scope: "spot", active: true },
    ]);
  });

  it("uses an empty Public banner list for missing or malformed configuration", async () => {
    const controller = new AppController(
      { getHello: jest.fn() } as any,
      {} as ReadinessService,
      {
        systemConfig: {
          findUnique: jest.fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ value: "{" }),
        },
      } as any,
    );

    await expect(controller.getPublicBanners()).resolves.toEqual([]);
    await expect(controller.getPublicBanners()).resolves.toEqual([]);
  });

  it("returns selected Quotes categories and uses defaults for absent, malformed, or fully hidden config", async () => {
    const prisma = {
      systemConfig: {
        findUnique: jest.fn()
          .mockResolvedValueOnce({ value: JSON.stringify([
            { id: "Stocks", label: "Stocks", visible: true, order: 3 },
            { id: "Crypto", label: "Crypto", visible: false, order: 1 },
            { id: "external", label: "External", visible: true, order: 0 },
            { id: "Forex", label: "Forex", visible: true, order: 2 },
          ]) })
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ value: "{" })
          .mockResolvedValueOnce({ value: JSON.stringify([
            { id: "Crypto", visible: false, order: 1 },
            { id: "Metals", visible: false, order: 2 },
            { id: "Forex", visible: false, order: 3 },
            { id: "Stocks", visible: false, order: 4 },
          ]) }),
      },
    };
    const controller = new AppController(
      { getHello: jest.fn() } as any,
      {} as ReadinessService,
      prisma as any,
    );

    await expect(controller.getPublicQuotesCategories()).resolves.toEqual([
      { id: "Forex", visible: true, order: 2 },
      { id: "Stocks", visible: true, order: 3 },
    ]);
    await expect(controller.getPublicQuotesCategories()).resolves.toEqual([
      { id: "Crypto", visible: true, order: 1 },
      { id: "Metals", visible: true, order: 2 },
      { id: "Forex", visible: true, order: 3 },
      { id: "Stocks", visible: true, order: 4 },
    ]);
    await expect(controller.getPublicQuotesCategories()).resolves.toEqual([
      { id: "Crypto", visible: true, order: 1 },
      { id: "Metals", visible: true, order: 2 },
      { id: "Forex", visible: true, order: 3 },
      { id: "Stocks", visible: true, order: 4 },
    ]);
    await expect(controller.getPublicQuotesCategories()).resolves.toEqual([
      { id: "Crypto", visible: true, order: 1 },
      { id: "Metals", visible: true, order: 2 },
      { id: "Forex", visible: true, order: 3 },
      { id: "Stocks", visible: true, order: 4 },
    ]);
  });

  it("serves only existing Public message keys and supported locales", async () => {
    const prisma = {
      systemConfig: {
        findUnique: jest.fn().mockResolvedValue({ value: JSON.stringify([
          { key: "dashboard", values: { en: "Home", fr: "Accueil" } },
          { key: "admin.secret", values: { en: "hidden" } },
          { key: "spot", values: "invalid" },
        ]) }),
      },
    };
    const controller = new AppController(
      { getHello: jest.fn() } as any,
      {} as ReadinessService,
      prisma as any,
    );

    await expect(controller.getPublicLocalization()).resolves.toEqual([
      { key: "dashboard", values: { en: "Home" } },
    ]);
  });
});
