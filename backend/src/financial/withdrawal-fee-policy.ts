import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../prisma/sqlite-client';
import { assertNonNegativeDecimal, assertPositiveDecimal } from '../gate2/gate2-rules';

// Percentage points: '2' means 2%, not 0.02 asset units or a fraction.
// The accepted fee is an asset amount, rounded down to the existing 18
// fractional-digit financial contract; the original stored fee is immutable.
export function withdrawalFeePercent(value: string): Prisma.Decimal {
  const percent = assertNonNegativeDecimal(value);
  if (percent.gt(100)) throw new BadRequestException('Withdrawal fee percentage must be between 0 and 100');
  return percent;
}

export function calculateWithdrawalFee(amountValue: string, percentValue: string): Prisma.Decimal {
  const amount = assertPositiveDecimal(amountValue);
  const percent = withdrawalFeePercent(percentValue);
  return amount.mul(percent).div(100).toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN);
}
