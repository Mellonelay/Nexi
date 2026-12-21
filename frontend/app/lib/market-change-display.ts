// Format only; keep market data and freshness decisions with the caller.
export function marketChangeDisplay(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return { text: '—', tone: 'neutral' } as const;
  const rounded = Number(value.toFixed(2));
  return {
    text: (rounded < 0 ? '−' : rounded > 0 ? '+' : '') + Math.abs(rounded).toFixed(2) + '%',
    tone: rounded < 0 ? 'negative' : rounded > 0 ? 'positive' : 'neutral',
  } as const;
}
