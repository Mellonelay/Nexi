import { BadRequestException } from "@nestjs/common";
import { Prisma } from "../prisma/sqlite-client";
import { miningPlanCurrentFingerprint } from "../mining/mining-plan-terms";
import type { SqliteFinancialCommandGateway } from "../sqlite/sqlite-financial-command.gateway";

export type AdminPlanMutationContext = {
  adminId: string;
  reason: string;
  idempotencyKey: string;
  expectedPlan?: string;
};

export function requireMiningPlanMutationContext(
  context?: AdminPlanMutationContext,
): AdminPlanMutationContext {
  if (
    [context?.adminId, context?.reason?.trim(), context?.idempotencyKey?.trim()].some(
      (value) => !value,
    )
  ) {
    throw new BadRequestException("Mining plan audit context is required");
  }
  return context;
}

// Fixed-order snapshots use the fields the Admin actually reviewed; no float conversion.
export function miningPlanReviewSnapshot(row: Record<string, unknown>): string {
  const terms = JSON.parse(miningPlanCurrentFingerprint(row)) as unknown[];
  return JSON.stringify([...terms,row.isActive === true || row.isActive === 1]);
}
export function loanPlanReviewSnapshot(row: Record<string, unknown>): string {
  return JSON.stringify([row.name, row.currency, row.durationDays, String(row.interestRate),
    String(row.minAmount), String(row.maxAmount), row.isActive === true || row.isActive === 1]);
}

export function canonicalMiningPlanPatch(data: Record<string, unknown>): Record<string, string | number | boolean> {
  const patch: Record<string, string | number | boolean> = {};
  for (const field of ["name", "currency", "lockupPeriod", "dailyYield", "minDeposit", "maxDeposit", "isActive"] as const) {
    const value = data[field];
    if (value === undefined) continue;
    if (value === null) throw new BadRequestException("Mining plan fields cannot be null");
    if (field === "name" || field === "currency") {
      patch[field] = field === "currency" ? String(value).trim().toUpperCase() : String(value).trim();
    } else if (field === "lockupPeriod") {
      patch[field] = Number(value);
    } else if (field === "isActive") {
      if (typeof value !== "boolean") throw new BadRequestException("Mining plan status must be boolean");
      patch[field] = value;
    } else {
      const decimal = new Prisma.Decimal(String(value));
      if (!decimal.isFinite() || decimal.isNegative()) throw new BadRequestException("Mining plan values are invalid");
      patch[field] = decimal.toString();
    }
  }
  return patch;
}

export function assertValidMiningPlanValues(
  dailyYield: Prisma.Decimal,
  minDeposit: Prisma.Decimal,
  maxDeposit: Prisma.Decimal,
  lockupPeriod?: number,
): void {
  const invalid = [
    dailyYield.isNegative(),
    minDeposit.isNegative(),
    maxDeposit.lt(minDeposit),
    lockupPeriod !== undefined && !Number.isInteger(lockupPeriod),
    lockupPeriod !== undefined && lockupPeriod < 1,
  ].some(Boolean);
  if (invalid) throw new BadRequestException("Mining plan values are invalid");
}

function hasPrismaSetValue(value: unknown): value is { set: unknown } {
  return value !== null && typeof value === "object" && "set" in value;
}

export function miningPlanDecimalPatch(data: any): any {
  const patch: any = { ...data };
  for (const [field, decimalField] of [
    ["dailyYield", "dailyYieldDecimal"],
    ["minDeposit", "minDepositDecimal"],
    ["maxDeposit", "maxDepositDecimal"],
  ]) {
    const value = data[field];
    if (value === undefined) continue;
    const decimal = new Prisma.Decimal(String(hasPrismaSetValue(value) ? value.set : value)).toString();
    patch[field] = hasPrismaSetValue(value) ? { set: decimal } : decimal;
    patch[decimalField] = decimal;
  }
  return patch;
}

function miningPlanPatchedValue(value: unknown, fallback: unknown): unknown {
  if (value === undefined) return fallback;
  if (!hasPrismaSetValue(value)) return value;
  return value.set;
}

function miningPlanDecimal(value: unknown, fallback: unknown): Prisma.Decimal {
  return new Prisma.Decimal(String(miningPlanPatchedValue(value, fallback)));
}

export async function updateSqliteMiningPlan(input: {
  d1: SqliteFinancialCommandGateway;
  id: string;
  data: any;
  context: AdminPlanMutationContext;
}) {
  const { d1, id, data, context } = input;
  const requestPatch = canonicalMiningPlanPatch(data);
  const intent = { id, ...context, requestPatch };
  const prior = await d1.findAdminMiningPlanUpdateReceipt(intent);
  if (prior) return prior;
  const existing = await d1.getMiningPlan(id);
  if (!existing || (context.expectedPlan !== undefined && miningPlanReviewSnapshot(existing) !== context.expectedPlan))
    return d1.rejectAdminMiningPlanUpdate(intent);
  if (context.idempotencyKey.startsWith("configuration:") && context.expectedPlan === undefined)
    return d1.rejectAdminMiningPlanUpdate(intent);
  const dailyYield = miningPlanDecimal(
    requestPatch.dailyYield,
    existing.dailyYieldDecimal ?? existing.dailyYield,
  );
  const minDeposit = miningPlanDecimal(
    requestPatch.minDeposit,
    existing.minDepositDecimal ?? existing.minDeposit,
  );
  const maxDeposit = miningPlanDecimal(
    requestPatch.maxDeposit,
    existing.maxDepositDecimal ?? existing.maxDeposit,
  );
  const lockupPeriod = Number(requestPatch.lockupPeriod ?? existing.lockupPeriod);
  try { assertValidMiningPlanValues(dailyYield, minDeposit, maxDeposit, lockupPeriod); }
  catch (error) {
    if (!(error instanceof BadRequestException)) throw error;
    return d1.rejectAdminMiningPlanUpdate(intent);
  }
  return d1.updateMiningPlan({
    id,
    name: String(requestPatch.name ?? existing.name).trim(),
    currency: String(requestPatch.currency ?? existing.currency).trim().toUpperCase(),
    lockupPeriod,
    dailyYield: dailyYield.toString(),
    minDeposit: minDeposit.toString(),
    maxDeposit: maxDeposit.toString(),
    isActive:
      requestPatch.isActive === undefined
        ? Boolean(Number(existing.isActive))
        : Boolean(requestPatch.isActive),
    adminId: context.adminId,
    reason: context.reason,
    idempotencyKey: context.idempotencyKey,
    expectedPlan: context.expectedPlan,
    requestPatch,
    expectedRow: existing,
  });
}
