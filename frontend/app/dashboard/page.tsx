"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bitcoin,
  BarChart3,
  ChevronDown,
  CircleDollarSign,
  Gem,
  Search,
  Star,
} from "lucide-react";
import { LazyMotion, domAnimation, m } from "framer-motion";
import { MarketPair, useFreshMarketData } from "../hooks/useMarketData";
import { useFavoriteAssets } from "../hooks/useFavoriteAssets";
import { nexiTransition } from "../lib/nexi-motion";
import { marketChangeDisplay } from "../lib/market-change-display";
import { marketDisplayStatus } from "../lib/market-data";
import { formatMarketDecimal } from "../lib/format-market-decimal";
import {
  instrumentFromMarketPair,
  normalizePair,
  pairToRouteSymbol,
} from "../state/active-instrument";
import { useActiveInstrument } from "../state/ActivePairProvider";
import { useLocale } from "../state/LocaleProvider";
import { filterQuotePairs } from "../state/public-settings";
import { usePublicQuoteCategories } from "../state/public-quote-categories";
import {
  AssetMark,
  MarketSparkline,
} from "./components/QuotesHubVisuals";

const tabs = [
  { label: "Favorites", icon: Star },
  { label: "Crypto", icon: Bitcoin },
  { label: "Metals", icon: Gem },
  { label: "Forex", icon: CircleDollarSign },
  { label: "Stocks", icon: BarChart3 },
] as const;

type Tab = (typeof tabs)[number]["label"];

function changeTone(item: MarketPair): string {
  if (item.dataState !== "LIVE" || item.source === "fallback" || item.change === null)
    return "text-[var(--nexi-text-muted)]";
  const { tone } = marketChangeDisplay(item.change);
  if (tone === "neutral") return "text-[var(--nexi-text-secondary)]";
  return tone === "positive" ? "text-[var(--nexi-positive)]" : "text-[var(--nexi-negative)]";
}

function formatValue(item: MarketPair, value: "price" | "change" | "volume") {
  if (value === "price") {
    const usableReference = item.source !== "fallback" &&
      (item.dataState === "LIVE" || item.dataState === "STALE" || item.sessionState === "CLOSED");
    return usableReference && item.price !== null && Number.isFinite(item.price) && item.price > 0
      ? formatMarketDecimal(String(item.price), false, 2) : "—";
  }
  if (item.source === "fallback" || item.dataState !== "LIVE" || item.sessionState === "CLOSED") return "—";
  if (value === "change") return marketChangeDisplay(item.change).text;
  return item.vol == null
    ? "—"
    : item.vol.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
export default function Dashboard() {
  const { activeInstrument, setActiveInstrument } = useActiveInstrument();
  const { t } = useLocale();
  const favorites = useFavoriteAssets();
  const isFavorite = favorites.isFavorite;
  const quoteCategories = usePublicQuoteCategories();
  const [requestedTab, setRequestedTab] = useState<Tab>("Crypto");
  const visibleTabs = [
    tabs[0],
    ...quoteCategories
      .map((category) => tabs.find(({ label }) => label === category))
      .filter((tab): tab is (typeof tabs)[number] => tab !== undefined),
  ];
  const activeTab = visibleTabs.some(({ label }) => label === requestedTab)
    ? requestedTab
    : (visibleTabs[0]?.label ?? "Favorites");
  const [query, setQuery] = useState("");
  const {
    marketPairs,
    metal,
    shares,
    forex,
    loading,
    error: marketError,
  } = useFreshMarketData();

  const allMarketPairs = useMemo(
    () => [...marketPairs, ...metal, ...shares, ...forex],
    [forex, marketPairs, metal, shares],
  );
  const activeData = useMemo(() => {
    const source =
      activeTab === "Favorites"
        ? allMarketPairs.filter((item) => isFavorite(item.symbol))
        : filterQuotePairs(allMarketPairs, activeTab as Exclude<Tab, "Favorites">);
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return source;
    return source.filter((item) =>
      `${item.displaySymbol} ${item.name} ${item.symbol}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [activeTab, allMarketPairs, isFavorite, query]);

  const activePair =
    [...marketPairs, ...metal, ...shares, ...forex].find(
      (item) =>
        normalizePair(item.symbol) === normalizePair(activeInstrument.pair),
    );

  const assetHref = (item: MarketPair) =>
    `/dashboard/asset/${encodeURIComponent(pairToRouteSymbol(instrumentFromMarketPair(item).pair))}`;
  const selectAsset = (item: MarketPair) => setActiveInstrument(instrumentFromMarketPair(item));

  const selectTab = (tab: Tab) => {
    setRequestedTab(tab);
  };

  return (
    <div className="nexi-page-shell relative min-h-full min-w-0 overflow-x-clip text-[var(--nexi-text)]">
      <div
        aria-hidden="true"
        className="nexi-atmosphere pointer-events-none absolute inset-0"
      />
      <div className="nexi-page-content nexi-quotes-content relative mx-auto flex min-h-full min-w-0 max-w-[1510px] flex-col">
        <section className="nexi-dashboard-hero flex min-w-0 flex-wrap items-center gap-3">
          <div className="min-w-0 pt-1">
            <h1 className="nexi-dashboard-title break-words font-semibold leading-[1.15] tracking-[var(--nexi-type-display-tracking)] gradient-text">
              Quotes Hub
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 md:mt-3">
              <p className="text-xs leading-[18px] text-[var(--nexi-text-secondary)] md:text-base">
                Real-time markets. Precision insights.
              </p>
            </div>
          </div>

          {activePair && (
            <section className="nexi-active-pair relative min-h-12 min-w-0 overflow-hidden rounded-xl p-2.5 md:rounded-[22px] md:p-4">
              <div className="relative flex min-w-0 items-center gap-1.5 md:gap-3">
                <Link
                  href={assetHref(activePair)}
                  onNavigate={() => selectAsset(activePair)}
                  className="nexi-interactive flex min-w-0 flex-1 items-center gap-2 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)] md:gap-3"
                >
                  <AssetMark item={activePair} large />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-0.5 text-[14px] font-semibold leading-none md:gap-1.5 md:text-[1.35rem]">
                      <span className="min-w-0 break-words">{instrumentFromMarketPair(activePair).pair}</span>
                    </span>
                    <span className="mt-1 inline-flex rounded border border-violet-300/20 bg-violet-500/20 px-1.5 py-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-violet-300 md:mt-2 md:rounded-md md:px-2 md:py-1 md:text-[10px]">
                      {activePair.category === "Crypto" ? "SPOT" : "MARKET"}
                    </span>
                  </span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-[var(--nexi-text-secondary)] md:h-5 md:w-5"
                    aria-hidden="true"
                  />
                </Link>
                <button
                  type="button"
                  disabled={favorites.status !== "READY" || favorites.saving}
                  aria-label={favorites.isFavorite(activePair.symbol) ? "Remove pair from favorites" : "Add pair to favorites"}
                  aria-pressed={favorites.isFavorite(activePair.symbol)}
                  title={favorites.status === "READY" ? "Toggle saved favorite" : favorites.status === "LOADING" ? "Loading saved favorites" : favorites.status === "SIGN_IN_REQUIRED" ? "Connect your wallet to load favorites" : "Favorites are unavailable"}
                  onClick={() => void favorites.toggleFavorite(activePair.symbol)}
                  className={`nexi-active-pair-favorite nexi-icon-button h-11 w-11 shrink-0 rounded-[12px] md:rounded-[14px] ${favorites.isFavorite(activePair.symbol) ? "text-violet-200" : ""}`}
                >
                  <Star className="h-4 w-4 md:h-5 md:w-5" aria-hidden="true" fill={favorites.isFavorite(activePair.symbol) ? "currentColor" : "none"} />
                </button>
              </div>
            </section>
          )}
        </section>

        <label className="nexi-dashboard-search nexi-shell-glass mt-3 flex min-h-[var(--nexi-touch-target)] min-w-0 items-center gap-2 rounded-xl border border-[var(--nexi-border-subtle)] px-3 text-base">
          <Search
            className="h-4 w-4 shrink-0 text-[var(--nexi-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search markets, assets, or pairs"
            inputMode="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search markets"
            className="min-w-0 w-0 flex-1 bg-transparent text-base leading-normal text-white outline-none placeholder:text-[var(--nexi-text-muted)]"
          />
        </label>
        <section className="nexi-tabs-shell mt-3 overflow-hidden rounded-[10px] md:mt-5 md:rounded-[22px]">
          <div
            className="nexi-scroll-rail flex min-w-0 gap-1.5 overflow-x-auto px-0 py-1 md:grid md:grid-cols-5 md:gap-1 md:p-1.5"
            role="tablist"
            aria-label="Market categories"
          >
            {visibleTabs.map(({ label, icon: Icon }) => {
              const active = activeTab === label;
              return (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTab(label)}
                  className={`relative flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition md:min-h-14 md:flex-row md:gap-2 md:rounded-[16px] md:px-2 md:text-sm ${active ? "text-white" : "text-[var(--nexi-text-secondary)] hover:bg-white/[0.04] hover:text-white"}`}
                >
                  {active && (
                    <LazyMotion features={domAnimation}>
                      <m.span
                      layoutId="quotes-tab"
                      className="nexi-tab-edge absolute inset-0 rounded-full border border-[color:var(--nexi-cal-violet-bright)]/55 bg-[linear-gradient(180deg,rgba(44,20,108,.88),rgba(24,8,72,.8))] shadow-[0_0_20px_rgba(115,83,221,.28)] md:rounded-[16px]"
                      transition={{ type: "tween", ...nexiTransition.tab }}
                      />
                    </LazyMotion>
                  )}
                  <Icon
                    className={`relative h-4 w-4 md:h-5 md:w-5 ${active ? "text-violet-300" : ""}`}
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                  <span className="relative whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </section>
        <section className="mt-2 md:mt-5">
          <div className="hidden items-center justify-between gap-3 px-1 md:flex">
            <div>
              <h2 className="text-xl font-semibold text-white">{activeTab}</h2>
              <p className="mt-1 text-xs text-[var(--nexi-text-muted)]">
                {loading
                  ? t("loadingMarketCatalog")
                  : `${activeData.length} instruments available`}
              </p>
            </div>
          </div>

          <div className="nexi-quotes-grid grid min-w-0 gap-2 px-2.5 text-xs font-medium uppercase tracking-[0.04em] text-[var(--nexi-text-muted)]">
            <span className="nexi-quotes-mobile-cell">Market</span>
            <span className="nexi-quotes-desktop-cell">{t("asset")}</span>
            <span className="nexi-quotes-mobile-cell text-right">Price / 24h</span>
            <span className="nexi-quotes-desktop-cell" aria-hidden="true" />
            <span className="nexi-quotes-desktop-cell min-w-0 text-right">
              {t("lastPrice")}
            </span>
            <span className="nexi-quotes-desktop-cell min-w-0 text-right">
              {t("change24h")}
            </span>
            <span className="nexi-quotes-desktop-cell min-w-0 text-right">
              {t("volume24h")}
            </span>
          </div>

          {marketError && <p role="status" className="mt-3 text-xs text-[var(--nexi-text-muted)]">Price refresh failed. Some prices may be unavailable. You can still explore all instruments.</p>}
          <div className="mt-1.5 space-y-1.5 md:mt-3 md:space-y-2.5">
            {loading || (activeTab === "Favorites" && favorites.status === "LOADING") ? (
              <div className="nexi-market-row px-4 py-14 text-center text-sm text-[var(--nexi-text-muted)]" role="status">
                {t("loadingMarketCatalog")}…
              </div>
            ) : activeTab === "Favorites" && favorites.status === "SIGN_IN_REQUIRED" ? (
              <div className="nexi-market-row flex flex-col items-center gap-3 px-4 py-14 text-center text-sm text-[var(--nexi-text-muted)]" role="status">
                <p>Connect your wallet to view and save favorites.</p>
                <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl border border-violet-300/20 bg-violet-400/10 px-4 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">
                  Connect wallet
                </Link>
              </div>
            ) : activeTab === "Favorites" && favorites.status === "UNAVAILABLE" ? (
              <div className="nexi-market-row px-4 py-14 text-center text-sm text-[var(--nexi-text-muted)]" role="status">
                Favorites could not be loaded. Try again later.
              </div>
            ) : activeData.length === 0 ? (
              <div className="nexi-market-row px-4 py-14 text-center text-sm text-[var(--nexi-text-muted)]" role="status">
                {activeTab === "Favorites" ? "No saved favorites yet. Save a pair from its header or asset details." : t("noInstrumentsAvailable")}
              </div>
            ) : (
              activeData.map((item) => (
                <Link
                  key={item.symbol}
                  href={assetHref(item)}
                  prefetch={false}
                  onNavigate={() => selectAsset(item)}
                  className="nexi-market-row nexi-quotes-grid nexi-interactive group grid min-w-0 w-full items-center gap-x-3 gap-y-1 rounded-[10px] px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]"
                >
                  <span className="flex min-w-0 items-center gap-2 md:gap-3">
                    <span className="shrink-0">
                      <AssetMark item={item} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="block break-words text-sm font-semibold text-white group-hover:text-[var(--nexi-cyan)] md:text-[15px]">
                          {instrumentFromMarketPair(item).pair}
                        </span>
                        <span className={`inline-flex shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] md:text-xs ${marketDisplayStatus(item.dataState, item.sessionState) === "Closed" ? "border-white/15 text-[var(--nexi-text-muted)]" : marketDisplayStatus(item.dataState, item.sessionState) === "Live" ? "border-emerald-300/20 text-emerald-200" : "border-rose-300/20 text-rose-200"}`}>
                          {marketDisplayStatus(item.dataState, item.sessionState)}
                        </span>
                      </span>
                      <span className="mt-0.5 block break-words text-xs leading-4 text-[var(--nexi-text-muted)] md:mt-1 md:text-xs">
                        {item.name}
                      </span>
                    </span>
                  </span>
                  <span className="nexi-quotes-desktop-cell min-w-0 overflow-hidden">
                    <MarketSparkline item={item} compact />
                  </span>
                  <span className="nexi-quotes-mobile-cell flex min-w-0 flex-col items-end">
                    <span className="nexi-financial-value text-right font-mono text-sm tabular-nums text-white [overflow-wrap:anywhere]">
                      {formatValue(item, "price")}
                    </span>
                    {(item.dataState === "STALE" || item.sessionState === "CLOSED") && formatValue(item,"price") !== "—" &&
                      <span className="text-xs text-[var(--nexi-text-muted)]">Last price</span>}
                    <span
                      className={`mt-1 nexi-financial-value text-right font-mono text-xs tabular-nums ${changeTone(item)}`}
                    >
                      {formatValue(item, "change")}
                    </span>
                  </span>
                  <span className="nexi-quotes-mobile-cell col-span-2 flex min-w-0 items-center justify-between gap-2 border-t border-white/[0.04] pt-1">
                    <span className="h-5 w-20 shrink-0">
                      <MarketSparkline item={item} compact />
                    </span>
                    <span className="nexi-financial-value min-w-0 flex-1 text-right font-mono text-xs text-[var(--nexi-text-secondary)]">
                      <span className="mr-1 font-sans uppercase text-[var(--nexi-text-muted)]">
                        24h vol
                      </span>
                      {formatValue(item, "volume")}
                    </span>
                  </span>
                  <span className="nexi-quotes-desktop-cell nexi-financial-value min-w-0 text-right font-mono text-sm text-white [overflow-wrap:anywhere]">
                    {formatValue(item, "price")}
                    {(item.dataState === "STALE" || item.sessionState === "CLOSED") && formatValue(item,"price") !== "—" &&
                      <span className="block font-sans text-xs text-[var(--nexi-text-muted)]">Last price</span>}
                  </span>
                  <span
                    className={`nexi-quotes-desktop-cell nexi-financial-value text-right font-mono text-sm ${changeTone(item)}`}
                  >
                    {formatValue(item, "change")}
                  </span>
                  <span className="nexi-quotes-desktop-cell nexi-financial-value text-right font-mono text-sm text-[var(--nexi-text-secondary)]">
                    {formatValue(item, "volume")}
                  </span>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
