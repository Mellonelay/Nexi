import type { Candle } from './market-data';

export type IndicatorPoint = { time: number; value: number };

const closeValues = (candles: Candle[]) => candles.map((candle) => candle.close);

export function simpleMovingAverage(candles: Candle[], period: number): IndicatorPoint[] {
  if (period <= 0 || candles.length < period) return [];
  const points: IndicatorPoint[] = [];
  let sum = 0;
  for (let index = 0; index < candles.length; index += 1) {
    sum += candles[index].close;
    if (index >= period) sum -= candles[index - period].close;
    if (index >= period - 1) points.push({ time: candles[index].time, value: sum / period });
  }
  return points;
}

export function exponentialMovingAverage(candles: Candle[], period: number): IndicatorPoint[] {
  if (period <= 0 || candles.length < period) return [];
  const multiplier = 2 / (period + 1);
  const seed = candles.slice(0, period).reduce((sum, candle) => sum + candle.close, 0) / period;
  let ema = seed;
  const points: IndicatorPoint[] = [{ time: candles[period - 1].time, value: ema }];

  for (let index = period; index < candles.length; index += 1) {
    ema = (candles[index].close - ema) * multiplier + ema;
    points.push({ time: candles[index].time, value: ema });
  }

  return points;
}

export function relativeStrengthIndexSeries(candles: Candle[], period = 14): IndicatorPoint[] {
  if (!Number.isInteger(period) || period <= 0 || candles.length <= period) return [];
  const closes = closeValues(candles);
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const delta = closes[i] - closes[i - 1];
    gains += Math.max(delta, 0); losses += Math.max(-delta, 0);
  }
  let averageGain = gains / period, averageLoss = losses / period;
  const value = () => averageLoss === 0 ? averageGain === 0 ? 50 : 100 : 100 - 100 / (1 + averageGain / averageLoss);
  const points = [{ time: candles[period].time, value: value() }];
  for (let i = period + 1; i < closes.length; i++) {
    const delta = closes[i] - closes[i - 1];
    averageGain = (averageGain * (period - 1) + Math.max(delta, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-delta, 0)) / period;
    points.push({ time: candles[i].time, value: value() });
  }
  return points;
}

export function relativeStrengthIndex(candles: Candle[], period = 14): number | null {
  return relativeStrengthIndexSeries(candles, period).at(-1)?.value ?? null;
}

export function bollingerBands(candles: Candle[], period = 20, multiplier = 2) {
  const upper: IndicatorPoint[] = [];
  const middle: IndicatorPoint[] = [];
  const lower: IndicatorPoint[] = [];
  for (let index = period - 1; index < candles.length; index += 1) {
    const window = candles.slice(index - period + 1, index + 1);
    const average = window.reduce((sum, candle) => sum + candle.close, 0) / period;
    const variance = window.reduce((sum, candle) => sum + ((candle.close - average) ** 2), 0) / period;
    const deviation = Math.sqrt(variance) * multiplier;
    const time = candles[index].time;
    upper.push({ time, value: average + deviation });
    middle.push({ time, value: average });
    lower.push({ time, value: average - deviation });
  }

  return { upper, middle, lower };
}

export function macdSeries(candles: Candle[]) {
  const fast = exponentialMovingAverage(candles, 12);
  const slow = exponentialMovingAverage(candles, 26);
  const fastByTime = new Map(fast.map(point => [point.time, point.value]));
  const macdPoints = slow.flatMap(point => {
    const fastValue = fastByTime.get(point.time);
    return fastValue === undefined ? [] : [{ time: point.time, value: fastValue - point.value }];
  });
  if (macdPoints.length < 9) return [];
  let signal = macdPoints.slice(0, 9).reduce((sum, point) => sum + point.value, 0) / 9;
  const points = [{ time: macdPoints[8].time, macd: macdPoints[8].value, signal, histogram: macdPoints[8].value - signal }];
  for (let i = 9; i < macdPoints.length; i++) {
    const point = macdPoints[i];
    signal = (point.value - signal) * 0.2 + signal;
    points.push({ time: point.time, macd: point.value, signal, histogram: point.value - signal });
  }
  return points;
}

export function movingAverageConvergenceDivergence(candles: Candle[]) {
  const last = macdSeries(candles).at(-1);
  return last ? { macd: last.macd, signal: last.signal, histogram: last.histogram } : null;
}

export function latestChartMetrics(candles: Candle[]) {
  const latest = candles.at(-1) ?? null;
  return {
    latest,
    rsi: relativeStrengthIndex(candles),
    macd: movingAverageConvergenceDivergence(candles),
  };
}
