import type { Candle } from "./market-data";

// The prior last bar may be corrected as the next bar opens. A prefix match
// alone cannot establish this relationship (especially for a one-bar history).
export function classifyChartWindow(previous: readonly Candle[], next: readonly Candle[], sameKey: boolean) {
  if (!sameKey || !previous.length || !next.length) return "replace";
  const last = previous[previous.length - 1];
  const latest = next[next.length - 1];
  const sameBar = (a: Candle, b: Candle) => a.time === b.time && a.open === b.open
    && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
  const prefix = (a: readonly Candle[], b: readonly Candle[]) =>
    a.length === b.length && a.every((bar, index) => sameBar(bar, b[index]));
  if (next.length === previous.length && last.time === latest.time
      && prefix(previous.slice(0, -1), next.slice(0, -1))) return "latest";
  if (next.length === previous.length + 1 && next[next.length - 2].time === last.time
      && latest.time > last.time && prefix(previous.slice(0, -1), next.slice(0, -2))) return "append";
  return "replace";
}

// Historical inspection must not mix the selected bar's OHLC with future indicators.
export function chartInspectionWindow(candles: Candle[], time?: number): Candle[] {
  if (time === undefined) return candles;
  const index = candles.findIndex((bar) => bar.time === time);
  return index < 0 || index === candles.length - 1 ? candles : candles.slice(0, index + 1);
}

// Native v5.3 uses an inclusive logical range: count = to - from + 1.
// Negative logical indices retain empty space instead of inventing price bars.
export function initialChartLogicalRange(
  barCount: number,
  plotWidth: number,
  densityProfile: 'mobile' | 'desktop',
  latestLogicalIndex = barCount - 1,
) {
  if (!Number.isInteger(barCount) || barCount <= 0 || !Number.isFinite(plotWidth) || plotWidth <= 0 ||
      !Number.isInteger(latestLogicalIndex) || latestLogicalIndex < 0) return null;
  const spacing = densityProfile === 'mobile' ? 6 : 8;
  const slots = plotWidth / spacing;
  // A transient/collapsed plot cannot fit the native minimum visible bars and two blank slots.
  if (slots < Math.min(2, barCount) + 2) return null;
  const to = latestLogicalIndex + 2;
  return { spacing, from: to - slots + 1, to };
}
