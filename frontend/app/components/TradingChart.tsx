"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  simpleMovingAverage,
} from "../lib/market-indicators";
import { marketChartDisplayStatus, type Candle, type MarketDataStatus } from "../lib/market-data";

import { classifyChartWindow, chartInspectionWindow } from "../lib/chart-window";
import { findAsset } from "../lib/asset-registry";

interface TradingChartProps {
  symbol: string;
  type: "binary" | "spot" | "asset";
  interval?: string;
  candles?: Candle[];
  status?: MarketDataStatus;
  candleLineageLabel?: string | null;
  showIndicatorControls?: boolean;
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
const formatMetric = (value: number | null | undefined) =>
  value == null
    ? "—"
    : value.toLocaleString("en-US", {
        maximumFractionDigits: Math.abs(value) >= 100 ? 2 : 6,
      });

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
  rsi,
  macdHistogram,
  activeIndicators,
  overlays,
}: {
  latest: ReturnType<typeof latestChartMetrics>["latest"];
  rsi: number | null;
  macdHistogram: number | null;
  activeIndicators: Set<IndicatorKey>;
  overlays: { ma20: number | undefined; ema20: number | undefined; ema50: number | undefined };
}) {
  return (
    <div role="region" aria-label="Chart values. Scroll horizontally to read each active indicator value." tabIndex={0} className="nexi-chart-rail flex min-w-0 shrink-0 items-center overflow-x-auto whitespace-nowrap gap-x-3 gap-y-1 border-b border-violet-300/10 bg-black/15 px-3 py-2 font-mono text-xs sm:text-xs">
      <span className="shrink-0 text-[#8C8299]">O <b className="font-medium text-[#C3BBD0]">{formatMetric(latest?.open)}</b></span>
      <span className="shrink-0 text-[#8C8299]">H <b className="font-medium text-[#98FCE4]">{formatMetric(latest?.high)}</b></span>
      <span className="shrink-0 text-[#8C8299]">L <b className="font-medium text-[#FF9CB0]">{formatMetric(latest?.low)}</b></span>
      <span className="text-[#8C8299]">C <b className="font-medium text-[#F8F6FF]">{formatMetric(latest?.close)}</b></span>
      {activeIndicators.has("RSI") && <span className="ml-auto text-[#8C8299]">RSI 14 <b className="font-medium text-[#48C0CC]">{rsi === null ? "—" : rsi.toFixed(1)}</b></span>}
      {activeIndicators.has("MA") && <span className="shrink-0 text-[#F4D35E]">MA(20) <b className="font-medium">{formatMetric(overlays.ma20)}</b></span>}
      {activeIndicators.has("EMA") && <><span className="shrink-0 text-[#A995FF]">EMA(20) <b className="font-medium">{formatMetric(overlays.ema20)}</b></span><span className="shrink-0 text-[#48C0CC]">EMA(50) <b className="font-medium">{formatMetric(overlays.ema50)}</b></span></>}
      {activeIndicators.has("BOLL") && <span className="hidden text-[#CFC4FF] md:inline">BOLL</span>}
      {activeIndicators.has("VOL") && <span className="hidden text-[#8C8299] md:inline">VOL</span>}
      {activeIndicators.has("MACD") && <span className="text-[#8C8299]">MACD <b className={`font-medium ${macdHistogram !== null && macdHistogram >= 0 ? "text-[#98FCE4]" : "text-[#FF9CB0]"}`}>{macdHistogram === null ? "—" : macdHistogram.toFixed(2)}</b></span>}
    </div>
  );
}

function ChartIndicatorRail({ activeIndicators, onToggle }: { activeIndicators: Set<IndicatorKey>; onToggle: (indicator: IndicatorKey) => void }) {
  return (
    <div role="group" aria-label="Chart indicators" className="nexi-chart-indicators nexi-scroll-rail grid min-w-0 grid-cols-6 gap-0 overflow-hidden border-b border-violet-300/10 bg-black/10 px-1 py-1 md:flex md:gap-1 md:overflow-x-auto md:px-2 md:py-1.5">
      {INDICATORS.map((indicator) => {
        const active = activeIndicators.has(indicator);
        return <button key={indicator} type="button" aria-pressed={active} onClick={() => onToggle(indicator)} className="nexi-interactive flex min-h-11 min-w-0 w-full items-center justify-center p-0 text-xs font-semibold focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B996FF] focus-visible:outline-offset-[-2px] md:min-w-11 md:w-auto md:shrink-0 md:px-2"><span className={`flex min-h-8 w-full max-w-12 items-center justify-center rounded-md border px-0.5 md:min-h-11 md:max-w-none md:px-0.5 ${active ? "border-violet-300/30 bg-[#2A1742] text-white" : "border-transparent text-[#8C8299] hover:text-white"}`}>{indicator}</span></button>;
      })}
    </div>
  );
}

function sizeVolumePane(chart: IChartApi) {
  const panes = chart.panes();
  if (panes.length !== 2) return;
  const budget = panes.reduce((total, pane) => total + pane.getHeight(), 0);
  if (budget > 0) panes[1].setHeight(Math.round(budget * 0.2));
}

function ChartStatusOverlay({ blocksChart, stateCopy }: { blocksChart: [string, string] | false | null; stateCopy: [string, string] | null }) {
  return <>
    {blocksChart && <div className="absolute inset-x-0 bottom-0 top-9 z-10 flex items-center justify-center bg-[var(--nexi-surface-execution)] px-6 text-center" role="status"><div><p className="text-sm font-semibold text-white">{blocksChart[0]}</p><p className="mt-1 max-w-xs text-xs leading-5 text-[var(--nexi-text-secondary)]">{blocksChart[1]}</p></div></div>}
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
  showIndicatorControls = type === "spot",
}: TradingChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [inspection, setInspection] = useState<{ key: string; time: number } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const viewBeforeOutage = useRef<{ key: string; range: { from: Time; to: Time }; offset: number; following: boolean } | null>(null);
  const chartKey = symbol + ":" + interval;
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const areaSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ma20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bollUpperSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bollLowerSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const fittedKeyRef = useRef("");
  const renderedKeyRef = useRef("");
  const renderedCandlesRef = useRef<Candle[]>([]);
  const responsiveHeight = "min-h-0";
  const displayStatus = marketChartDisplayStatus(status);
  const chartCandles = useMemo(() => {
    if (displayStatus !== "LIVE") return [];
    const unique = new Map<number, Candle>();
    for (const candle of candles) {
      const { time, open, high, low, close, volume } = candle;
      if (!Number.isSafeInteger(time) || time <= 0 || time >= 1_000_000_000_000
        || ![open, high, low, close].every(Number.isFinite)
        || high < Math.max(open, close) || low > Math.min(open, close) || high < low
        || (volume !== undefined && (!Number.isFinite(volume) || volume < 0))) continue;
      unique.set(time, candle);
    }
    return [...unique.values()].sort((left, right) => left.time - right.time).slice(-500);
  }, [candles, displayStatus]);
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
        fontFamily: getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono").trim() || "monospace",
        fontSize: container.clientWidth < 640 ? 11 : 12,
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: "rgba(58,18,79,0.3)" },
        horzLines: { color: "rgba(58,18,79,0.3)" },
      },
      width: container.clientWidth,
      height: container.clientHeight,
      rightPriceScale: {
        borderColor: "rgba(139,92,246,0.18)",
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        borderColor: "rgba(139,92,246,0.18)",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 2,
        barSpacing: container.clientWidth < 640 ? 6 : 8,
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
    const resizeObserver = new ResizeObserver(() => {
      if (container.clientWidth <= 0 || container.clientHeight <= 0) return;
      chart.resize(container.clientWidth, container.clientHeight);
      if (volumeSeriesRef.current) sizeVolumePane(chart);
      const key = renderedKeyRef.current;
      const bars = renderedCandlesRef.current;
      if (key && bars.length && fittedKeyRef.current !== key) {
        const scale = chart.timeScale();
        const width = scale.width();
        if (width <= 0) return;
        const spacing = width < 640 ? 6 : 8;
        const count = Math.min(bars.length, Math.max(1, Math.floor(width / spacing) - 2));
        scale.setVisibleLogicalRange({ from: bars.length - count - 0.5, to: bars.length - 0.5 + 2 });
        fittedKeyRef.current = key;
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      fittedKeyRef.current = "";
      renderedKeyRef.current = "";
      renderedCandlesRef.current = [];
      viewBeforeOutage.current = null;
      chartRef.current = null;
      candleSeriesRef.current = null;
      areaSeriesRef.current = null;
      volumeSeriesRef.current = null;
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
    const precision = findAsset(symbol)?.precision;
    if (precision === undefined || !Number.isInteger(precision) || precision < 0 || precision > 12) return;
    const priceFormat = { type: "price" as const, precision, minMove: 10 ** -precision };
    candleSeriesRef.current?.applyOptions({ priceFormat });
    areaSeriesRef.current?.applyOptions({ priceFormat });
  }, [symbol, type]);

  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const chart = chartRef.current;
    if (!candleSeries || !chart) return;
    const wantsVolume = activeIndicators.has("VOL") && chartCandles.some((bar) => bar.volume !== undefined);
    let volumeSeries = volumeSeriesRef.current;
    const newVolumePane = wantsVolume && !volumeSeries;
    if (newVolumePane) {
      volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        lastValueVisible: false,
        priceLineVisible: false,
      }, 1);
      volumeSeriesRef.current = volumeSeries;
      volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.05, bottom: 0 } });
    } else if (!wantsVolume && volumeSeries) {
      chart.removeSeries(volumeSeries);
      volumeSeriesRef.current = null;
      volumeSeries = null;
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
    const incremental = Boolean(replacingLatest || appendingLatest);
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
        for (const [series, points] of indicatorSeries) {
          const priorPoint = points.find((point) => Number(point.time) === previousLatest.time);
          if (series && priorPoint) series.update(priorPoint);
        }
      }
      candleSeries.update(candleData[candleData.length - 1]);
      if (areaSeries) areaSeries.update(areaData[areaData.length - 1]);
      const latestVolume = volumeData.find((volume) => Number(volume.time) === nextLatest.time);
      if (latestVolume && !newVolumePane) volumeSeries?.update(latestVolume);
      for (const [series, points] of indicatorSeries) {
        const latestPoint = points.at(-1);
        if (series && latestPoint) series.update(latestPoint);
      }
    } else {
      // Preserve the user's viewport through a full bounded-window reset.
      // At the live right edge preserve the existing scroll offset instead
      // of snapping a chart the user has deliberately panned into history.
      const timeScale = chartRef.current?.timeScale();
      const currentRange = sameKey && previousLatest ? timeScale?.getVisibleRange() : null;
      const currentOffset = sameKey && previousLatest ? timeScale?.scrollPosition() : null;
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
      ma20SeriesRef.current?.setData(maData);
      ema20SeriesRef.current?.setData(ema20Data);
      ema50SeriesRef.current?.setData(ema50Data);
      bollUpperSeriesRef.current?.setData(bollUpperData);
      bollLowerSeriesRef.current?.setData(bollLowerData);
      if (atLiveEdge && rightOffset !== null && rightOffset !== undefined) {
        timeScale?.scrollToPosition(rightOffset, false);
        fittedKeyRef.current = key;
      } else if (visibleRange && chartCandles.length) {
        const from = Math.max(Number(visibleRange.from), chartCandles[0].time);
        const to = Math.min(Number(visibleRange.to), chartCandles[chartCandles.length - 1].time);
        if (from < to) {
          timeScale?.setVisibleRange({ from: from as UTCTimestamp, to: to as UTCTimestamp });
          fittedKeyRef.current = key;
        } else fittedKeyRef.current = "";
      }
      if (!chartCandles.length) fittedKeyRef.current = "";
      else viewBeforeOutage.current = null;
    }

    if (newVolumePane) {
      volumeSeries?.setData(volumeData);
      sizeVolumePane(chart);
    }
    if (chartCandles.length > 0 && fittedKeyRef.current !== key) {
      const timeScale = chartRef.current?.timeScale();
      const width = timeScale?.width() ?? 0;
      if (timeScale && width > 0) {
        const spacing = width < 640 ? 6 : 8;
        const count = Math.min(chartCandles.length, Math.max(1, Math.floor(width / spacing) - 2));
        timeScale.applyOptions({ barSpacing: spacing, rightOffset: 2 });
        timeScale.setVisibleLogicalRange({
          from: chartCandles.length - count - 0.5,
          to: chartCandles.length - 0.5 + 2,
        });
        fittedKeyRef.current = key;
      }
    }
    renderedKeyRef.current = key;
    renderedCandlesRef.current = chartCandles;
  }, [chartCandles, interval, symbol, type, activeIndicators]);

  const latest = metrics.latest;
  const inspectByKey = (key: string) => {
    if (!chartCandles.length) return;
    const index = inspected ? chartCandles.findIndex((bar) => bar.time === inspected.time) : chartCandles.length - 1;
    const next = key === "Home" ? 0 : key === "End" ? chartCandles.length - 1 :
      Math.min(chartCandles.length - 1, Math.max(0, index + (key === "ArrowLeft" ? -1 : 1)));
    setInspection({ key: chartKey, time: chartCandles[next].time });
  };
  const macdHistogram = metrics.macd?.histogram ?? null;
  const stateCopy = displayStatus === "LIVE" ? null : marketStateCopy[displayStatus];
  const blocksChart = chartCandles.length === 0 && stateCopy;
  return (
    <div
      className={`nexi-trading-chart relative flex ${type === "asset" ? "h-full" : "h-auto"} w-full flex-col overflow-hidden rounded-lg ${responsiveHeight}`}
      data-expanded={expanded && type !== "asset" ? "true" : undefined}
    >
      {candleLineageLabel && <div className="nexi-candle-lineage border-b border-sky-300/15 bg-sky-300/5 px-3 py-1 text-center text-xs font-medium text-sky-100" aria-label={candleLineageLabel}>{candleLineageLabel}</div>}
      {type !== "asset" && <ChartMetricsRail latest={latest} rsi={metrics.rsi} macdHistogram={macdHistogram} activeIndicators={activeIndicators} overlays={overlays} />}
      <div
        ref={chartContainerRef}
        className="nexi-chart-canvas-host min-h-0 w-full flex-1"
        role="region"
        tabIndex={0}
        onKeyDown={(event) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            inspectByKey(event.key);
          }
        }}
        aria-label={symbol + " " + interval + (type === "asset" ? " market area chart" : " candlestick chart with volume and technical overlays")}
      />
      {type !== "asset" && <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-violet-300/10 px-2 text-xs">
        {inspected && <time className="min-w-0 break-words text-[#C3BBD0]" dateTime={new Date(inspected.time * 1000).toISOString()}>{new Date(inspected.time * 1000).toISOString().replace("T", " ").slice(0, 16)} UTC</time>}
        <button type="button" onClick={() => { setInspection(null); chartRef.current?.timeScale().scrollToRealTime(); }} className="ml-auto min-h-11 px-2 font-semibold text-violet-200">Return to live</button>
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className="min-h-11 px-2 font-semibold text-violet-200">{expanded ? "Compact chart" : "Expand chart"}</button>
      </div>}
      {showIndicatorControls && <ChartIndicatorRail activeIndicators={activeIndicators} onToggle={toggleIndicator} />}
      <ChartStatusOverlay blocksChart={blocksChart} stateCopy={stateCopy} />
    </div>
  );
}
