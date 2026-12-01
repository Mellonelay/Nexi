// Review-only display arithmetic. Backend accepted configuration and SQLite
// settlement remain authoritative. Do not use IEEE754 stake multiplication.
const SCALE = BigInt(10) ** BigInt(18);

const units = (value: string): bigint | null => {
  const match = /^(0|[1-9][0-9]*)(?:\.([0-9]{1,18}))?$/.exec(value.trim());
  if (!match) return null;
  return BigInt(match[1]) * SCALE + BigInt((match[2] ?? '').padEnd(18, '0'));
};

const decimal = (value: bigint): string => {
  const whole = value / SCALE;
  const fraction = (value % SCALE).toString().padStart(18, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : String(whole);
};

export function binaryPotentialReturn(stake: string, payoutRate: number | string): string | null {
  const principal = units(stake);
  const rate = units(String(payoutRate));
  if (principal === null || rate === null || principal <= BigInt(0) || rate <= BigInt(0)) return null;
  // Payout means net profit multiplier. Return includes original stake.
  return decimal(principal + (principal * rate) / SCALE);
}

export function binaryPayoutPercent(payoutRate: number | string): string | null {
  const rate = units(String(payoutRate));
  return rate !== null && rate > BigInt(0) ? decimal(rate * BigInt(100)) : null;
}
