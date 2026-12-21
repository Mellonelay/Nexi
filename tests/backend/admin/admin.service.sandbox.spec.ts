import { AdminService } from "../../../backend/src/admin/admin.service";

describe("AdminService sandbox source contract", () => {
  const originalTargets = process.env.NEXI_SANDBOX_ACCOUNT_IDS;

  afterEach(() => {
    if (originalTargets === undefined)
      delete process.env.NEXI_SANDBOX_ACCOUNT_IDS;
    else process.env.NEXI_SANDBOX_ACCOUNT_IDS = originalTargets;
    jest.restoreAllMocks();
  });

  function service() {
    return new AdminService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  }

  it.each(['constructor', 'toString', '__proto__'])('maps invalid inherited Admin role %s to unassigned', async (roleId) => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue({
      id: 'admin-1', email: 'admin@example.invalid', role: 'ADMIN',
    }) }, adminRoleAssignment: { findUnique: jest.fn().mockResolvedValue({ roleId }) } };
    const subject = new AdminService(prisma as never, {} as never, {} as never, {} as never,
      {} as never, {} as never, { isEnabled: () => false } as never);
    await expect(subject.getAdminIdentity({ userId: 'admin-1', email: 'admin@example.invalid', role: 'ADMIN' }))
      .resolves.toMatchObject({ roleId: null, roleLabel: null, effectivePermissions: [],
        roleMappingStatus: 'UNASSIGNED_ADMIN_REQUIRES_ROLE_ASSIGNMENT' });
  });

  it("fails closed for an account/entity that is not approved for sandbox use", async () => {
    process.env.NEXI_SANDBOX_ACCOUNT_IDS = "sandbox-account";
    const subject = service();
    await expect(
      subject.requestSandboxControl({
        scope: "binary",
        target: "production-account",
        mode: "forced_win",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        reason: "test",
        idempotencyKey: "sandbox-contract-1",
        requestedBy: "admin-1",
      }),
    ).rejects.toThrow("approved sandbox account/entity");
  });

  it("persists LoanPlan monetary config as strings and replays its audited idempotency key", async () => {
    const plan = {
      id: "plan-1",
      name: "Test",
      currency: "USDT",
      durationDays: 30,
      interestRate: "0.05",
      minAmount: "10",
      maxAmount: "100",
      isActive: true,
    };
    const audit = {
      id: "audit-1",
      adminId: "admin-1",
      action: "LOAN_PLAN_CREATED",
      target: "plan-1",
      details: JSON.stringify({
        reason: "test",
        idempotencyKey: "loan-plan-key-1",
        payload: {
          name: "Test",
          currency: "USDT",
          durationDays: 30,
          interestRate: "0.05",
          minAmount: "10",
          maxAmount: "100",
          isActive: true,
        },
      }),
    };
    const tx = {
      loanPlan: {
        create: jest.fn().mockResolvedValue(plan),
        findUnique: jest.fn().mockResolvedValue(plan),
      },
      adminAuditLog: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(audit),
        create: jest.fn().mockResolvedValue(audit),
      },
    };
    const prisma = {
      marketAsset: {
        findFirst: jest.fn().mockResolvedValue({ symbol: "USDT" }),
      },
      $transaction: jest.fn(async (work: any) => work(tx)),
    };
    const subject = new AdminService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const input = {
      name: "Test",
      currency: "USDT",
      durationDays: 30,
      interestRate: 0.05,
      minAmount: 10,
      maxAmount: 100,
      isActive: true,
    };
    const context = {
      adminId: "admin-1",
      reason: "test",
      idempotencyKey: "loan-plan-key-1",
    };
    const first = await subject.createLoanPlan(input, context);
    const replay = await subject.createLoanPlan(input, context);
    expect(first.auditId).toBe(audit.id);
    expect(replay.auditId).toBe(first.auditId);
    expect(replay.replayed).toBe(true);
    expect(tx.loanPlan.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        interestRate: "0.05",
        minAmount: "10",
        maxAmount: "100",
      }),
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ details: expect.any(String) }),
    });
    expect(tx.loanPlan.create).toHaveBeenCalledTimes(1);
  });

  it.each(["spot", "balance"] as const)(
    "fails closed for unsupported sandbox scope '%s'",
    async (scope) => {
      process.env.NEXI_SANDBOX_ACCOUNT_IDS = "sandbox-account";
      const subject = service();
      await expect(
        subject.requestSandboxControl({
          scope,
          target: "sandbox-account",
          mode: "forced_win",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          reason: "test",
          idempotencyKey: `sandbox-contract-${scope}`,
          requestedBy: "admin-1",
        }),
      ).rejects.toThrow("Unsupported sandbox scope");
    },
  );

  it("rejects expired scenarios before creating a governance command", async () => {
    process.env.NEXI_SANDBOX_ACCOUNT_IDS = "sandbox-account";
    const subject = service();
    await expect(
      subject.requestSandboxControl({
        scope: "binary",
        target: "sandbox-account",
        mode: "forced_win",
        expiresAt: new Date(Date.now() - 1).toISOString(),
        reason: "test",
        idempotencyKey: "sandbox-contract-2",
        requestedBy: "admin-1",
      }),
    ).rejects.toThrow("expiry must be in the future");
  });

  it("requires an approved target and preserves expiry in the governed command", async () => {
    process.env.NEXI_SANDBOX_ACCOUNT_IDS = "sandbox-account";
    const subject = service();
    const create = jest
      .spyOn(subject, "createGovernanceCommand")
      .mockResolvedValue({ id: "command-1" } as never);
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    await subject.requestSandboxControl({
      scope: "binary",
      target: "sandbox-account",
      mode: "forced_win",
      expiresAt,
      reason: "controlled test",
      idempotencyKey: "sandbox-contract-3",
      requestedBy: "admin-1",
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        commandType: "SANDBOX_CONTROL",
        target: "sandbox-account",
        payload: expect.objectContaining({ SANDBOX_ONLY: true, expiresAt }),
      }),
    );
  });

  it("persists and replays an audited default for an approved Binary research account", async () => {
    process.env.NEXI_SANDBOX_ACCOUNT_IDS = "research-user";
    const command = {
      id: "research-command-1",
      commandType: "BINARY_RESEARCH_CONTROL",
      target: "account:research-user",
      requestedBy: "admin-1",
      reason: "research account default",
      payload: JSON.stringify({ scope: "account", mode: "WIN", expectedMode: "NORMAL" }),
    };
    const tx = {
      adminGovernanceCommand: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(command),
        create: jest.fn().mockResolvedValue(command),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ binaryResearchDefault: "NORMAL" }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      adminAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "research-audit-1" }),
        findUnique: jest.fn().mockResolvedValue({
          id: "research-audit-1",
          adminId: "admin-1",
          action: "BINARY_RESEARCH_DEFAULT_UPDATED",
          target: "research-user",
          details: JSON.stringify({
            scope: "account", mode: "WIN",
            reason: "research account default",
            expectedMode: "NORMAL",
            idempotencyKey: "research-default-key-1",
          }),
        }),
      },
    };
    const prisma = {
      $transaction: jest.fn((work: (value: typeof tx) => unknown) => work(tx)),
    };
    const subject = new AdminService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const input = {
      userId: "research-user",
      mode: "WIN" as const,
      adminId: "admin-1",
      expectedMode: "NORMAL" as const,
      idempotencyKey: "research-default-key-1",
    };

    await expect(
      subject.setBinaryResearchDefault(input),
    ).resolves.toMatchObject({ replayed: false });
    await expect(
      subject.setBinaryResearchDefault(input),
    ).resolves.toMatchObject({ replayed: true });
    expect(tx.user.updateMany).toHaveBeenCalledWith({
      where: { id: "research-user", binaryResearchDefault: "NORMAL" },
      data: { binaryResearchDefault: "WIN" },
    });
    expect(tx.adminGovernanceCommand.create).toHaveBeenCalledTimes(1);
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "BINARY_RESEARCH_DEFAULT_UPDATED",
        target: "research-user",
      }),
    });
  });

  it("reports the API deployment environment for live Admin action context", async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "admin-1",
          email: "admin@example.invalid",
          role: "ADMIN",
        }),
      },
      adminRoleAssignment: {
        findUnique: jest.fn().mockResolvedValue({ roleId: "SUPER_ADMIN" }),
      },
    };
    const subject = new AdminService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { isEnabled: () => false } as never,
    );
    try {
      await expect(
        subject.getAdminIdentity({
          userId: "admin-1",
          email: "admin@example.invalid",
          role: "ADMIN",
        }),
      ).resolves.toMatchObject({ environment: "PRODUCTION" });
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });
});
