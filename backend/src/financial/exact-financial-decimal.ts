import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../prisma/sqlite-client';

// Isolate financial arithmetic from Prisma's default 20 significant digits.
// Bounded plain representations (same 512-digit safety boundary as receipt
// reconciliation) allow exact sums/products without changing global Decimal.
export const ExactFinancialDecimal = Prisma.Decimal.clone({ precision: 2048 });

export function financialDecimal(value: string | number | Prisma.Decimal): Prisma.Decimal {
  const parsed = new Prisma.Decimal(value);
  const width = Math.max(1, parsed.e + 1) + parsed.decimalPlaces();
  if (!parsed.isFinite() || !Number.isFinite(width) || width > 512) {
    throw new BadRequestException('Financial decimal representation is invalid or too large');
  }
  return new ExactFinancialDecimal(parsed.toFixed());
}
