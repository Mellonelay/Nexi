import { AdminController } from "../../../backend/src/admin/admin.controller";
import { AdminService } from "../../../backend/src/admin/admin.service";

describe("Admin withdrawal idempotency contract", () => {
  const request = { user: { userId: "admin-1" } } as any;
  const body = { reason: "manual review", idempotencyKey: "admin-withdrawal-001" };

  it("passes the original withdrawal and command identity through the authenticated approval boundary", async () => {
    const adminService = { decideAdminWithdrawal: jest.fn().mockResolvedValue({ ok: true }) };
    const controller = new AdminController(adminService as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await controller.approveAdminWithdrawal("withdrawal-1", body, request);
    expect(adminService.decideAdminWithdrawal).toHaveBeenCalledWith(
      "withdrawal-1", "approved", "admin-1", "manual review", "admin-withdrawal-001",
    );
  });

  it("passes the original withdrawal and command identity through the authenticated rejection boundary", async () => {
    const adminService = { decideAdminWithdrawal: jest.fn().mockResolvedValue({ ok: true }) };
    const controller = new AdminController(adminService as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await controller.rejectAdminWithdrawal("withdrawal-1", body, request);
    expect(adminService.decideAdminWithdrawal).toHaveBeenCalledWith(
      "withdrawal-1", "rejected", "admin-1", "manual review", "admin-withdrawal-001",
    );
  });

  it("forwards the accepted identity and reason to the internal financial decision", async () => {
    const financialOperations = {
      approveWithdrawal: jest.fn().mockResolvedValue({ ok: true }),
      rejectWithdrawal: jest.fn().mockResolvedValue({ ok: true }),
    };
    const service = new AdminService({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    (service as any).financialOperations = financialOperations;
    await service.decideAdminWithdrawal("withdrawal-1", "approved", "admin-1", body.reason, body.idempotencyKey);
    await service.decideAdminWithdrawal("withdrawal-1", "rejected", "admin-1", body.reason, body.idempotencyKey);
    expect(financialOperations.approveWithdrawal).toHaveBeenCalledWith("withdrawal-1", body.reason, "admin-1", body.idempotencyKey);
    expect(financialOperations.rejectWithdrawal).toHaveBeenCalledWith("withdrawal-1", body.reason, "admin-1", body.idempotencyKey);
  });
});
