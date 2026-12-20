// Group authoritative decimal strings without converting them to floating point.
export const formatMarketDecimal = (value: string, preserveFraction = false, minimumFractionDigits = 0) => {
  const parts = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(value);
  if (!parts) return '—';
  const digits = parts[1] + (parts[2] ?? '');
  const point = parts[1].length + Number(parts[3] ?? 0);
  if (!Number.isSafeInteger(point) || Math.abs(point) > 100) return '—';
  const wholeValue = point <= 0 ? '0' : digits.slice(0, point).padEnd(point, '0');
  const fractionValue = point < 0 ? '0'.repeat(-point) + digits : digits.slice(point);
  const whole = (wholeValue.replace(/^0+(?=\d)/, '') || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const minimum = Number.isInteger(minimumFractionDigits) && minimumFractionDigits >= 0 && minimumFractionDigits <= 12 ? minimumFractionDigits : 0;
  const fraction = (preserveFraction ? fractionValue : fractionValue.replace(/0+$/, '')).padEnd(minimum, '0');
  return fraction ? whole + '.' + fraction : whole;
};
