import { ExecutionContext } from "@nestjs/common";
import { AdminService } from "../../../backend/src/admin/admin.service";
import { AdminPermissionGuard } from "../../../backend/src/admin/admin-permission.guard";

function service(prisma: any, d1: any = { isEnabled: () => false }) {
  return new AdminService(
    prisma,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    d1,
  );
}

describe("Admin governance Prisma fallback", () => {
  it("rejects an altered payload under an existing idempotency key", async () => {
    const existing = {
      id: "command-1",
      commandType: "SANDBOX_CONTROL",
      target: "sandbox-account",
      reason: "approved reason",
      requestedBy: "requester-1",
      payload: JSON.stringify({ mode: "forced_win", scope: "binary" }),
    };
    const prisma = {
      $transaction: jest.fn(async (work: any) =>
        work({
          adminGovernanceCommand: {
            findUnique: jest.fn().mockResolvedValue(existing),
          },
        }),
      ),
      adminGovernanceCommand: { findUnique: jest.fn() },
    };

    await expect(
      service(prisma).createGovernanceCommand({
        commandType: existing.commandType,
        target: existing.target,
        reason: existing.reason,
        idempotencyKey: "same-key",
        payload: { mode: "forced_loss", scope: "binary" },
        requestedBy: existing.requestedBy,
      }),
    ).rejects.toThrow("changed command terms");
  });

  it("keeps the losing concurrent decision free of approval and audit rows", async () => {
    const command = {
      id: "command-1",
      requestedBy: "requester-1",
      status: "PENDING",
    };
    const current = { ...command, status: "APPROVED", approvedBy: "approver-1" };
    const tx = {
      adminGovernanceCommand: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findUnique: jest.fn().mockResolvedValue(current),
      },
      adminGovernanceApproval: { create: jest.fn() },
      adminAuditLog: { create: jest.fn() },
    };
    const prisma = {
      adminGovernanceCommand: { findUnique: jest.fn().mockResolvedValue(command) },
      $transaction: jest.fn(async (work: any) => work(tx)),
    };

    await expect(
      service(prisma).decideGovernanceCommand(
        command.id,
        "approver-2",
        "REJECTED",
        "competing decision",
      ),
    ).rejects.toThrow("already approved");
    expect(tx.adminGovernanceApproval.create).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it("commits the winning decision, approval, and audit in one transaction", async () => {
    const command = { id: "command-1", requestedBy: "requester-1", status: "PENDING" };
    const updated = { ...command, status: "APPROVED", approvedBy: "approver-1" };
    const tx = {
      adminGovernanceCommand: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValueOnce(command).mockResolvedValue(updated),
      },
      adminGovernanceApproval: { create: jest.fn() },
      adminAuditLog: { create: jest.fn().mockResolvedValue({ id: "audit-1" }) },
    };
    const prisma = {
      adminGovernanceCommand: { findUnique: jest.fn().mockResolvedValue(command) },
      $transaction: jest.fn(async (work: any) => work(tx)),
      adminAuditLog: { create: jest.fn() },
    };

    await expect(
      service(prisma).decideGovernanceCommand(
        command.id,
        "approver-1",
        "APPROVED",
        "approved",
      ),
    ).resolves.toEqual({ ...updated, auditId: "audit-1" });
    expect(tx.adminGovernanceApproval.create).toHaveBeenCalledTimes(1);
    expect(tx.adminAuditLog.create).toHaveBeenCalledTimes(1);
    expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
  });
});

describe("Admin permission fallback", () => {
  it("resolves the assigned role from Prisma when D1 is disabled", async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue("approvals.decide"),
    };
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: "admin-1",
          adminRoleAssignment: { roleId: "ADMIN" },
        }),
      },
    };
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: "admin-1" } }),
      }),
    } as unknown as ExecutionContext;
    const guard = new AdminPermissionGuard(
      reflector as never,
      prisma as never,
      { isEnabled: () => false } as never,
    );

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(prisma.user.findFirst).toHaveBeenCalled();
  });
});


describe("Admin user response credential boundary", () => {
  const row = { id: "user-1", userCode: 123456, email: "user@example.invalid", password: "fixture-password-hash", securityPasswordHash: "fixture-security-hash", walletAddress: "wallet-address", binaryResearchDefault: "NORMAL" };

  it("excludes credential and unknown internal fields from SQLite user readback", async () => {
    const d1 = { isEnabled: () => true, listUsers: jest.fn().mockResolvedValue([{ ...row, futureSecret: "fixture-internal" }]) };
    const users = await service({}, d1).getUsers();
    expect(users[0]).toMatchObject({ id: row.id, userCode: row.userCode, email: row.email, walletAddress: row.walletAddress });
    expect(users[0]).not.toHaveProperty("password");
    expect(users[0]).not.toHaveProperty("securityPasswordHash");
    expect(users[0]).not.toHaveProperty("futureSecret");
  });

  it("excludes credential fields from the Prisma fallback user projection", async () => {
    const prisma = { user: { findMany: jest.fn().mockResolvedValue([{ ...row, walletIdentity: { address: row.walletAddress }, kyc: { status: "APPROVED" }, wallet: null }]) } };
    const users = await service(prisma).getUsers();
    expect(users[0]).toMatchObject({ id: row.id, walletAddress: row.walletAddress, kycStatus: "APPROVED", status: "unknown" });
    expect(users[0]).not.toHaveProperty("password");
    expect(users[0]).not.toHaveProperty("securityPasswordHash");
  });
});
