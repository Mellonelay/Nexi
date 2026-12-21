// Display only: preserve the original decimal for validation and submission.
export function displayWalletAmount(value: string | null | undefined): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value?.trim() ?? '');
  if (!match) return '—';
  const whole = match[2].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (match[3] ?? '').replace(/0+$/, '');
  return match[1] + whole + (fraction ? '.' + fraction : '');
}


// Spendable amounts use native asset units. Only the displayed text is shortened.
export function displaySpendableAmount(value: string | null | undefined, asset: string): string {
  return displayCompactWalletAmount(value, asset === 'USDT' ? 4 : asset === 'BTC' || asset === 'ETH' ? 8 : 6);
}

export function displayCompactWalletAmount(value: string | null | undefined, decimals: number): string {
  const exact = displayWalletAmount(value);
  const [whole, fraction = ''] = exact.split('.');
  if (fraction.length <= decimals) return exact;
  const visible = fraction.slice(0, decimals).replace(/0+$/, '');
  if ((whole === '0' || whole === '-0') && !visible) return (whole === '-0' ? '−' : '') + '<0.' + '0'.repeat(decimals - 1) + '1';
  return whole + (visible ? '.' + visible : '');
}
