import { Prisma } from "../prisma/sqlite-client";

/** Plain exact representation, bounded before allocation; never converts money to Number. */
export function miningPlanPlainTerm(value: unknown, maxChars = 512): string {
  const decimal = new Prisma.Decimal(String(value));
  const places = decimal.decimalPlaces();
  const size = Math.max(1,decimal.e+1) + (places > 0 ? 1+places : 0);
  if (!decimal.isFinite() || decimal.isNegative() || !Number.isSafeInteger(size) || size > maxChars)
    throw new RangeError("Mining plan terms exceed supported exact representation");
  return decimal.toFixed();
}

export function miningPlanReviewFingerprint(snapshot: Record<string,unknown>): string {
  return JSON.stringify([snapshot.name,snapshot.currency,Number(snapshot.lockupPeriod),
    miningPlanPlainTerm(snapshot.dailyYield),miningPlanPlainTerm(snapshot.minDeposit),miningPlanPlainTerm(snapshot.maxDeposit)]);
}

export function miningPlanCurrentFingerprint(row: Record<string,unknown>): string {
  return miningPlanReviewFingerprint({
    ...row,dailyYield:row.dailyYieldDecimal ?? row.dailyYield,
    minDeposit:row.minDepositDecimal ?? row.minDeposit,maxDeposit:row.maxDepositDecimal ?? row.maxDeposit,
  });
}

export function miningPlanOriginalMatches(row: Record<string,unknown>, expectedTerms?: string): boolean {
  if (expectedTerms === undefined) return true; // exact legacy replay remains supported
  try {
    return typeof row.planSnapshot === "string" &&
      miningPlanReviewFingerprint(JSON.parse(row.planSnapshot) as Record<string,unknown>) === expectedTerms;
  } catch { return false; } // never reconstruct missing accepted terms
}

export function miningPlanWritable(payload: {dailyYield:string;minDeposit:string;maxDeposit:string;lockupPeriod:number}): boolean {
  try {
    const min = miningPlanPlainTerm(payload.minDeposit,80);
    const max = miningPlanPlainTerm(payload.maxDeposit,80);
    miningPlanPlainTerm(payload.dailyYield,80);
    return new Prisma.Decimal(min).lte(max) && Number.isSafeInteger(payload.lockupPeriod) && payload.lockupPeriod > 0 &&
      Number.isFinite(new Date(Date.now()+payload.lockupPeriod*86400000).getTime());
  } catch { return false; }
}
