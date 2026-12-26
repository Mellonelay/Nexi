import { Prisma } from '../prisma/sqlite-client';

// Use exact fill notionals for accounting, not displayed weighted prices.
export function marginPnlAtMark(direction: 'LONG' | 'SHORT', quantity: Prisma.Decimal, entryNotional: Prisma.Decimal, markPrice: Prisma.Decimal): Prisma.Decimal {
  const delta = markPrice.mul(quantity).sub(entryNotional);
  return (direction === 'LONG' ? delta : delta.negated()).toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN);
}

// Closing SHORT quantities may include accrued base-asset interest. Apply the
// closing fill-weighted price to the original position quantity and truncate
// the rational result only once, at the existing final 18-place boundary.
const Rational = Prisma.Decimal.clone({ precision: 4096 });
export function marginPnlFromFills(direction: 'LONG' | 'SHORT', quantity: Prisma.Decimal, entryNotional: Prisma.Decimal, closeNotional: Prisma.Decimal, closeQuantity: Prisma.Decimal): Prisma.Decimal {
  if (!closeQuantity.gt(0)) throw new Error('Closing fill quantity must be positive');
  const numerator = new Rational(closeNotional.toFixed()).mul(quantity.toFixed()).sub(new Rational(entryNotional.toFixed()).mul(closeQuantity.toFixed()));
  const signed = direction === 'LONG' ? numerator : numerator.negated();
  const scale = '1000000000000000000';
  return signed.mul(scale).divToInt(closeQuantity.toFixed()).div(scale);
}

export function simpleInterest(principal: Prisma.Decimal, annualRate: Prisma.Decimal, elapsedSeconds: number): Prisma.Decimal {
  if (!Number.isInteger(elapsedSeconds) || elapsedSeconds < 0) throw new Error('Elapsed seconds must be a non-negative integer');
  if (annualRate.isNegative() || principal.isNegative()) throw new Error('Interest inputs cannot be negative');
  return principal.mul(annualRate).mul(elapsedSeconds).div(31_536_000).toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN);
}

export function isLiquidatable(collateral: Prisma.Decimal, unrealizedPnl: Prisma.Decimal, interest: Prisma.Decimal, maintenanceRatio: Prisma.Decimal): boolean {
  if (maintenanceRatio.isNegative() || maintenanceRatio.gte(1)) throw new Error('Maintenance ratio must be between 0 and 1');
  const equity = collateral.add(unrealizedPnl).sub(interest);
  return equity.lte(collateral.mul(maintenanceRatio));
}
