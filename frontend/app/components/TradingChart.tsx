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
import type { CandleRevision } from "../lib/market-stream";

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
  candleLineageLabel?: string | null;
  candleRevisions?: Readonly<Record<string, CandleRevision>>;
  historicalObservedAt?: number;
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

function sizeChartPanes(chart: IChartApi) {
  // Native stretch factors retain the default 80/20 split for price + volume,
  // and give optional oscillator panes room without sharing a financial scale.
  chart.panes().forEach((pane, index) => pane.setStretchFactor(index === 0 ? 4 : 1));
}

function ChartStatusOverlay({ blocksChart, stateCopy }: { blocksChart: [string, string] | false | null; stateCopy: [string, string] | null }) {
  return <>
    {blocksChart && <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--nexi-surface-execution)] px-6 text-center" role="status"><div><p className="text-sm font-semibold text-white">{blocksChart[0]}</p><p className="mt-1 max-w-xs text-xs leading-5 text-[var(--nexi-text-secondary)]">{blocksChart[1]}</p></div></div>}
    {!blocksChart && stateCopy && <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-lg border border-amber-300/25 bg-[#15101D]/95 px-3 py-2 text-xs text-amber-100" role="status"><span className="font-semibold">{stateCopy[0]}.</span> {stateCopy[1]}</div>}
  </>;
}

export default function TradingChart({
  symbol,
  type,
  interval = "1m",
  candles = EMPTY_CANDLES,
  status = "UNAVAILABLE",
  candleLineageLabel = null,
  candleRevisions,
  historicalObservedAt,
  referencePriceFormat,
  showIndicatorControls = type === "spot",
  positionContext,
  expanded: controlledExpanded,
  onExpandedChange,
}: TradingChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [inspection, setInspection] = useState<{ key: string; time: number } | null>(null);
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = controlledExpanded ?? localExpanded;
  const setExpanded = onExpandedChange ?? setLocalExpanded;
  const [keyboardAnnouncement, setKeyboardAnnouncement] = useState<{ key: string; text: string } | null>(null);
  const viewBeforeOutage = useRef<{ key: string; range: { from: Time; to: Time }; offset: number; following: boolean } | null>(null);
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
        attributionLogo: true,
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
        barSpacing: window.matchMedia("(max-width: 639px)").matches ? 6 : 8,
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
    // The native data/layout pass must precede measurement of the plot (not host) width.
    // One pending fit per chart key; resizing a fitted chart never reapplies default density.
    const scale = chart.timeScale();
    let fitFrame = 0;
    const scheduleInitialFit = () => {
      const key = renderedKeyRef.current;
      if (fitFrame || !key || fittedKeyRef.current === key || !renderedCandlesRef.current.length) return;
      fitFrame = window.requestAnimationFrame(() => {
        fitFrame = 0;
        const key = renderedKeyRef.current;
        const bars = renderedCandlesRef.current;
        if (chartRef.current !== chart || !key || !bars.length ||
            container.clientWidth <= 0 || container.clientHeight <= 0) return;
        if (fittedKeyRef.current !== key) {
          const profile = window.matchMedia("(max-width: 639px)").matches ? "mobile" : "desktop";
          const range = initialChartLogicalRange(bars.length, scale.width(), profile);
          if (!range) return;
          scale.applyOptions({ barSpacing: range.spacing, rightOffset: 2 });
          scale.setVisibleLogicalRange({ from: range.from, to: range.to });
          fittedKeyRef.current = key;
        }
      });
    };
    scheduleInitialFitRef.current = scheduleInitialFit;
    scale.subscribeSizeChange(scheduleInitialFit);
    const resize = () => {
      if (container.clientWidth <= 0 || container.clientHeight <= 0) return;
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
      chart.applyOptions({ layout: { fontFamily } });
      if (container.clientWidth > 0 && container.clientHeight > 0)
        chart.resize(container.clientWidth, container.clientHeight, true);
      scheduleInitialFit();
    });

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      scale.unsubscribeSizeChange(scheduleInitialFit);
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
    let rsiSeries = rsiSeriesRef.current;
    let macdHistogramSeries = macdSeriesRef.current;
    let volumeSeries = volumeSeriesRef.current;
    const newVolumePane = wantsVolume && !volumeSeries;
    let topologyChanged = Boolean(newVolumePane);
    if (newVolumePane) {
      volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        lastValueVisible: false,
        priceLineVisible: false,
      }, chart.panes().length);
      volumeSeriesRef.current = volumeSeries;
      volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.05, bottom: 0 } });
    } else if (!wantsVolume && volumeSeries) {
      chart.removeSeries(volumeSeries);
      volumeSeriesRef.current = null;
      volumeSeries = null;
      topologyChanged = true;
    }
    if (rsiData.length && !rsiSeries) {
      rsiSeries = chart.addSeries(LineSeries, { title: "RSI 14", color: "#48C0CC", priceLineVisible: false, lastValueVisible: true }, chart.panes().length);
      rsiSeriesRef.current = rsiSeries;
      topologyChanged = true;
    } else if (!rsiData.length && rsiSeries) {
      chart.removeSeries(rsiSeries);
      rsiSeriesRef.current = null;
      rsiSeries = null;
      topologyChanged = true;
    }
    if (macdData.length && !macdHistogramSeries) {
      macdHistogramSeries = chart.addSeries(HistogramSeries, { title: "MACD histogram", priceLineVisible: false }, chart.panes().length);
      macdSeriesRef.current = macdHistogramSeries;
      const paneIndex = macdHistogramSeries.getPane().paneIndex();
      macdLineRef.current = chart.addSeries(LineSeries, { title: "MACD 12/26", color: "#48C0CC", lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, paneIndex);
      macdSignalRef.current = chart.addSeries(LineSeries, { title: "Signal 9", color: "#F4D35E", lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, paneIndex);
      topologyChanged = true;
    } else if (!macdData.length && macdHistogramSeries) {
      // Remove the lines first; the final removal releases their native pane.
      if (macdLineRef.current) chart.removeSeries(macdLineRef.current);
      if (macdSignalRef.current) chart.removeSeries(macdSignalRef.current);
      macdLineRef.current = null;
      macdSignalRef.current = null;
      chart.removeSeries(macdHistogramSeries);
      macdSeriesRef.current = null;
      macdHistogramSeries = null;
      topologyChanged = true;
    }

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
    const previousLatest = previous.at(-1);
    const nextLatest = chartCandles.at(-1);
    const transition = classifyChartWindow(previous, chartCandles, sameKey);
    const replacingLatest = transition === "latest";
    const appendingLatest = transition === "append";
    // An append/update cannot evict the oldest bar retained by the chart
    // library. Once the 500-candle input window slides, replace every series
    // so plotted price, volume and indicator histories remain bounded.
    const incremental = !topologyChanged && Boolean(replacingLatest || appendingLatest);
    const indicatorSeries = [
      [ma20SeriesRef.current, maData],
      [ema20SeriesRef.current, ema20Data],
      [ema50SeriesRef.current, ema50Data],
      [bollUpperSeriesRef.current, bollUpperData],
      [bollLowerSeriesRef.current, bollLowerData],
    ] as const;

    if (incremental && nextLatest) {
      if (appendingLatest && previousLatest) {
        const previousCandle = candleData.find((candle) => Number(candle.time) === previousLatest.time);
        const previousVolume = volumeData.find((volume) => Number(volume.time) === previousLatest.time);
        if (previousCandle) candleSeries.update(previousCandle);
        const previousArea = areaData.find((point) => Number(point.time) === previousLatest.time);
        if (areaSeries && previousArea) areaSeries.update(previousArea);
        if (previousVolume && !newVolumePane) volumeSeries?.update(previousVolume);
        const priorRsi = rsiData.find(point => Number(point.time) === previousLatest.time);
        const priorMacd = macdData.find(point => Number(point.time) === previousLatest.time);
        if (priorRsi) rsiSeries?.update(priorRsi);
        if (priorMacd) macdHistogramSeries?.update(priorMacd);
        for (const [series, points] of [[macdLineRef.current, macdLineData], [macdSignalRef.current, macdSignalData]] as const) {
          const priorPoint = points.find(point => Number(point.time) === previousLatest.time);
          if (series && priorPoint) series.update(priorPoint);
        }
        for (const [series, points] of indicatorSeries) {
          const priorPoint = points.find((point) => Number(point.time) === previousLatest.time);
          if (series && priorPoint) series.update(priorPoint);
        }
      }
      candleSeries.update(candleData[candleData.length - 1]);
      if (areaSeries) areaSeries.update(areaData[areaData.length - 1]);
      const latestVolume = volumeData.find((volume) => Number(volume.time) === nextLatest.time);
      if (latestVolume && !newVolumePane) volumeSeries?.update(latestVolume);
      const latestRsi = rsiData.at(-1);
      const latestMacd = macdData.at(-1);
      if (latestRsi) rsiSeries?.update(latestRsi);
      if (latestMacd) macdHistogramSeries?.update(latestMacd);
      const latestMacdLine = macdLineData.at(-1), latestMacdSignal = macdSignalData.at(-1);
      if (latestMacdLine) macdLineRef.current?.update(latestMacdLine);
      if (latestMacdSignal) macdSignalRef.current?.update(latestMacdSignal);
      for (const [series, points] of indicatorSeries) {
        const latestPoint = points.at(-1);
        if (series && latestPoint) series.update(latestPoint);
      }
    } else {
      // Preserve the user's viewport through a full bounded-window reset.
      // At the live right edge preserve the existing scroll offset instead
      // of snapping a chart the user has deliberately panned into history.
      const timeScale = chartRef.current?.timeScale();
      const currentRange = sameKey && previousLatest && fittedKeyRef.current === key ? timeScale?.getVisibleRange() : null;
      const currentOffset = sameKey && previousLatest && fittedKeyRef.current === key ? timeScale?.scrollPosition() : null;
      if (!nextLatest && currentRange && previousLatest && currentOffset != null) {
        viewBeforeOutage.current = { key, range: currentRange, offset: currentOffset,
          following: Number(currentRange.to) >= previousLatest.time };
      } else if (!sameKey) viewBeforeOutage.current = null;
      const saved = viewBeforeOutage.current?.key === key ? viewBeforeOutage.current : null;
      const visibleRange = nextLatest ? currentRange ?? saved?.range : null;
      const rightOffset = currentOffset ?? saved?.offset ?? null;
      const atLiveEdge = currentRange && previousLatest
        ? Number(currentRange.to) >= previousLatest.time : saved?.following ?? false;
      candleSeries.setData(candleData);
      areaSeries?.setData(areaData);
      volumeSeries?.setData(volumeData);
      rsiSeries?.setData(rsiData);
      macdHistogramSeries?.setData(macdData);
      macdLineRef.current?.setData(macdLineData);
      macdSignalRef.current?.setData(macdSignalData);
      ma20SeriesRef.current?.setData(maData);
      ema20SeriesRef.current?.setData(ema20Data);
      ema50SeriesRef.current?.setData(ema50Data);
      bollUpperSeriesRef.current?.setData(bollUpperData);
      bollLowerSeriesRef.current?.setData(bollLowerData);
      if (nextLatest && atLiveEdge && rightOffset !== null && rightOffset !== undefined) {
        timeScale?.scrollToPosition(rightOffset, false);
        fittedKeyRef.current = key;
      } else if (visibleRange && chartCandles.length) {
        const from = Math.max(Number(visibleRange.from), chartCandles[0].time);
        const to = Math.min(Number(visibleRange.to), chartCandles[chartCandles.length - 1].time);
        if (from < to) {
          timeScale?.setVisibleRange({ from: from as UTCTimestamp, to: to as UTCTimestamp });
          fittedKeyRef.current = key;
        } else if (fittedKeyRef.current === key) {
          // The previously inspected window has been fully evicted. Use the
          // available latest window without resetting the user's bar spacing.
          timeScale?.scrollToRealTime();
        }
      }
      if (chartCandles.length) viewBeforeOutage.current = null;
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
  // Bind provenance to the exact displayed candle (including keyboard and
  // crosshair inspection), never to an unrelated current market quote.
  const displayedRevision = latest ? candleRevisions?.[String(latest.time)] : undefined;
  const observedAt = displayedRevision?.observedAt;
  const validObservation = observedAt !== undefined && Number.isFinite(observedAt)
    && observedAt > 0 && observedAt <= 8.64e15
    ? new Date(observedAt).toISOString() : null;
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
  const blocksChart = chartCandles.length === 0 && stateCopy;
  return (
    <div
      className={`nexi-trading-chart relative flex h-auto w-full flex-col overflow-hidden rounded-lg ${responsiveHeight}`}
      data-expanded={expanded ? "true" : undefined}
      data-oscillator-count={oscillatorCount || undefined}
    >
      {candleLineageLabel && <div className="nexi-candle-lineage border-b border-sky-300/15 bg-sky-300/5 px-3 py-1 text-center text-xs font-medium text-sky-100" aria-label={candleLineageLabel}>{candleLineageLabel}</div>}
      {context && <div className="flex flex-wrap gap-x-3 gap-y-1 border-b border-violet-300/10 px-3 py-2 text-xs text-[#C3BBD0]">
        <span>Accepted entry: <bdi className="tabular-nums">{context.entryPrice}</bdi></span>
        <span>Expiry: {context.expiresAt && Number.isFinite(Date.parse(context.expiresAt)) ? <time dateTime={context.expiresAt}>{new Date(context.expiresAt).toISOString().replace("T", " ").slice(0, 19)} UTC</time> : "Unavailable"}</span>
        <span>{context.simulated ? "Recorded result uses simulation; chart is market reference only." : "Market reference only; settlement is not implied."}</span>
      </div>}
      {type !== "asset" && <ChartMetricsRail latest={latest} pricePrecision={pricePrecision} rsi={metrics.rsi} macdHistogram={macdHistogram} activeIndicators={activeIndicators} overlays={overlays} />}
      <div className="relative min-w-0">
      <div
        ref={chartContainerRef}
        className="nexi-chart-canvas-host min-h-0 w-full shrink-0"
        role="region"
        tabIndex={0}
        onKeyDown={(event) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            inspectByKey(event.key);
          }
        }}
        aria-label={symbol + " " + interval + (type === "asset" ? " market area chart; use arrow keys to inspect history" : " candlestick chart; use arrow keys to inspect history")}
      />
      <ChartStatusOverlay blocksChart={blocksChart} stateCopy={stateCopy} />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-violet-300/10 px-2 text-xs">
        {type === "asset" && latest && <span className="text-[#C3BBD0]">Close: <bdi className="tabular-nums">{formatMetric(latest.close, pricePrecision)}</bdi></span>}
        {latest && <span className="min-w-0 break-words text-[#C3BBD0]">{inspected ? "Selected candle: " : live ? "Latest candle: " : "Last verified candle: "}<time dateTime={new Date(latest.time * 1000).toISOString()}>{new Date(latest.time * 1000).toISOString().replace("T", " ").slice(0, 16)} UTC</time></span>}
        <button type="button" disabled={!chartCandles.length} onClick={() => { setInspection(null); setKeyboardAnnouncement(null); chartRef.current?.timeScale().scrollToRealTime(); }} className="ml-auto min-h-11 px-2 font-semibold text-violet-200 disabled:opacity-50">{live ? "Return to live" : "Return to latest history"}</button>
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="min-h-11 px-2 font-semibold text-violet-200">{expanded ? "Compact chart" : "Expand chart"}</button>
      </div>
      {latest && <details className="min-w-0 border-t border-violet-300/10 px-2 text-xs text-[#C3BBD0]">
        <summary className="min-h-11 cursor-pointer py-3 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">Candle data source</summary>
        <dl className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-3 gap-y-1 pb-3">
          <dt>Provider</dt><dd className="break-words [overflow-wrap:anywhere]">{displayedRevision?.provider || "Unavailable"}</dd>
          <dt>Source</dt><dd className="break-words [overflow-wrap:anywhere]">{displayedRevision?.source || "Unavailable"}</dd>
          <dt>Observed</dt><dd className="break-words tabular-nums">{validObservation ? <time dateTime={validObservation}>{validObservation.replace("T", " ").slice(0, 19)} UTC</time> : "Unavailable"}</dd>
          <dt>Finality</dt><dd>{displayedRevision ? displayedRevision.isFinal ? "Finalized" : "Provisional" : "Unavailable"}</dd>
        </dl>
      </details>}
      <span className="sr-only" role="status">{keyboardAnnouncement?.key === chartKey ? keyboardAnnouncement.text : ""}</span>
      {showIndicatorControls && <ChartIndicatorRail activeIndicators={activeIndicators} onToggle={toggleIndicator} />}
    </div>
  );
}
