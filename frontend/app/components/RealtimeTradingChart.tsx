"use client";

import { useMemo } from "react";
import TradingChart, { type ChartPositionContext } from "./TradingChart";
import { useRealtimeMarket } from "../hooks/useRealtimeMarket";
import { historicalChartRead, marketCandleLineageLabel } from "../lib/market-stream";
import { readReferencePriceFormat, type MarketDataStatus } from "../lib/market-data";

export default function RealtimeTradingChart({
  symbol,
  type,
  interval = "1m",
  marketStatus,
  showIndicatorControls,
  positionContext,
  expanded,
  onExpandedChange,
}: {
  symbol: string;
  type: "binary" | "spot" | "asset";
  interval?: string;
  marketStatus?: MarketDataStatus;
  showIndicatorControls?: boolean;
  positionContext?: ChartPositionContext;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const stream = useRealtimeMarket(symbol, interval);
  const rawStatus: MarketDataStatus =
    stream.status === "CONNECTING"
      ? "LOADING"
      : stream.status === "RECONNECTING"
        ? "CONNECTION_LOST"
        : stream.status;
  const status: MarketDataStatus = marketStatus === "CLOSED" ? "CLOSED" : rawStatus;
  const historical = useMemo(() => historicalChartRead(stream, status), [stream, status]);
  const candles = status === "LIVE" ? stream.candles : historical?.candles;
  const candleLineageLabel = status === "LIVE" ? marketCandleLineageLabel(
    stream.lastKlineSource,
    stream.lastKlineFinal,
  ) : null;

  return (
    <TradingChart
      symbol={symbol}
      type={type}
      interval={interval}
      candles={candles}
      status={status}
      candleLineageLabel={candleLineageLabel}
      candleRevisions={stream.candleRevisions}
      historicalObservedAt={historical?.observedAt}
      referencePriceFormat={readReferencePriceFormat(stream.referencePriceFormat, symbol, stream.lastKlineProvider)}
      showIndicatorControls={showIndicatorControls}
      positionContext={positionContext}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
    />
  );
}
