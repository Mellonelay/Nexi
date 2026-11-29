/** Exact ordinary-value projection for aggregate Binary Ledger balances. */
/** @param {Record<string, unknown>} balance */
export function standardBinaryBalance(balance) {
  const decimal = /^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,18})?$/;
  if (typeof balance.available !== 'string' || !decimal.test(balance.available)
      || typeof balance.locked !== 'string' || !decimal.test(balance.locked)
      || typeof balance.syntheticAvailable !== 'string' || !decimal.test(balance.syntheticAvailable)
      || typeof balance.syntheticLocked !== 'string' || !decimal.test(balance.syntheticLocked)) {
    return null;
  }
  return {
    available: subtractDecimal(balance.available, balance.syntheticAvailable),
    locked: subtractDecimal(balance.locked, balance.syntheticLocked),
  };
}

function subtractDecimal(minuend, subtrahend) {
  const parse = (value) => {
    const [whole, fraction = ''] = value.split('.');
    return { whole, fraction };
  };
  const left = parse(minuend);
  const right = parse(subtrahend);
  const scale = Math.max(left.fraction.length, right.fraction.length);
  const leftValue = BigInt(left.whole + left.fraction.padEnd(scale, '0'));
  const rightValue = BigInt(right.whole + right.fraction.padEnd(scale, '0'));
  if (rightValue > leftValue) throw new Error('Synthetic Binary partition exceeds its aggregate balance.');
  const value = leftValue - rightValue;
  const divisor = BigInt(10) ** BigInt(scale);
  const whole = value / divisor;
  const fraction = scale ? String(value % divisor).padStart(scale, '0').replace(/0+$/, '') : '';
  return fraction ? `${whole}.${fraction}` : String(whole);
}
