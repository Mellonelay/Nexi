// Display only: preserve the original decimal for validation and submission.
export function displayWalletAmount(value: string | null | undefined): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value?.trim() ?? '');
  if (!match) return '—';
  const whole = match[2].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (match[3] ?? '').replace(/0+$/, '');
  return match[1] + whole + (fraction ? '.' + fraction : '');
}
