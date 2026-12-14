import { AdminController } from "../../../backend/src/admin/admin.controller";
import { AdminService } from "../../../backend/src/admin/admin.service";

describe("Admin withdrawal idempotency contract", () => {
  const request = { user: { userId: "admin-1" } } as any;
  const body = {
    reason: "manual review",
    idempotencyKey: "admin-withdrawal-001",
  };

  it("passes the request idempotency key from the approve controller boundary", async () => {
    const adminService = {
      decideAdminWithdrawal: jest.fn().mockResolvedValue({ ok: true }),
    };
    const controller = new AdminController(
      adminService as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await controller.approveAdminWithdrawal("withdrawal-1", body, request);

    expect(adminService.decideAdminWithdrawal).toHaveBeenCalledWith(
      "withdrawal-1",
      "approved",
      "admin-1",
      "manual review",
      "admin-withdrawal-001",
    );
  });

  it("passes the return-from-review command through the authenticated controller boundary", async () => {
    const adminService = {
      returnAdminWithdrawalFromReview: jest
        .fn()
        .mockResolvedValue({ ok: true }),
    };
    const controller = new AdminController(
      adminService as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await controller.returnAdminWithdrawalFromReview(
      "withdrawal-1",
      body,
      request,
    );
    expect(adminService.returnAdminWithdrawalFromReview).toHaveBeenCalledWith(
      "withdrawal-1",
      "admin-1",
      "manual review",
      "admin-withdrawal-001",
    );
  });

  it("forwards the review return idempotency key to the financial operation", async () => {
    const financialOperations = {
      returnWithdrawalFromReview: jest.fn().mockResolvedValue({ ok: true }),
    };
    const service = new AdminService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    (service as any).financialOperations = financialOperations;
    await service.returnAdminWithdrawalFromReview(
      "withdrawal-1",
      "admin-1",
      "manual review",
      "admin-withdrawal-001",
    );
    expect(financialOperations.returnWithdrawalFromReview).toHaveBeenCalledWith(
      "withdrawal-1",
      "manual review",
      "admin-1",
      "admin-withdrawal-001",
    );
  });

  it("forwards the idempotency key to the financial decision operation", async () => {
    const financialOperations = {
      approveWithdrawal: jest.fn().mockResolvedValue({ ok: true }),
      rejectWithdrawal: jest.fn(),
    };
    const service = new AdminService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    (service as any).financialOperations = financialOperations;

    await service.decideAdminWithdrawal(
      "withdrawal-1",
      "approved",
      "admin-1",
      "manual review",
      "admin-withdrawal-001",
    );

    expect(financialOperations.approveWithdrawal).toHaveBeenCalledWith(
      "withdrawal-1",
      "manual review",
      "admin-1",
      "admin-withdrawal-001",
    );
  });
  it("binds completion to authenticated Admin identity and exact external payment facts", async () => {
    const completeAdminWithdrawal = jest.fn().mockResolvedValue({ auditId: "audit-1" });
    const controller = new AdminController({ completeAdminWithdrawal } as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    const evidence = { ...body, asset: "USDT", network: "TRC20", address: "fixture-address", amount: "1.25", txHash: "a".repeat(64), paymentVerified: true };
    await controller.completeAdminWithdrawal("withdrawal-1", evidence, request);
    expect(completeAdminWithdrawal).toHaveBeenCalledWith("withdrawal-1", "admin-1", evidence);
  });

  it("forwards explicit unpaid failure attestation from the Admin boundary", async () => {
    const failAdminWithdrawal = jest.fn().mockResolvedValue({ auditId: "audit-2" });
    const controller = new AdminController({ failAdminWithdrawal } as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await controller.failAdminWithdrawal("withdrawal-1", { ...body, paymentNotSent: true }, request);
    expect(failAdminWithdrawal).toHaveBeenCalledWith("withdrawal-1", "admin-1", body.reason, body.idempotencyKey, true);
  });

});
