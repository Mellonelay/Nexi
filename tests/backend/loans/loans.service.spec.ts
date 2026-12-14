import { LoanStatus, Prisma } from "../../../backend/src/prisma/sqlite-client";
import { LoanService } from "../../../backend/src/loans/loans.service";

describe("LoanService", () => {
  it("routes configured loan-plan asset and exact Decimal terms through D1", async () => {
    const rows = new Map<string, any>();
    const d1: any = {
      getLoanApplication: jest.fn().mockImplementation(async (id: string) => rows.get(id) ?? null),
      getLoanPlan: jest.fn().mockResolvedValue({
        id: "plan-1",
        isActive: true,
        currency: "btc",
        durationDays: 30,
        interestRate: "0.1",
        minAmount: "1",
        maxAmount: "100",
      }),
      applyLoan: jest.fn(async (command: any) => {
        if (!rows.has(command.id))
          rows.set(command.id, {
            ...command,
            amountDecimal: command.amount,
            totalRepaymentDecimal: command.totalRepayment,
            productSnapshot: JSON.stringify(command.productSnapshot),
            status: LoanStatus.PENDING,
          });
        return rows.get(command.id);
      }),
    };
    const service = new LoanService({ isAvailable: () => false } as any, d1);
    const first = await service.applyForLoan(
      "user-1",
      "10.123456789012345678",
      30,
      "doc",
      "asset",
      "key-1",
      "plan-1",
    );
    const replay = await service.applyForLoan(
      "user-1",
      "10.123456789012345678",
      30,
      "doc",
      "asset",
      "key-1",
      "plan-1",
    );
    expect(replay).toMatchObject({ ...first, replayed: true });
    expect(new Prisma.Decimal(first.amountDecimal).toString()).toBe(
      "10.123456789012345678",
    );
    expect(new Prisma.Decimal(first.totalRepaymentDecimal).toString()).toBe(
      "11.135802467913580246",
    );
    expect(first.currency).toBe("BTC");
    expect(first.durationDays).toBe(30);
    expect(first.status).toBe(LoanStatus.PENDING);
    expect(d1.applyLoan).toHaveBeenCalledTimes(1);
  });

  it.each([
    { interestRate: '-0.01' },
    { interestRate: 'NaN' },
    { minAmount: '-1' },
    { maxAmount: '0.5' },
  ])('rejects corrupted financial terms from an otherwise active plan: %j', async (override) => {
    const d1: any = {
      getLoanApplication: jest.fn().mockResolvedValue(null),
      getLoanPlan: jest.fn().mockResolvedValue({
        id: 'plan-1', isActive: true, currency: 'BTC',
        durationDays: 30, interestRate: '0.1', minAmount: '1', maxAmount: '100',
        ...override,
      }),
      applyLoan: jest.fn(),
    };
    await expect(new LoanService({ isAvailable: () => false } as any, d1)
      .applyForLoan('user-1', '10', 30, 'doc', 'asset', 'key-safe', 'plan-1'))
      .rejects.toThrow('Loan plan financial terms are invalid');
    expect(d1.applyLoan).not.toHaveBeenCalled();
  });

  it("rejects a loan application whose duration differs from the selected plan", async () => {
    const d1: any = {
      getLoanApplication: jest.fn().mockResolvedValue(null),
      getLoanPlan: jest.fn().mockResolvedValue({
        id: "plan-1",
        isActive: true,
        currency: "BTC",
        durationDays: 30,
        interestRate: "0.1",
        minAmount: "1",
        maxAmount: "100",
      }),
      applyLoan: jest.fn(),
    };
    const service = new LoanService({ isAvailable: () => false } as any, d1);
    await expect(
      service.applyForLoan(
        "user-1",
        "10",
        31,
        "doc",
        "asset",
        "key-2",
        "plan-1",
      ),
    ).rejects.toThrow("Duration does not match the selected loan plan");
    expect(d1.applyLoan).not.toHaveBeenCalled();
  });

  it("rejects applications outside the selected plan limits", async () => {
    const d1: any = {
      getLoanApplication: jest.fn().mockResolvedValue(null),
      getLoanPlan: jest.fn().mockResolvedValue({
        id: "plan-1",
        isActive: true,
        currency: "BTC",
        durationDays: 30,
        interestRate: "0.1",
        minAmount: "1",
        maxAmount: "100",
      }),
      applyLoan: jest.fn(),
    };
    const service = new LoanService({ isAvailable: () => false } as any, d1);
    await expect(
      service.applyForLoan(
        "user-1",
        "101",
        30,
        "doc",
        "asset",
        "key-3",
        "plan-1",
      ),
    ).rejects.toThrow("Amount is outside loan plan limits");
    expect(d1.applyLoan).not.toHaveBeenCalled();
  });

  it("routes overdue loan transitions through D1", async () => {
    const d1: any = {
      markOverdueLoans: jest.fn().mockResolvedValue({ count: 2 }),
    };
    await expect(
      new LoanService({ isAvailable: () => false } as any, d1).markOverdue(),
    ).resolves.toEqual({ count: 2 });
  });

  it.each([
    [
      "approval",
      (service: LoanService) => service.approveLoan("loan-1", "key-1"),
      "approveLoan",
    ],
    [
      "repayment",
      (service: LoanService) => service.repay("user-1", "loan-1", "1", "key-1"),
      "repayLoan",
    ],
    [
      "rejection",
      (service: LoanService) => service.rejectLoan("loan-1", "key-1"),
      "rejectLoan",
    ],
  ])(
    "propagates D1 unavailability for financial loan %s without ORM access",
    async (_name, operation, method) => {
      const d1: any = {
        [method]: jest
          .fn()
          .mockRejectedValue(
            new Error("D1 financial authority is unavailable"),
          ),
      };
      const prisma: any = { $transaction: jest.fn() };
      await expect(
        operation(new LoanService({ isAvailable: () => false } as any, d1)),
      ).rejects.toThrow("D1 financial authority is unavailable");
      expect(d1[method]).toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('recovers the exact original loan intent for accepted short and opaque application keys', async () => {
    const d1: any = { getLoanApplication: jest.fn().mockResolvedValue({
      id: 'existing-loan', userId: 'user-1', status: LoanStatus.PENDING,
    }) };
    const service = new LoanService({ isAvailable: () => false } as any, d1);
    for (const key of ['key-1', 'opaque+loan/key=1']) {
      await expect(service.getApplicationByIntent('user-1', key))
        .resolves.toMatchObject({ id: 'existing-loan', userId: 'user-1' });
    }
    expect(d1.getLoanApplication).toHaveBeenCalledTimes(2);
    await expect(service.getApplicationByIntent('user-1', ' '.repeat(3)))
      .rejects.toThrow('Loan application idempotency key is invalid');
    await expect(service.getApplicationByIntent('user-1', 'a'.repeat(129)))
      .rejects.toThrow('Loan application idempotency key is invalid');
  });

  it("requires idempotency for D1 loan rejection", async () => {
    const d1: any = { rejectLoan: jest.fn() };
    const service = new LoanService({ isAvailable: () => false } as any, d1);
    await expect(service.rejectLoan("loan-1", "")).rejects.toThrow(
      "Idempotency key is required",
    );
    expect(d1.rejectLoan).not.toHaveBeenCalled();
  });
});
