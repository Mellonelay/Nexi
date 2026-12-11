/** Fail closed: a missing or malformed ledger projection cannot become a verified zero. */
export function sumVerifiedWalletBalances(values: readonly unknown[]): string | null {
  if (!values.length) return null;
  const parts: Array<{ whole: string; fraction: string }> = [];
  let scale = 0;
  for (const value of values) {
    if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) return null;
    const [whole, fraction = ''] = value.split('.');
    parts.push({ whole, fraction });
    scale = Math.max(scale, fraction.length);
  }
  const total = parts.reduce(
    (sum, { whole, fraction }) => sum + BigInt(whole + fraction.padEnd(scale, '0')),
    BigInt(0),
  );
  const divisor = BigInt(10) ** BigInt(scale);
  const remainder = (total % divisor).toString().padStart(scale, '0').replace(/0+$/, '');
  return remainder ? `${total / divisor}.${remainder}` : String(total / divisor);
}
