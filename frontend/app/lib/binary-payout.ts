// Review-only display arithmetic. Backend accepted configuration and SQLite
// settlement remain authoritative. Do not use IEEE754 stake multiplication.
const SCALE = BigInt(10) ** BigInt(18);

// Accept a trusted rate's equivalent decimal spelling, including a number
// serialized in exponent form. No mantissa conversion through Number.
export function normalizeBinaryPositiveDecimal(value: unknown, maxFractionDigits = 18): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const raw=String(value).trim();
  if (raw.length>512) return null;
  const match=/^(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if(!match)return null;
  const exp=Number(match[3]??0);
  if(!Number.isSafeInteger(exp)||Math.abs(exp)>512)return null;
  const digits=match[1]+(match[2]??'');
  const at=match[1].length+exp;
  const plain=at<=0?'0.'+'0'.repeat(-at)+digits:at>=digits.length?digits+'0'.repeat(at-digits.length):digits.slice(0,at)+'.'+digits.slice(at);
  const [w,f='']=plain.split('.');
  const whole=w.replace(/^0+(?=\d)/,'');
  const fraction=f.replace(/0+$/,'');
  const normalized=fraction?whole+'.'+fraction:whole;
  return fraction.length<=maxFractionDigits&&normalized.length<=512&&/[1-9]/.test(normalized)?normalized:null;
}

export const normalizeBinaryPayoutRate = normalizeBinaryPositiveDecimal;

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
  const canonical = normalizeBinaryPayoutRate(payoutRate);
  const rate = canonical === null ? null : units(canonical);
  if (principal === null || rate === null || principal <= BigInt(0) || rate <= BigInt(0)) return null;
  // Payout means net profit multiplier. Return includes original stake.
  return decimal(principal + (principal * rate) / SCALE);
}

export function binaryPayoutPercent(payoutRate: number | string): string | null {
  const canonical = normalizeBinaryPayoutRate(payoutRate);
  const rate = canonical === null ? null : units(canonical);
  return rate !== null && rate > BigInt(0) ? decimal(rate * BigInt(100)) : null;
}
