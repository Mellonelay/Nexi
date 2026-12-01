/**
 * Exact stake-range validation for the Admin Options policy editor.
 * Backend Prisma.Decimal is authoritative; this is only a no-rounding UI guard.
 */
const MONEY_DECIMAL = /^(0|[1-9][0-9]*)(?:\.([0-9]{1,18}))?$/;

function exactUnits(value: string): bigint | null {
  const match = MONEY_DECIMAL.exec(value);
  if (!match) return null;
  return BigInt(match[1]) * BigInt(10) ** BigInt(18)
    + BigInt((match[2] ?? '').padEnd(18, '0'));
}

export function validBinaryStakeBounds(minimum: string, maximum: string): boolean {
  const min = exactUnits(minimum);
  const max = exactUnits(maximum);
  return min !== null && max !== null && min > BigInt(0) && max >= min;
}
