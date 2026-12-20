"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  type AreaData,
  type CandlestickData,
  ColorType,
  createChart,
  type HistogramData,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type LineData,
  LineSeries,
  LineStyle,
  type Time,
  type UTCTimestamp,
  type WhitespaceData,
} from "lightweight-charts";
import {
  bollingerBands,
  exponentialMovingAverage,
  latestChartMetrics,
  relativeStrengthIndexSeries,
  macdSeries,
  simpleMovingAverage,
} from "../lib/market-indicators";
import { marketChartDisplayStatus, type Candle, type MarketDataStatus, type ReferencePriceFormat } from "../lib/market-data";

import { classifyChartWindow, chartInspectionWindow, initialChartLogicalRange } from "../lib/chart-window";
import { findAsset } from "../lib/asset-registry";
import { hapticFeedback } from "../lib/haptics";

export type ChartPositionContext = Readonly<{
  id: string;
  symbol: string;
  entryPrice: string;
  expiresAt: string | null;
  simulated: boolean;
}>;

interface TradingChartProps {
  symbol: string;
  type: "binary" | "spot" | "asset";
  interval?: string;
  candles?: Candle[];
  status?: MarketDataStatus;
  historicalObservedAt?: number;
  onRetry?: () => void;
  referencePriceFormat?: ReferencePriceFormat;
  showIndicatorControls?: boolean;
  positionContext?: ChartPositionContext;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}

type IndicatorKey = "MA" | "EMA" | "BOLL" | "RSI" | "MACD" | "VOL";
const INDICATORS: IndicatorKey[] = ["MA", "EMA", "BOLL", "RSI", "MACD", "VOL"];
const EMPTY_CANDLES: Candle[] = [];

const lineData = (
  points: Array<{ time: number; value: number }>,
): LineData<Time>[] =>
  points.map((point) => ({
    time: point.time as UTCTimestamp,
    value: point.value,
  }));
const formatMetric = (value: number | null | undefined, precision?: number) => {
  if (value == null || !Number.isFinite(value)) return "—";
  const digits = precision ?? (Math.abs(value) >= 100 ? 2 : 6);
  if (value !== 0 && Math.abs(value) < 0.5 * 10 ** -digits) {
    return value.toLocaleString("en-US", { maximumSignificantDigits: 8 });
  }
  return value.toLocaleString("en-US", {
    minimumFractionDigits: precision ?? 0,
    maximumFractionDigits: digits,
  });
};

const marketStateCopy: Record<
  Exclude<ReturnType<typeof marketChartDisplayStatus>, "LIVE">,
  [string, string]
> = {
  LOADING: [
    "Loading market data",
    "The chart will appear shortly.",
  ],
  CLOSED: ["Closed", "Market data is unavailable."],
  STALE: ["Market data unavailable", "Waiting for a current market update."],
  CONNECTION_LOST: ["Reconnecting", "Waiting for the market connection to recover."],
  ERROR: ["Error", "The chart could not be loaded. Refresh the page to try again."],
};

function ChartMetricsRail({
  latest,
  pricePrecision,
  rsi,
  macdHistogram,
  activeIndicators,
  overlays,
}: {
  latest: ReturnType<typeof latestChartMetrics>["latest"];
  pricePrecision?: number;
  rsi: number | null;
  macdHistogram: number | null;
  activeIndicators: Set<IndicatorKey>;
  overlays: { ma20: number | undefined; ema20: number | undefined; ema50: number | undefined };
}) {
  const hasCompactIndicatorValues = (["RSI", "MA", "EMA", "MACD"] as const).some((indicator) => activeIndicators.has(indicator));
  return (
    <div className="nexi-chart-values min-w-0 shrink-0 border-b border-violet-300/10 bg-[#080720] px-3 py-2 text-xs tabular-nums">
      <dl className="nexi-chart-ohlc gap-x-3 gap-y-1" aria-label="Candle open, high, low and close">
        {([["Open", latest?.open], ["High", latest?.high], ["Low", latest?.low], ["Close", latest?.close]] as const).map(([label, value]) =>
          <div key={label} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-1">
            <dt className="text-[#C3BBD0]">{label}</dt>
            <dd className="min-w-0 break-words font-medium text-[#F8F6FF]">{formatMetric(value, pricePrecision)}</dd>
          </div>)}
      </dl>
      {activeIndicators.size > 0 && <div role="region" aria-label="Active indicator values" tabIndex={0} className={hasCompactIndicatorValues ? "nexi-chart-rail mt-1 flex min-w-0 items-center gap-3 overflow-x-auto whitespace-nowrap py-1" : "nexi-chart-rail mt-1 hidden min-w-0 items-center gap-3 overflow-x-auto whitespace-nowrap py-1 md:flex"}>
      {activeIndicators.has("RSI") && <span className="ml-auto text-[#8C8299]">RSI 14 <b className="font-medium text-[#48C0CC]">{rsi === null ? "—" : rsi.toFixed(1)}</b></span>}
      {activeIndicators.has("MA") && <span className="shrink-0 text-[#F4D35E]">MA(20) <b className="font-medium">{formatMetric(overlays.ma20)}</b></span>}
      {activeIndicators.has("EMA") && <><span className="shrink-0 text-[#A995FF]">EMA(20) <b className="font-medium">{formatMetric(overlays.ema20)}</b></span><span className="shrink-0 text-[#48C0CC]">EMA(50) <b className="font-medium">{formatMetric(overlays.ema50)}</b></span></>}
      {activeIndicators.has("BOLL") && <span className="hidden text-[#CFC4FF] md:inline">BOLL</span>}
      {activeIndicators.has("VOL") && <span className="hidden text-[#8C8299] md:inline">VOL</span>}
      {activeIndicators.has("MACD") && <span className="text-[#8C8299]">MACD histogram <b className={`font-medium ${macdHistogram !== null && macdHistogram >= 0 ? "text-[#98FCE4]" : "text-[#FF9CB0]"}`}>{macdHistogram === null ? "—" : macdHistogram.toFixed(2)}</b></span>}
      </div>}
    </div>
  );
}

function ChartIndicatorRail({ activeIndicators, onToggle }: { activeIndicators: Set<IndicatorKey>; onToggle: (indicator: IndicatorKey) => void }) {
  return (
    <details className="nexi-chart-indicators min-w-0 border-t border-violet-300/10 bg-black/10">
      <summary className="min-h-11 cursor-pointer px-3 py-3 text-xs font-semibold text-[#C3BBD0]">Indicators{activeIndicators.size ? " · " + activeIndicators.size + " active" : ""}</summary>
      <div role="group" aria-label="Chart indicators" className="flex min-w-0 flex-wrap gap-1 px-2 pb-2">
      {INDICATORS.map((indicator) => {
        const active = activeIndicators.has(indicator);
        return <button key={indicator} type="button" aria-pressed={active} onClick={(event) => { if (event.nativeEvent.isTrusted) hapticFeedback("selection"); onToggle(indicator); }} className="nexi-interactive flex min-h-11 min-w-11 shrink-0 items-center justify-center px-1 text-xs font-semibold focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B996FF] focus-visible:outline-offset-[-2px]"><span className={`flex min-h-8 w-full max-w-12 items-center justify-center rounded-md border px-0.5 md:min-h-11 md:max-w-none md:px-0.5 ${active ? "border-violet-300/30 bg-[#2A1742] text-white" : "border-transparent text-[#8C8299] hover:text-white"}`}>{indicator}</span></button>;
      })}
      </div>
    </details>
  );
}

function updateSeriesAtTime<T extends { time: Time }>(
  series: { update: (point: T) => void } | null,
  points: readonly T[],
  time: number,
) {
  const point = points.find((entry) => Number(entry.time) === time);
  if (series && point) series.update(point);
}

function seriesSynchronization<T extends { time: Time }>(
  series: { update: (point: T) => void; setData: (points: T[]) => void } | null,
  points: T[],
) {
  return {
    updateAt: (time: number) => updateSeriesAtTime(series, points, time),
    updateLatest: () => {
      const point = points.at(-1);
      if (series && point) series.update(point);
    },
    replace: () => series?.setData(points),
  };
}

type ChartSeriesRef<T extends SeriesType> = { current: ISeriesApi<T> | null };

function reconcileOptionalPane<T extends SeriesType>(
  chart: IChartApi, ref: ChartSeriesRef<T>, enabled: boolean, create: () => ISeriesApi<T>,
) {
  if (enabled === Boolean(ref.current)) return false;
  if (ref.current) {
    chart.removeSeries(ref.current);
    ref.current = null;
  } else {
    ref.current = create();
  }
  return true;
}

function reconcileMacdPane(chart: IChartApi, refs: {
  histogram: ChartSeriesRef<"Histogram">;
  line: ChartSeriesRef<"Line">;
  signal: ChartSeriesRef<"Line">;
}, enabled: boolean) {
  if (enabled === Boolean(refs.histogram.current)) return false;
  if (enabled) {
    const histogram = chart.addSeries(HistogramSeries, { title: "MACD histogram", priceLineVisible: false }, chart.panes().length);
    refs.histogram.current = histogram;
    const paneIndex = histogram.getPane().paneIndex();
    refs.line.current = chart.addSeries(LineSeries, { title: "MACD 12/26", color: "#48C0CC", lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, paneIndex);
    refs.signal.current = chart.addSeries(LineSeries, { title: "Signal 9", color: "#F4D35E", lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, paneIndex);
  } else {
    // Remove the lines first; the final removal releases their native pane.
    for (const ref of [refs.line, refs.signal, refs.histogram]) {
      if (ref.current) chart.removeSeries(ref.current);
      ref.current = null;
    }
  }
  return true;
}

type ChartViewSnapshot = { key: string; range: { from: Time; to: Time }; offset: number; following: boolean };
type ChartTimeScale = ReturnType<IChartApi["timeScale"]>;

function captureChartView(scale: ChartTimeScale, key: string, latestTime: number): ChartViewSnapshot | null {
  const range = scale.getVisibleRange();
  if (!range) return null;
  return { key, range, offset: scale.scrollPosition(), following: Number(range.to) >= latestTime };
}

function restoreChartView(scale: ChartTimeScale, view: ChartViewSnapshot | null, candles: Candle[], fitted: boolean) {
  if (!view || !candles.length) return false;
  if (view.following) {
    const rightOffset = view.offset;
    scale.scrollToPosition(rightOffset, false);
    return true;
  }
  const from = Math.max(Number(view.range.from), candles[0].time);
  const to = Math.min(Number(view.range.to), candles[candles.length - 1].time);
  if (from < to) {
    scale.setVisibleRange({ from: from as UTCTimestamp, to: to as UTCTimestamp });
    return true;
  }
  // A fully evicted inspected range cannot be restored. Retain density.
  if (fitted) scale.scrollToRealTime();
  return false;
}

function replaceChartHistory({
  scale, key, previousKey, previousLatestTime, fitted, saved, candles, replace,
}: {
  scale: ChartTimeScale; key: string; previousKey: string; previousLatestTime: number | undefined;
  fitted: boolean; saved: ChartViewSnapshot | null; candles: Candle[]; replace: () => void;
}) {
  const sameKey = previousKey === key;
  const currentView = sameKey && fitted && previousLatestTime !== undefined
    ? captureChartView(scale, key, previousLatestTime) : null;
  const view = currentView ?? (sameKey && saved?.key === key ? saved : null);
  replace();
  return {
    restored: restoreChartView(scale, view, candles, fitted),
    outageView: candles.length ? null : view,
  };
}

function updateChartSeriesWindow(
  candleSeries: ISeriesApi<"Candlestick">,
  candleData: CandlestickData<Time>[],
  secondarySeries: ReturnType<typeof seriesSynchronization>[],
  previousTime: number | undefined,
) {
  if (previousTime !== undefined) {
    updateSeriesAtTime(candleSeries, candleData, previousTime);
    for (const series of secondarySeries) series.updateAt(previousTime);
  }
  candleSeries.update(candleData[candleData.length - 1]);
  for (const series of secondarySeries) series.updateLatest();
}

function sizeChartPanes(chart: IChartApi) {
  // Native stretch factors retain the default 80/20 split for price + volume,
  // and give optional oscillator panes room without sharing a financial scale.
  chart.panes().forEach((pane, index) => pane.setStretchFactor(index === 0 ? 4 : 1));
}

function ChartStatusOverlay({ blocksChart, stateCopy, onRetry }: {
  blocksChart: [string, string] | false | null;
  stateCopy: [string, string] | null;
  onRetry?: () => void;
}) {
  const retry = onRetry && <button type="button" onClick={onRetry}
    className="min-h-11 rounded-md px-2 font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2">Retry chart</button>;
  return <>
    {blocksChart && <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--nexi-surface-execution)] px-6 text-center"><div><div role="status"><p className="text-sm font-semibold text-white">{blocksChart[0]}</p><p className="mt-1 max-w-xs text-xs leading-5 text-[var(--nexi-text-secondary)]">{blocksChart[1]}</p></div>{retry}</div></div>}
    {!blocksChart && stateCopy && !onRetry && <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-lg border border-amber-300/25 bg-[#15101D]/95 px-3 py-2 text-xs text-amber-100" role="status"><span className="font-semibold">{stateCopy[0]}.</span> {stateCopy[1]}</div>}
  </>;
}

export default function TradingChart({
  symbol,
  type,
  interval = "1m",
  candles = EMPTY_CANDLES,
  status = "UNAVAILABLE",
  historicalObservedAt,
  onRetry,
  referencePriceFormat,
  showIndicatorControls = type === "spot",
  positionContext,
  expanded: controlledExpanded,
  onExpandedChange,
}: TradingChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [inspection, setInspection] = useState<{ key: string; time: number } | null>(null);
  const [historyViewKey, setHistoryViewKey] = useState<string | null>(null);
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = controlledExpanded ?? localExpanded;
  const setExpanded = onExpandedChange ?? setLocalExpanded;
  const [keyboardAnnouncement, setKeyboardAnnouncement] = useState<{ key: string; text: string } | null>(null);
  const viewBeforeOutage = useRef<ChartViewSnapshot | null>(null);
  const chartKey = symbol + ":" + interval;
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const areaSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const macdLineRef = useRef<ISeriesApi<"Line"> | null>(null);
  const macdSignalRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ma20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bollUpperSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bollLowerSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const fittedKeyRef = useRef("");
  const fitGenerationRef = useRef(0);
  const scheduleInitialFitRef = useRef<(() => void) | null>(null);
  const renderedKeyRef = useRef("");
  const renderedCandlesRef = useRef<Candle[]>([]);
  const responsiveHeight = "min-h-0";
  const displayStatus = marketChartDisplayStatus(status);
  const registryPrecision = findAsset(symbol)?.precision;
  const pricePrecision = referencePriceFormat?.precision ?? (registryPrecision !== undefined && Number.isInteger(registryPrecision) && registryPrecision >= 0 && registryPrecision <= 12 ? registryPrecision : undefined);
  const priceMinMove = referencePriceFormat?.minMove ?? 10 ** -(pricePrecision ?? 2);
  const live = displayStatus === "LIVE";
  const hasHistoricalProvenance = historicalObservedAt !== undefined
    && Number.isFinite(historicalObservedAt) && historicalObservedAt > 0 && historicalObservedAt <= 8.64e15;
  const chartCandles = useMemo(() => {
    if (!live && !hasHistoricalProvenance) return [];
    const unique = new Map<number, Candle>();
    for (const candle of candles) {
      const { time, open, high, low, close, volume } = candle;
      if (!Number.isSafeInteger(time) || time <= 0 || time >= 1_000_000_000_000
        || ![open, high, low, close].every(Number.isFinite)
        || high < Math.max(open, close) || low > Math.min(open, close) || high < low) continue;
      // Bad optional volume must not erase a valid price candle.
      unique.set(time, volume !== undefined && (!Number.isFinite(volume) || volume < 0)
        ? { ...candle, volume: undefined } : candle);
    }
    return [...unique.values()].sort((left, right) => left.time - right.time).slice(-500);
  }, [candles, live, hasHistoricalProvenance]);
  const inspected = inspection?.key === chartKey ? chartCandles.find((bar) => bar.time === inspection.time) : undefined;
  const metricCandles = useMemo(() => chartInspectionWindow(chartCandles, inspected?.time), [chartCandles, inspected?.time]);
  const metrics = useMemo(() => latestChartMetrics(metricCandles), [metricCandles]);
  const overlays = useMemo(() => ({
    ma20: simpleMovingAverage(metricCandles, 20).at(-1)?.value,
    ema20: exponentialMovingAverage(metricCandles, 20).at(-1)?.value,
    ema50: exponentialMovingAverage(metricCandles, 50).at(-1)?.value,
  }), [metricCandles]);
  const [activeIndicators, setActiveIndicators] = useState<Set<IndicatorKey>>(
    () => new Set<IndicatorKey>(type === "spot" ? ["VOL"] : []),
  );
  const rsiPoints = useMemo(() => activeIndicators.has("RSI") ? relativeStrengthIndexSeries(chartCandles) : [], [activeIndicators, chartCandles]);
  const macdPoints = useMemo(() => activeIndicators.has("MACD") ? macdSeries(chartCandles) : [], [activeIndicators, chartCandles]);
  const oscillatorCount = Number(rsiPoints.length > 0) + Number(macdPoints.length > 0);
  const toggleIndicator = (indicator: IndicatorKey) => {
    setActiveIndicators((current) => {
      const next = new Set(current);
      if (next.has(indicator)) next.delete(indicator);
      else next.add(indicator);
      return next;
    });
  };

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;
    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: "#080720" },
        textColor: "#93A4BD",
        fontFamily: getComputedStyle(container).fontFamily || "monospace",
        fontSize: container.clientWidth < 640 ? 11 : 12,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(58,18,79,0.3)" },
        horzLines: { color: "rgba(58,18,79,0.3)" },
      },
      // Hidden mounted hosts can be zero-sized. Keep one tiny native canvas
      // until the measured host becomes positive; do not fit a 1px timeline.
      width: Math.max(1, container.clientWidth),
      height: Math.max(1, container.clientHeight),
      rightPriceScale: {
        borderColor: "rgba(139,92,246,0.18)",
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        borderColor: "rgba(139,92,246,0.18)",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 2,
        barSpacing: window.matchMedia("(max-width: 1023px)").matches ? 6 : 8,
      },
      crosshair: {
        vertLine: { color: "#48C0CC", labelBackgroundColor: "#1A0C24" },
        horzLine: { color: "#48C0CC", labelBackgroundColor: "#1A0C24" },
      },
      handleScroll: { horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { pinch: true },
    });
    chartRef.current = chart;
    candleSeriesRef.current = chart.addSeries(CandlestickSeries, {
      upColor: "#22D3A6",
      downColor: "#FF5C7C",
      borderVisible: false,
      wickUpColor: "#22D3A6",
      wickDownColor: "#FF5C7C",
      visible: type !== "asset",
    });
    if (type === "asset") {
      areaSeriesRef.current = chart.addSeries(AreaSeries, {
        lineColor: "#48C0CC",
        topColor: "rgba(72,192,204,0.24)",
        bottomColor: "rgba(72,192,204,0.01)",
        lineWidth: 2,
        priceLineVisible: true,
      });
    }

    ma20SeriesRef.current = chart.addSeries(LineSeries, {
      color: "#F4D35E",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    ema20SeriesRef.current = chart.addSeries(LineSeries, {
      color: "#A995FF",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    ema50SeriesRef.current = chart.addSeries(LineSeries, {
      color: "#48C0CC",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    bollUpperSeriesRef.current = chart.addSeries(LineSeries, {
      color: "rgba(139,92,246,0.42)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    bollLowerSeriesRef.current = chart.addSeries(LineSeries, {
      color: "rgba(139,92,246,0.42)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    chart.subscribeCrosshairMove((event) => {
      const time = typeof event.time === "number" ? Number(event.time) : null;
      setInspection((current) => time === null ? null :
        current?.key === renderedKeyRef.current && current.time === time ? current :
          { key: renderedKeyRef.current, time });
    });
    // Measure the native plot after data and layout, once for each chart context.
    // Size/axis changes after a successful fit must not reset user inspection.
    const scale = chart.timeScale();
    let fitFrame = 0;
    let layoutGeneration = 0;
    const scheduleInitialFit = () => {
      const key = renderedKeyRef.current;
      if (fitFrame || !key || fittedKeyRef.current === key || !renderedCandlesRef.current.length) return;
      const generation = fitGenerationRef.current;
      fitFrame = window.requestAnimationFrame(() => {
        const measuredLayout = layoutGeneration;
        fitFrame = window.requestAnimationFrame(() => {
          fitFrame = 0;
          if (chartRef.current !== chart) return;
          if (generation !== fitGenerationRef.current || key !== renderedKeyRef.current ||
              measuredLayout !== layoutGeneration) {
            scheduleInitialFit();
            return;
          }
          const bars = renderedCandlesRef.current;
          if (fittedKeyRef.current === key || !bars.length ||
              container.clientWidth <= 0 || container.clientHeight <= 0) return;
          const profile = window.matchMedia("(max-width: 1023px)").matches ? "mobile" : "desktop";
          const lastPriceIndex = scale.timeToIndex(bars[bars.length - 1].time as UTCTimestamp, false);
          const visible = scale.getVisibleLogicalRange();
          if (lastPriceIndex === null || !visible) return;
          const range = initialChartLogicalRange(bars.length, scale.width(), profile, lastPriceIndex);
          if (!range) return;
          // Native logical right border = base index + scroll position.
          // Anchor to the last real price point, not to an auxiliary series.
          const baseIndex = visible.to - scale.scrollPosition();
          const rightOffset = range.to - baseIndex;
          if (!Number.isFinite(rightOffset)) return;
          // One native options operation owns spacing and margin. A second
          // setVisibleLogicalRange would recalculate spacing at draw time.
          scale.applyOptions({ barSpacing: range.spacing, rightOffset });
          fittedKeyRef.current = key;
        });
      });
    };
    const onScaleSizeChange = () => {
      layoutGeneration += 1;
      scheduleInitialFit();
    };
    scheduleInitialFitRef.current = scheduleInitialFit;
    scale.subscribeSizeChange(onScaleSizeChange);
    let rangeFrame = 0;
    const onVisibleRangeChange = () => {
      if (rangeFrame) return;
      rangeFrame = window.requestAnimationFrame(() => {
        rangeFrame = 0;
        const latest = renderedCandlesRef.current.at(-1);
        const range = scale.getVisibleRange();
        setHistoryViewKey(latest && range && Number(range.to) < latest.time ? renderedKeyRef.current : null);
      });
    };
    scale.subscribeVisibleLogicalRangeChange(onVisibleRangeChange);
    const resize = () => {
      if (container.clientWidth <= 0 || container.clientHeight <= 0) return;
      layoutGeneration += 1;
      chart.resize(container.clientWidth, container.clientHeight);
      const axisFontSize = container.clientWidth < 640 ? 11 : 12;
      if (chart.options().layout.fontSize !== axisFontSize) chart.applyOptions({ layout: { fontSize: axisFontSize } });
      scheduleInitialFit();
    };
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    resizeObserver?.observe(container);
    if (!resizeObserver) window.addEventListener("resize", resize);
    // Fonts may finish loading after the imperative canvas has been created.
    // Read the computed family (not a CSS variable expression) from its host.
    void document.fonts?.ready.then(() => {
      if (chartRef.current !== chart || !container.isConnected) return;
      const fontFamily = getComputedStyle(container).fontFamily || "monospace";
      layoutGeneration += 1;
      chart.applyOptions({ layout: { fontFamily } });
      if (container.clientWidth > 0 && container.clientHeight > 0)
        chart.resize(container.clientWidth, container.clientHeight, true);
      scheduleInitialFit();
    });

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      scale.unsubscribeSizeChange(onScaleSizeChange);
      scale.unsubscribeVisibleLogicalRangeChange(onVisibleRangeChange);
      if (rangeFrame) window.cancelAnimationFrame(rangeFrame);
      if (fitFrame) window.cancelAnimationFrame(fitFrame);
      scheduleInitialFitRef.current = null;
      if (!resizeObserver) window.removeEventListener("resize", resize);
      chart.remove();
      fittedKeyRef.current = "";
      renderedKeyRef.current = "";
      renderedCandlesRef.current = [];
      viewBeforeOutage.current = null;
      chartRef.current = null;
      candleSeriesRef.current = null;
      areaSeriesRef.current = null;
      volumeSeriesRef.current = null;
      rsiSeriesRef.current = null;
      macdSeriesRef.current = null;
      macdLineRef.current = null;
      macdSignalRef.current = null;
      ma20SeriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
      bollUpperSeriesRef.current = null;
      bollLowerSeriesRef.current = null;
    };
  }, [type]);

  useEffect(() => {
    ma20SeriesRef.current?.applyOptions({ visible: activeIndicators.has("MA") });
    ema20SeriesRef.current?.applyOptions({ visible: activeIndicators.has("EMA") });
    ema50SeriesRef.current?.applyOptions({ visible: activeIndicators.has("EMA") });
    bollUpperSeriesRef.current?.applyOptions({ visible: activeIndicators.has("BOLL") });
    bollLowerSeriesRef.current?.applyOptions({ visible: activeIndicators.has("BOLL") });
    // Volume is created or removed by the data owner below, never hidden in an empty pane.
  }, [activeIndicators, type]);

  useEffect(() => {
    chartRef.current?.timeScale().applyOptions({ secondsVisible: interval.endsWith("s") });
  }, [interval, type]);

  useEffect(() => {
    // Historic price levels remain inspectable, but must not look like a live quote.
    candleSeriesRef.current?.applyOptions({ lastValueVisible: live, priceLineVisible: live });
    areaSeriesRef.current?.applyOptions({ lastValueVisible: live, priceLineVisible: live });
  }, [live, type]);

  useEffect(() => {
    const priceFormat = { type: "price" as const, precision: pricePrecision ?? 2, minMove: priceMinMove };
    candleSeriesRef.current?.applyOptions({ priceFormat });
    areaSeriesRef.current?.applyOptions({ priceFormat });
    for (const series of [ma20SeriesRef.current, ema20SeriesRef.current, ema50SeriesRef.current,
      bollUpperSeriesRef.current, bollLowerSeriesRef.current]) series?.applyOptions({ priceFormat });
  }, [symbol, type, pricePrecision, priceMinMove]);

  // The stream snapshot is keyed, but the imperative canvas survives a
  // context change. Clear the old instrument before the browser paints the
  // new label; the data effect below repopulates the same native instance.
  useLayoutEffect(() => {
    fitGenerationRef.current += 1;
    if (!renderedKeyRef.current || renderedKeyRef.current === chartKey) return;
    for (const series of [candleSeriesRef.current, areaSeriesRef.current, volumeSeriesRef.current,
      rsiSeriesRef.current, macdSeriesRef.current, macdLineRef.current, macdSignalRef.current,
      ma20SeriesRef.current, ema20SeriesRef.current, ema50SeriesRef.current,
      bollUpperSeriesRef.current, bollLowerSeriesRef.current]) series?.setData([]);
    renderedKeyRef.current = "";
    renderedCandlesRef.current = [];
    fittedKeyRef.current = "";
    viewBeforeOutage.current = null;
  }, [chartKey]);

  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const chart = chartRef.current;
    if (!candleSeries || !chart) return;
    const wantsVolume = activeIndicators.has("VOL") && chartCandles.some((bar) => bar.volume !== undefined);
    const rsiData = lineData(rsiPoints);
    const macdData: HistogramData<Time>[] = macdPoints.map(point => ({
      time: point.time as UTCTimestamp, value: point.histogram,
      color: point.histogram >= 0 ? "#22D3A6" : "#FF5C7C",
    }));
    const macdLineData = lineData(macdPoints.map(point => ({ time: point.time, value: point.macd })));
    const macdSignalData = lineData(macdPoints.map(point => ({ time: point.time, value: point.signal })));
    const volumeChanged = reconcileOptionalPane(chart, volumeSeriesRef, wantsVolume, () => {
      const series = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false,
      }, chart.panes().length);
      series.priceScale().applyOptions({ scaleMargins: { top: 0.05, bottom: 0 } });
      return series;
    });
    const rsiChanged = reconcileOptionalPane(chart, rsiSeriesRef, rsiData.length > 0, () =>
      chart.addSeries(LineSeries, { title: "RSI 14", color: "#48C0CC", priceLineVisible: false, lastValueVisible: true }, chart.panes().length));
    const macdChanged = reconcileMacdPane(chart, {
      histogram: macdSeriesRef, line: macdLineRef, signal: macdSignalRef,
    }, macdData.length > 0);
    const topologyChanged = volumeChanged || rsiChanged || macdChanged;

    const areaData: AreaData<Time>[] = chartCandles.map((candle) => ({
      time: candle.time as UTCTimestamp, value: candle.close,
    }));
    const areaSeries = areaSeriesRef.current;
    const candleData: CandlestickData<Time>[] = chartCandles.map((candle) => ({
      time: candle.time as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    }));
    const volumeData: (HistogramData<Time> | WhitespaceData<Time>)[] = chartCandles.map((candle) =>
      candle.volume === undefined ? { time: candle.time as UTCTimestamp } : {
        time: candle.time as UTCTimestamp,
        value: candle.volume,
        color: candle.close >= candle.open ? "rgba(34,211,166,0.38)" : "rgba(255,92,124,0.38)",
      });
    const maData = lineData(simpleMovingAverage(chartCandles, 20));
    const ema20Data = lineData(exponentialMovingAverage(chartCandles, 20));
    const ema50Data = lineData(exponentialMovingAverage(chartCandles, 50));
    const bands = bollingerBands(chartCandles);
    const bollUpperData = lineData(bands.upper);
    const bollLowerData = lineData(bands.lower);
    const key = `${symbol}:${interval}`;
    const previous = renderedCandlesRef.current;
    const sameKey = renderedKeyRef.current === key;
    const previousLatestTime = previous.at(-1)?.time;
    const transition = classifyChartWindow(previous, chartCandles, sameKey);
    // An append/update cannot evict the oldest bar retained by the chart
    // library. Once the 500-candle input window slides, replace every series
    // so plotted price, volume and indicator histories remain bounded.
    const incremental = !topologyChanged && (transition === "latest" || transition === "append");
    const secondarySeries = [
      seriesSynchronization(areaSeries, areaData),
      seriesSynchronization(volumeSeriesRef.current, volumeData),
      seriesSynchronization(rsiSeriesRef.current, rsiData),
      seriesSynchronization(macdSeriesRef.current, macdData),
      seriesSynchronization(macdLineRef.current, macdLineData),
      seriesSynchronization(macdSignalRef.current, macdSignalData),
      seriesSynchronization(ma20SeriesRef.current, maData),
      seriesSynchronization(ema20SeriesRef.current, ema20Data),
      seriesSynchronization(ema50SeriesRef.current, ema50Data),
      seriesSynchronization(bollUpperSeriesRef.current, bollUpperData),
      seriesSynchronization(bollLowerSeriesRef.current, bollLowerData),
    ];

    if (incremental && chartCandles.length) {
      updateChartSeriesWindow(candleSeries, candleData, secondarySeries,
        transition === "append" ? previousLatestTime : undefined);
    } else {
      const replacement = replaceChartHistory({
        scale: chart.timeScale(), key, previousKey: renderedKeyRef.current,
        previousLatestTime, fitted: fittedKeyRef.current === key,
        saved: viewBeforeOutage.current, candles: chartCandles,
        replace: () => {
          candleSeries.setData(candleData);
          for (const series of secondarySeries) series.replace();
        },
      });
      if (replacement.restored) fittedKeyRef.current = key;
      viewBeforeOutage.current = replacement.outageView;
    }

    if (topologyChanged) sizeChartPanes(chart);
    renderedKeyRef.current = key;
    renderedCandlesRef.current = chartCandles;
    scheduleInitialFitRef.current?.();
  }, [chartCandles, interval, symbol, type, activeIndicators, rsiPoints, macdPoints]);

  // Native price line is only an accepted entry on the matching instrument.
  // It neither adds a synthetic candle nor implies a settlement outcome.
  const context = type === "binary" && positionContext?.symbol === symbol ? positionContext : undefined;
  const contextId = context?.id;
  const acceptedEntryPrice = context ? Number(context.entryPrice) : null;
  const hasChartBars = chartCandles.length > 0;
  useEffect(() => {
    const series = candleSeriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart || !contextId || acceptedEntryPrice === null || !Number.isFinite(acceptedEntryPrice)
        || acceptedEntryPrice <= 0 || !hasChartBars || displayStatus !== "LIVE") return;
    const line = series.createPriceLine({ price: acceptedEntryPrice, color: "#A995FF", lineWidth: 1,
      lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "Accepted entry" });
    return () => { if (chartRef.current === chart) series.removePriceLine(line); };
  }, [contextId, acceptedEntryPrice, displayStatus, type, symbol, hasChartBars]);

  const latest = metrics.latest;
  const inspectByKey = (key: string) => {
    if (!chartCandles.length) return;
    const index = inspected ? chartCandles.findIndex((bar) => bar.time === inspected.time) : chartCandles.length - 1;
    const next = key === "Home" ? 0 : key === "End" ? chartCandles.length - 1 :
      Math.min(chartCandles.length - 1, Math.max(0, index + (key === "ArrowLeft" ? -1 : 1)));
    const bar = chartCandles[next];
    setInspection({ key: chartKey, time: bar.time });
    setKeyboardAnnouncement({ key: chartKey, text: new Date(bar.time * 1000).toISOString() + ", close " + formatMetric(bar.close, pricePrecision)
      + (type === "asset" ? "" : ", open " + formatMetric(bar.open, pricePrecision) + ", high " + formatMetric(bar.high, pricePrecision) + ", low " + formatMetric(bar.low, pricePrecision)) });
  };
  const macdHistogram = metrics.macd?.histogram ?? null;
  const stateCopy: [string, string] | null = displayStatus === "LIVE"
    ? chartCandles.length === 0 ? ["No market history available", "No verified candles are available for this interval."] : null
    : chartCandles.length > 0 && hasHistoricalProvenance
      ? [marketStateCopy[displayStatus][0], "Finalized historical candles only. Last observed "
        + new Date(historicalObservedAt!).toISOString().replace("T", " ").slice(0, 19) + " UTC. No live quote."]
      : marketStateCopy[displayStatus];
  const spotRecoveryCopy: [string, string] | null = type === "spot" && displayStatus !== "LIVE"
    ? displayStatus === "CLOSED"
      ? ["Market closed", chartCandles.length ? "Showing last verified candles." : "No candles for this interval."]
      : displayStatus === "LOADING"
        ? ["Loading chart", ""]
        : displayStatus === "CONNECTION_LOST"
          ? ["Reconnecting…", chartCandles.length ? "Showing last verified candles." : "Waiting for chart data."]
          : ["Chart not up to date", chartCandles.length ? "Showing last verified candles." : "Try loading this interval again."]
    : null;
  const canRetry = onRetry && displayStatus !== "CLOSED" && displayStatus !== "LOADING"
    && (displayStatus !== "LIVE" || chartCandles.length === 0);
  const chartCopy = spotRecoveryCopy ?? stateCopy;
  const blocksChart = chartCandles.length === 0 && chartCopy;
  return (
    <div
      className={`nexi-trading-chart relative flex h-auto w-full flex-col overflow-hidden rounded-lg ${responsiveHeight}`}
      data-expanded={expanded ? "true" : undefined}
      data-oscillator-count={oscillatorCount || undefined}
    >
      {context && <p className="px-2 py-1 text-xs text-[#C3BBD0]">{context.simulated ? "Simulated result · market reference chart" : "Market reference · not the settlement price"}</p>}
      {type !== "asset" && (type !== "spot" || hasChartBars) && <ChartMetricsRail latest={latest} pricePrecision={pricePrecision} rsi={metrics.rsi} macdHistogram={macdHistogram} activeIndicators={activeIndicators} overlays={overlays} />}
      <div className="relative min-w-0">
      <div
        ref={chartContainerRef}
        data-has-candles={hasChartBars ? "true" : "false"}
        className="nexi-chart-canvas-host min-h-0 w-full shrink-0"
        role="region"
        tabIndex={type === "spot" && !hasChartBars ? -1 : 0}
        onKeyDown={(event) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            inspectByKey(event.key);
          }
        }}
        aria-label={symbol + " " + interval + (type === "asset" ? " market area chart; use arrow keys to inspect history" : " candlestick chart; use arrow keys to inspect history")}
      />
      <ChartStatusOverlay blocksChart={blocksChart} stateCopy={type === "spot" ? null : chartCopy} onRetry={canRetry ? onRetry : undefined} />
      </div>
      {type === "spot" && !blocksChart && chartCopy && <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-white/10 px-3 py-1 text-xs text-[var(--nexi-text-secondary)]">
        <p role="status"><span className="font-semibold">{chartCopy[0]}</span>{chartCopy[1] && " · " + chartCopy[1]}</p>
        {canRetry && <button type="button" onClick={onRetry} className="min-h-11 rounded-md px-2 font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2">Retry chart</button>}
      </div>}
      {((type === "asset" && latest) || (latest && (inspected || !live)) || (hasChartBars && historyViewKey === chartKey) || controlledExpanded === undefined || onExpandedChange) && <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-violet-300/10 px-2 text-xs">
        {type === "asset" && latest && <span className="text-[#C3BBD0]">Close: <bdi className="tabular-nums">{formatMetric(latest.close, pricePrecision)}</bdi></span>}
        {latest && (inspected || !live) && <span className="min-w-0 break-words text-[#C3BBD0]">{inspected ? "Selected candle: " : "Last verified candle: "}<time dateTime={new Date(latest.time * 1000).toISOString()}>{new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(latest.time * 1000)}</time></span>}
        {hasChartBars && (historyViewKey === chartKey || (inspected && inspected.time !== chartCandles.at(-1)?.time)) &&
          <button type="button" onClick={() => {
            // The jump button disappears at the live edge; leave keyboard focus in the chart.
            chartContainerRef.current?.focus({ preventScroll: true });
            setInspection(null);
            setKeyboardAnnouncement(null);
            const scale = chartRef.current?.timeScale();
            if (scale && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
              scale.scrollToPosition(scale.options().rightOffset, false);
            } else {
              scale?.scrollToRealTime();
            }
          }} className="ml-auto min-h-11 px-2 font-semibold text-violet-200">{live ? "Return to live" : "Return to latest history"}</button>}
        {(controlledExpanded === undefined || onExpandedChange) && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="min-h-11 px-2 font-semibold text-violet-200">{expanded ? "Compact chart" : "Expand chart"}</button>}
      </div>}
      <span className="sr-only" role="status">{keyboardAnnouncement?.key === chartKey ? keyboardAnnouncement.text : ""}</span>
      {showIndicatorControls && <ChartIndicatorRail activeIndicators={activeIndicators} onToggle={toggleIndicator} />}
    </div>
  );
}
