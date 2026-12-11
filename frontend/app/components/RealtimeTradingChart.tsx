"use client";

import TradingChart, { type ChartPositionContext } from "./TradingChart";
import { useRealtimeMarket } from "../hooks/useRealtimeMarket";
import { marketCandleLineageLabel } from "../lib/market-stream";
import type { MarketDataStatus } from "../lib/market-data";

export default function RealtimeTradingChart({
  symbol,
  type,
  interval = "1m",
  marketStatus,
  showIndicatorControls,
  positionContext,
}: {
  symbol: string;
  type: "binary" | "spot" | "asset";
  interval?: string;
  marketStatus?: MarketDataStatus;
  showIndicatorControls?: boolean;
  positionContext?: ChartPositionContext;
}) {
  const stream = useRealtimeMarket(symbol, interval);
  const rawStatus: MarketDataStatus =
    stream.status === "CONNECTING"
      ? "LOADING"
      : stream.status === "RECONNECTING"
        ? "CONNECTION_LOST"
        : stream.status;
  const candles = stream.candles;
  const status: MarketDataStatus = marketStatus === "CLOSED" ? "CLOSED" : rawStatus;
  const candleLineageLabel = marketCandleLineageLabel(
    stream.lastKlineSource,
    stream.lastKlineFinal,
  );

  return (
    <TradingChart
      symbol={symbol}
      type={type}
      interval={interval}
      candles={candles}
      status={status}
      candleLineageLabel={candleLineageLabel}
      showIndicatorControls={showIndicatorControls}
      positionContext={positionContext}
    />
  );
}
