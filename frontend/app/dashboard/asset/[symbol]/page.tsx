'use client';

import TimeframeSelector from '../../../components/TimeframeSelector';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import TradingChartLoading from '../../../components/TradingChartLoading';
import { ArrowUpRight, BarChart3, ChevronRight, Info, Star } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { getSessionGeneration } from '../../../lib/auth-session';
import { sessionPrincipalId } from '../../../lib/wallet-auth';
import { authorizationFailure } from '../../../lib/query-error-state';
import { walletOverviewQueryOptions, walletQueryKeys } from '../../../lib/wallet-queries';
import api from '../../../lib/api';
import type { WalletControllerGetActivityResponse } from '../../../../../shared/contracts/generated';
import { useQuery } from '@tanstack/react-query';
const RealtimeTradingChart = dynamic(() => import('../../../components/RealtimeTradingChart'), {
  ssr: false,
  loading: TradingChartLoading,
});
import { assetDetailsQueryOptions, assetTradingCapabilitiesQueryOptions, type AssetDetails } from '../../../lib/public-reference-queries';
import { useActiveInstrument } from '../../../state/ActivePairProvider';
import { useFreshMarketData } from '../../../hooks/useMarketData';
import { useFavoriteAssets } from '../../../hooks/useFavoriteAssets';
import { instrumentFromMarketPair, normalizePair } from '../../../state/active-instrument';
import { findAsset } from '../../../lib/asset-registry';
import AssetIcon from '../../../components/AssetIcon';
import SafeBackButton from '../../../components/SafeBackButton';
import { marketDisplayStatus } from '../../../lib/market-data';
import LocalDateTime from '../../../components/LocalDateTime';
import { hapticFeedback } from '../../../lib/haptics';

const placeholder = '—';
const formatNumber = (value: number | null, precision = 2) => {
  if (value === null || !Number.isFinite(value)) return placeholder;
  const formatted = value.toLocaleString('en-US', { maximumFractionDigits: precision });
  return value !== 0 && Number(formatted.replaceAll(',', '')) === 0 ? String(value) : formatted;
};
const formatChange = (value: number | null) => value === null ? placeholder : `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;


function WalletAssetContext({ symbol }: { symbol: string }) {
  const [identity, setIdentity] = useState<{ principal: string | null; generation: number }>({ principal: null, generation: -1 });
  useEffect(() => {
    const sync = () => setIdentity({ principal: sessionPrincipalId(), generation: getSessionGeneration() });
    window.addEventListener('nexi:wallet-session', sync);
    sync();
    return () => window.removeEventListener('nexi:wallet-session', sync);
  }, []);
  const userId = identity.generation === getSessionGeneration() && identity.principal === sessionPrincipalId() ? identity.principal : null;
  const [scope, setScope] = useState<'MAIN' | 'SPOT'>('MAIN');
  const wallet = useQuery(walletOverviewQueryOptions(userId, Boolean(userId)));
  const activity = useQuery({
    queryKey: [...walletQueryKeys.activity(userId), 'asset-detail', symbol],
    queryFn: async ({ signal }) => {
      if (!userId || sessionPrincipalId() !== userId || getSessionGeneration() !== identity.generation) throw new Error('Wallet identity changed before asset activity read');
      return (await api.get<WalletControllerGetActivityResponse>('/wallet/activity', {
        signal,
        params: { limit: 3, asset: symbol },
      })).data;
    },
    enabled: Boolean(userId),
    retry: false,
    staleTime: 15_000,
  });
  const walletDenied = authorizationFailure(wallet.error);
  const activityDenied = authorizationFailure(activity.error);
  const activityStale = activity.isError || activity.isFetching || activity.isStale;
  const walletStale = wallet.isError || wallet.isFetching || wallet.isStale;
  const asset = wallet.data?.assets.find((entry) => entry.asset.toUpperCase() === symbol.toUpperCase());
  const balance = asset?.scopes[scope];
  const rows = activity.data?.activities ?? [];

  return (
    <section aria-labelledby="asset-wallet-context-title" className="mb-4 rounded-xl border border-violet-300/15 bg-[#100A18] p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="asset-wallet-context-title" className="font-semibold">Your {symbol} holdings</h2>
          <p className="mt-1 text-xs text-[#8C8299]">Wallet account balances are separate from market price and USD valuation.</p>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-xs text-[#C3BBD0]">
          Account
          <select aria-label="Asset holdings account scope" value={scope} onChange={(event) => { const next = event.target.value as 'MAIN' | 'SPOT'; if (next === scope) return; if (event.nativeEvent.isTrusted) hapticFeedback('selection'); setScope(next); }} className="nexi-input min-h-11 px-2 text-base leading-[1.375] lg:text-sm lg:leading-5">
            <option value="MAIN">Funding</option>
            <option value="SPOT">Spot</option>
          </select>
        </label>
      </div>
      {!userId ? (
        <p role="status" className="mt-3 text-sm text-[#C3BBD0]">Verify your wallet to view holdings and activity.</p>
      ) : wallet.isPending && !wallet.data ? (
        <p role="status" aria-busy="true" className="mt-3 text-sm text-[#C3BBD0]">Loading account holdings…</p>
      ) : walletDenied || !wallet.data ? (
        <div role="status" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-amber-100">
          <span>Account holdings are unavailable.</span>
          <button type="button" onClick={() => void wallet.refetch()} className="min-h-11 rounded-lg border border-violet-300/20 px-3 text-xs font-semibold text-[#CFC4FF]">Retry holdings</button>
        </div>
      ) : (
        <div className="mt-3">
          {(wallet.isError || wallet.isFetching || wallet.isStale) && <p role="status" className="mb-2 text-xs text-amber-100">Showing the last account snapshot; refresh to check for newer balances.</p>}
          {!balance?.accountExists ? (
            <p role="status" className="text-sm text-[#C3BBD0]">{walletStale ? "Current holdings are not confirmed." : "No holdings in this account scope."}</p>
          ) : (
            <>
              {!walletStale && /^[+]?0+(?:\.0+)?$/.test(balance.total) && <p role="status" className="mb-2 text-xs text-[#C3BBD0]">Verified 0 {symbol} in {scope === 'MAIN' ? 'Funding' : 'Spot'}.</p>}
              <dl className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2 text-xs sm:max-w-2xl">
                {([['Available', balance.available], [scope === 'MAIN' ? 'Locked' : 'Committed', balance.locked], ['Total', balance.total]] as const).map(([label, amount]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[#8C8299]">{label}</dt>
                    <dd className="mt-1 break-all font-mono tabular-nums text-[#F2ECFA]"><bdi>{amount}</bdi> <span>{symbol}</span></dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      )}
      <div className="mt-3 border-t border-violet-300/10 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Recent asset activity</h3>
          {userId && <Link href="/dashboard/wallet#wallet-activity" className="min-h-11 inline-flex items-center text-xs font-semibold text-violet-200 underline underline-offset-2">Wallet history</Link>}
        </div>
        {!userId ? (
          <p className="mt-1 text-xs text-[#8C8299]">Connect a verified wallet to view account records.</p>
        ) : activity.isPending && !activity.data ? (
          <p role="status" aria-busy="true" className="mt-1 text-xs text-[#C3BBD0]">Loading asset activity…</p>
        ) : activityDenied || (activity.isError && !activity.data) ? (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-amber-100">
            <span>Asset activity is unavailable.</span>
            <button type="button" onClick={() => void activity.refetch()} className="min-h-11 rounded-lg border border-violet-300/20 px-3 font-semibold text-[#CFC4FF]">Retry activity</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#C3BBD0]">
            <p role="status">{activityStale ? 'Current asset activity is not confirmed. Refresh to check for newer records.' : 'No recent activity for this asset.'}</p>
            {activityStale && <button type="button" onClick={() => void activity.refetch()} className="min-h-11 rounded-lg border border-violet-300/20 px-3 font-semibold text-[#CFC4FF]">Refresh activity</button>}
          </div>
        ) : (
          <>
            {(activity.isError || activity.isFetching || activity.isStale) && <p role="status" className="mt-1 text-xs text-amber-100">Showing the last loaded activity page.</p>}
            <ul className="mt-1 divide-y divide-violet-300/10">
              {rows.map((entry) => (
                <li key={entry.id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-xs">
                  <span className="min-w-0 break-words text-[#C3BBD0]">{entry.type} · {entry.status}</span>
                  <Link href={'/dashboard/wallet?activityReferenceId=' + encodeURIComponent(entry.referenceId) + '#wallet-activity'} className="min-h-11 inline-flex items-center break-all font-mono text-violet-200 underline underline-offset-2">{entry.referenceType} · {entry.referenceId}</Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

type MarketItem = ReturnType<typeof useFreshMarketData>['marketPairs'][number];
type DetailState = 'LOADING' | 'READY' | 'STALE' | 'UNAVAILABLE';
const detailText = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null;
const detailList = (value: unknown): string | null => Array.isArray(value) ? Array.from(new Set(value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean))).join(', ') || null : null;
const detailValue = (value: unknown): string | null => {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
};
const safeExternalUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
};

function assetDetailModel(item: MarketItem, details: AssetDetails | null, detailState: DetailState) {
  const instrument = instrumentFromMarketPair(item);
  const definition = findAsset(instrument.pair) ?? findAsset(instrument.symbol);
  // Older provider payloads may predate explicit excerpt markers.
  const excerpt = (value: unknown, cap: number) => {
    const text = detailText(value);
    if (!text || text.length !== cap || /[.!?…]$/.test(text)) return text;
    const boundary = text.lastIndexOf(' ');
    return (boundary > 0 ? text.slice(0, boundary) : text).trimEnd() + '…';
  };
  const aboutCopy = excerpt(details?.description, 800)
    ?? detailText(details?.companyOverview)
    ?? excerpt(details?.securityDescription, 500)
    ?? excerpt(details?.pairDescription, 500)
    ?? excerpt(details?.instrumentDescription, 500)
    ?? (detailState === 'LOADING' ? 'Loading approved asset profile…' : detailState === 'UNAVAILABLE' ? 'Descriptive profile details are currently unavailable.' : `${instrument.name} market reference information.`);
  const marketStats = details?.marketStats && typeof details.marketStats === 'object'
    ? details.marketStats as Record<string, unknown>
    : {};
  const metadataSource = detailText(details?.sourceProvider)
    ?? (details?.provenance?.map((entry) => entry.provider).filter(Boolean).join(', ') || placeholder);
  const technicalFacts: Array<[string, string]> = [
    ['Profile availability', detailState === 'STALE' ? 'Refresh unavailable' : details?.status === 'FRESH' ? 'Current' : details?.status === 'STALE' ? 'Updating' : detailState === 'UNAVAILABLE' ? 'Unavailable' : placeholder],
    ['Data source', metadataSource],
    ['Last refreshed', detailText(details?.refreshedAt) ?? placeholder],

  ];
  const aboutFacts: Array<[string, string]> = [];
  if (instrument.category === 'Crypto') {
    aboutFacts.push(
      ['Project', detailText(details?.projectName) ?? instrument.name],
      ['Asset symbol', detailText(details?.assetSymbol) ?? instrument.symbol],
      ['Categories', detailList(details?.categories) ?? placeholder],
    );
  } else if (instrument.category === 'Shares') {
    aboutFacts.push(
      ['Issuer', detailText(details?.companyName) ?? instrument.name],
      ['Sector / industry', [detailText(details?.sector), detailText(details?.industry)].filter(Boolean).join(' / ') || placeholder],
      ['Exchange', detailText(details?.exchange) ?? placeholder],
      ['Exchange code', detailText(details?.exchangeCode) ?? placeholder],
      ['Quote currency', detailText(details?.quoteCurrency) ?? placeholder],
      ['Security type', detailText(details?.securityType) ?? placeholder],
      ['Instrument category', detailText(details?.instrumentCategory) ?? placeholder],
      ['Headquarters', detailText(details?.headquarters) ?? placeholder],
      ['Security description', detailText(details?.securityDescription) ?? placeholder],
    );
  } else if (instrument.category === 'Metal') {
    const specification = details?.specification && typeof details.specification === 'object'
      ? details.specification as Record<string, unknown>
      : {};
    aboutFacts.push(
      ['Instrument', detailText(details?.instrumentDescription) ?? instrument.name],
      ['Metal code', detailText(details?.metalCode) ?? placeholder],
      ['Quote currency', detailText(details?.quoteCurrency) ?? placeholder],
      ['Market session', detailText(details?.marketSessionState) ?? placeholder],
      ['Contract unit', detailValue(specification.unit) ?? placeholder],
      ['Contract size', detailValue(specification.contractSize) ?? placeholder],

    );
  } else if (instrument.category === 'Forex') {
    aboutFacts.push(
      ['Currency pair', detailText(details?.pair) ?? instrument.symbol],
      ['Base currency', detailText(details?.baseCurrencyName) ?? detailText(details?.baseCurrency) ?? placeholder],
      ['Quote currency', detailText(details?.quoteCurrencyName) ?? detailText(details?.quoteCurrency) ?? placeholder],
      ['Market session', detailText(details?.marketSessionState) ?? placeholder],
      ['Provider description source', detailText(details?.providerDescriptionSource) ?? placeholder],
      ['Provider timestamp', detailText(details?.providerTimestamp) ?? placeholder],

      ['Contract size', detailValue(details?.contractSize) ?? placeholder],
    );
  }
  const aboutLinks = ([
    ['Official website', safeExternalUrl(details?.officialWebsite)],
    ['Block explorer', safeExternalUrl(details?.explorer)],
  ] as Array<[string, string | null]>).filter((entry): entry is [string, string] => entry[1] !== null);
  const provenance = (details?.provenance ?? []).filter((entry) => safeExternalUrl(entry.url) !== null);
  const cryptoMarketFacts = instrument.category === 'Crypto' ? [
    ['Market cap (USD, CoinGecko)', detailValue(marketStats.marketCapUsd)],
    ['Fully diluted value (USD, CoinGecko)', detailValue(marketStats.fullyDilutedValuationUsd)],
    ['Market cap rank (CoinGecko)', detailValue(marketStats.marketCapRank)],
    ['24h volume (USD, CoinGecko)', detailValue(marketStats.volume24hUsd)],
    ['Circulating supply (CoinGecko)', detailValue(marketStats.circulatingSupply)],
    ['Total supply (CoinGecko)', detailValue(marketStats.totalSupply)],
    ['Maximum supply (CoinGecko)', detailValue(marketStats.maxSupply)],
    ['Launch date', detailText(details?.launchDate)],
  ] as Array<[string, string | null]> : [];
  const availableCryptoMarketFacts = cryptoMarketFacts.filter((entry): entry is [string, string] => entry[1] !== null);
  const overviewLabels = instrument.category === 'Shares' ? ['Issuer', 'Exchange', 'Sector / industry', 'Quote currency']
    : instrument.category === 'Forex' ? ['Base currency', 'Quote currency', 'Market session']
    : instrument.category === 'Metal' ? ['Quote currency', 'Market session', 'Contract unit'] : [];
  const marketContextFacts = aboutFacts.filter(([label, value]) => overviewLabels.includes(label) && value !== placeholder);
  const displayStatus = marketDisplayStatus(item.dataState, item.sessionState);
  const statusClass = displayStatus === 'Closed'
    ? 'border-white/15 text-[#8C8299]'
    : displayStatus === 'Live'
      ? 'border-emerald-300/20 text-emerald-200'
      : 'border-rose-300/20 text-rose-200';
  return { instrument, definition, aboutCopy, aboutFacts, aboutLinks, technicalFacts, provenance, displayStatus, statusClass, availableCryptoMarketFacts, marketContextFacts };
}

function AssetMarketFact({ label, value }: { label: string; value: string }) {
  const raw = value.replaceAll(',', '');
  const numeric = /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : NaN;
  const eligible = /Market cap \(USD|Fully diluted value \(USD|volume \(USD|supply \(/i.test(label);
  const compact = eligible && Number.isFinite(numeric) && numeric >= 1_000_000
    ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(numeric) : null;
  return <div className="min-w-0">
    <dt className="text-[#8C8299]">{label}</dt>
    <dd className="mt-1 min-w-0 break-words font-mono tabular-nums">
      {compact ? <details><summary className="min-h-11 cursor-pointer py-2" aria-label={label + ', ' + compact + ', show exact value'}>≈{compact}</summary><p className="break-words [overflow-wrap:anywhere] text-xs text-[#C3BBD0]">Exact: {value}</p></details> : value}
    </dd>
  </div>;
}

export default function AssetDetailPage() {
  const params = useParams<{ symbol: string }>();
  const routeSymbol = decodeURIComponent(params.symbol ?? 'BTCUSDT');
  const { setActiveInstrument } = useActiveInstrument();
  const { marketPairs, metal, shares, forex, loading: marketLoading, error: marketError } = useFreshMarketData();
  const [timeframe, setTimeframe] = useState('1h');
  const matchedItem = [...marketPairs, ...metal, ...shares, ...forex].find((item) => normalizePair(item.symbol) === normalizePair(routeSymbol));

  useEffect(() => {
    if (matchedItem) setActiveInstrument(instrumentFromMarketPair(matchedItem));
  }, [matchedItem, setActiveInstrument]);

  if (!matchedItem) {
    return (
      <div className="nexi-page-shell relative flex min-h-full w-full flex-col items-center justify-center gap-4 overflow-x-clip px-6 py-6 text-center text-sm text-[#C3BBD0]">
        <SafeBackButton fallback="/dashboard" label="Back to Quotes Hub" />
        <p>{marketLoading ? 'Loading market asset…' : marketError ? 'Market data is unavailable. This asset cannot be loaded right now.' : 'This market asset is unavailable.'}</p>
      </div>
    );
  }

  return <AssetDetailView item={matchedItem} provider={matchedItem?.provider} timeframe={timeframe} onTimeframeChange={setTimeframe} />;
}

function AssetDetailView({
  item,
  provider,
  timeframe,
  onTimeframeChange,
}: {
  item: MarketItem;
  provider?: string | null;
  timeframe: string;
  onTimeframeChange: (value: string) => void;
}) {
  const detailsQuery = useQuery(assetDetailsQueryOptions(item.symbol));
  const tradingCapabilitiesQuery = useQuery(assetTradingCapabilitiesQueryOptions(item.symbol));
  const details = detailsQuery.data ?? null;
  const spotAvailable = tradingCapabilitiesQuery.data?.spotAvailable === true;
  const marginAvailable = tradingCapabilitiesQuery.data?.marginAvailable === true;
  const detailState: DetailState = detailsQuery.isPending
    ? 'LOADING'
    : detailsQuery.isError || details?.status === 'STALE'
      ? details ? 'STALE' : 'UNAVAILABLE'
      : details ? 'READY' : 'UNAVAILABLE';
  const currentDetails = detailState === 'READY' ? details : null;
  const { instrument, definition, aboutCopy, aboutFacts, aboutLinks, technicalFacts, provenance, displayStatus, statusClass, availableCryptoMarketFacts, marketContextFacts } = assetDetailModel(item, currentDetails, detailState);
  const favorites = useFavoriteAssets();
  const [detailSelection, setDetailSelection] = useState<{ symbol: string; tab: 'Overview' | 'Holdings' | 'Info' }>(
    () => ({ symbol: item.symbol, tab: 'Overview' }),
  );
  const detailTab = detailSelection.symbol === item.symbol ? detailSelection.tab : 'Overview';
  const detailTabs = (instrument.category === 'Crypto'
    ? ['Overview', 'Holdings', 'Info']
    : ['Overview', 'Info']) as Array<'Overview' | 'Holdings' | 'Info'>;
  const onDetailTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const key = event.key;
    if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return;
    event.preventDefault();
    const nextIndex = key === 'Home' ? 0 : key === 'End' ? detailTabs.length - 1
      : (index + (key === 'ArrowRight' ? 1 : -1) + detailTabs.length) % detailTabs.length;
    if (detailTabs[nextIndex] !== detailTab && event.nativeEvent.isTrusted) hapticFeedback('selection');
    setDetailSelection({ symbol: item.symbol, tab: detailTabs[nextIndex] });
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  };


  return (
    <div className="nexi-page-shell relative min-h-full w-full min-w-0 overflow-x-clip px-3 pb-6 pt-3 text-[#F8F6FF] sm:px-4 md:px-8 md:pb-8 md:pt-8">
      <div className="relative mx-auto w-full min-w-0 max-w-6xl">
        <header className="nexi-station-header mb-4 grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 rounded-2xl border p-2.5 sm:gap-3 sm:p-3">
          <SafeBackButton fallback="/dashboard" label="Back to Quotes Hub" className="!min-h-[44px] !min-w-[44px] border-violet-300/20 bg-[#100A18] hover:border-violet-300/45" />
          <div className="min-w-0 flex-1">
            <p className="break-words text-xs font-semibold uppercase tracking-[0.16em] text-[#8C8299]">Asset Detail</p>
            <h1 className="break-words text-[length:var(--nexi-page-heading-size)] font-semibold leading-[1.25] tracking-tight">{instrument.pair}</h1>
          </div>
          <button
            type="button"
            disabled={favorites.status !== 'READY' || favorites.saving}
            aria-label={favorites.isFavorite(instrument.pair) ? 'Remove from favorites' : 'Add to favorites'}
            aria-pressed={favorites.isFavorite(instrument.pair)}
            title={favorites.status === 'READY' ? 'Toggle saved favorite' : favorites.status === 'LOADING' ? 'Loading saved favorites' : favorites.status === 'SIGN_IN_REQUIRED' ? 'Connect your wallet to load favorites' : 'Favorites are unavailable'}
            onClick={() => void favorites.toggleFavorite(instrument.pair)}
            className={`inline-flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-violet-300/20 bg-[#100A18] text-[#C3BBD0] transition-colors hover:border-violet-300/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)] ${favorites.isFavorite(instrument.pair) ? 'text-violet-200' : ''}`}
          >
            <Star className="h-5 w-5" aria-hidden="true" fill={favorites.isFavorite(instrument.pair) ? 'currentColor' : 'none'} />
          </button>
        </header>

        <section className="mb-4 rounded-xl border border-violet-300/15 bg-[#100A18] p-3 sm:p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <AssetIcon item={{ assetId: definition?.id ?? instrument.symbol, symbol: instrument.symbol, displaySymbol: definition?.displaySymbol ?? instrument.symbol, name: instrument.name }} size="md" />
              <div>
                <p className="break-words text-base font-semibold leading-snug sm:text-lg">{instrument.name}</p>
                <p className="text-sm text-[#8C8299]">{instrument.category}</p>
              </div>
            </div>
            <div className="ml-auto min-w-0 text-right">
              <p className="min-w-0 [overflow-wrap:anywhere] text-[1.75rem] tabular-nums leading-[2.125rem]">{item.dataState === 'LIVE' ? formatNumber(instrument.price, instrument.precision ?? 8) : placeholder}</p>
              {item.dataState === 'LIVE' && instrument.price !== null && Number.isFinite(instrument.price) && Number(formatNumber(instrument.price, instrument.precision ?? 8).replaceAll(',', '')) !== instrument.price && <details className="text-xs text-[#C3BBD0]"><summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-2">Full reference value</summary><p className="break-all font-mono tabular-nums">{String(instrument.price)}</p></details>}
              <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
                <span className={`inline-flex rounded border px-1.5 py-0.5 text-xs font-semibold uppercase tracking-[0.06em] ${statusClass}`}>{displayStatus}</span>
                <p className="text-sm leading-5 tabular-nums text-[#C3BBD0]">24h {item.dataState === 'LIVE' ? formatChange(instrument.change24h) : placeholder}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-5 min-w-0 overflow-hidden rounded-xl border border-violet-300/15 bg-[#0B0711]">
          <div className="flex items-center justify-between border-b border-violet-300/10 px-4 py-3">
            <div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-[#A995FF]" aria-hidden="true" /><h2 className="font-semibold">Market chart</h2></div>
            <span className="text-xs text-[#8C8299]">{timeframe === '1d' ? '1D' : timeframe}</span>
          </div>
          <div className="nexi-asset-chart min-w-0">
            <RealtimeTradingChart
              symbol={normalizePair(instrument.pair)}
              type="asset"
              interval={timeframe}
              marketStatus={item.sessionState === 'CLOSED' ? 'CLOSED' : undefined}
              showIndicatorControls={false}
            />
          </div>
          <div className="nexi-scroll-rail flex min-w-0 gap-1 overflow-x-auto border-t border-violet-300/10 p-2">
            <TimeframeSelector interval={timeframe} onChange={onTimeframeChange} />
          </div>
        </section>

        <div className="mb-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {tradingCapabilitiesQuery.isSuccess && (spotAvailable || marginAvailable) && (
            <Link href={`/dashboard/spot?symbol=${encodeURIComponent(instrument.pair)}`} className="flex min-h-12 w-full min-w-0 flex-wrap items-center justify-center gap-2 rounded-lg bg-[#8B5CF6] px-4 text-sm font-semibold text-white transition hover:bg-[#A375FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">
              {spotAvailable && marginAvailable ? 'Open Spot / Margin' : spotAvailable ? 'Open Spot' : 'Open Margin'} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
          <Link href={`/dashboard/binary?symbol=${encodeURIComponent(instrument.pair)}`} className="flex min-h-12 w-full min-w-0 flex-wrap items-center justify-center gap-2 rounded-lg border border-violet-300/25 bg-[#21152F] px-4 text-sm font-semibold text-[#F8F6FF] transition hover:border-violet-300/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">Open Options <ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
        <div role="tablist" aria-label="Asset information" className={"mb-4 grid min-w-0 gap-2 " + (detailTabs.length === 3 ? "grid-cols-3" : "grid-cols-2")} >
          {detailTabs.map((tab, index) => (
            <button key={tab} type="button" role="tab"
              id={'asset-tab-' + tab.toLowerCase()}
              aria-controls={'asset-panel-' + tab.toLowerCase()}
              aria-selected={detailTab === tab}
              tabIndex={detailTab === tab ? 0 : -1}
              onClick={() => setDetailSelection({ symbol: item.symbol, tab })}
              onKeyDown={(event) => onDetailTabKeyDown(event, index)}
              className={'min-h-11 min-w-0 rounded-lg border px-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A995FF] ' + (detailTab === tab ? 'border-violet-300/40 bg-[#2A1742] text-white' : 'border-violet-300/15 text-[#C3BBD0]')}
            >{tab}</button>
          ))}
        </div>
        {instrument.category === 'Crypto' && <section id="asset-panel-holdings" role="tabpanel" aria-labelledby="asset-tab-holdings" tabIndex={0}
          hidden={detailTab !== 'Holdings'} style={{ display: detailTab !== 'Holdings' ? 'none' : undefined }}>
          {detailTab === 'Holdings' && <WalletAssetContext symbol={instrument.symbol} />}
        </section>}
        <section id="asset-panel-overview" role="tabpanel" aria-labelledby="asset-tab-overview" tabIndex={0}
          hidden={detailTab !== 'Overview'} style={{ display: detailTab !== 'Overview' ? 'none' : undefined }}
          className="mb-5 grid gap-4">
          <div className="min-w-0 rounded-xl border border-violet-300/15 bg-[#100A18] p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Market data</h2>{instrument.category === 'Crypto' && <span className={`text-xs ${detailState === 'STALE' || details?.status === 'STALE' ? 'text-amber-200' : 'text-[#8C8299]'}`}>{detailState === 'STALE' || details?.status === 'STALE' ? 'Crypto profile data may be delayed' : details?.status === 'FRESH' ? 'Crypto profile data · USD' : 'Additional crypto market data unavailable'}</span>}</div>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-x-4 gap-y-4 text-sm">
              <div className="min-w-0"><dt className="text-[#8C8299]">Reference volume (24h)</dt><dd className="mt-1 break-words font-mono">{item.dataState === 'LIVE' && instrument.volume24h !== null && Number.isFinite(instrument.volume24h) ? `${String(instrument.volume24h)} ${provider === 'binance-spot' && instrument.category === 'Crypto' && definition?.baseAsset ? definition.baseAsset : '(unit unavailable)'}` : placeholder}</dd></div>
              <div><dt className="text-[#8C8299]">Source</dt><dd className="mt-1 font-mono">{item.dataState === 'LIVE' ? provider ?? placeholder : placeholder}</dd></div>
              <div><dt className="text-[#8C8299]">Updated</dt><dd className="mt-1 font-mono">{item.dataState === 'LIVE' ? <LocalDateTime value={item.observedAt} timeStyle="short" /> : placeholder}</dd></div>
              {marketContextFacts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[#8C8299]">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}
              {availableCryptoMarketFacts.map(([label, value]) => <AssetMarketFact key={label} label={label} value={value} />)}
            </dl>
          </div>
        </section>
        <section id="asset-panel-info" role="tabpanel" aria-labelledby="asset-tab-info" tabIndex={0}
          hidden={detailTab !== 'Info'} style={{ display: detailTab !== 'Info' ? 'none' : undefined }}
          className="mb-5 grid gap-4">
          <div className="min-w-0 rounded-xl border border-violet-300/15 bg-[#100A18] p-4">
            <div className="mb-3 flex items-center gap-2"><Info className="h-4 w-4 text-[#A995FF]" aria-hidden="true" /><h2 className="font-semibold">About {instrument.name}</h2></div>
            <p className="text-sm leading-6 text-[#C3BBD0]">{aboutCopy}</p>
            <p className="mt-2 text-xs text-[#8C8299]">Provider profile excerpt; consult the source for complete information.</p>
            <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-violet-300/10 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {aboutFacts.map(([label, value]) => <div key={label}><dt className="text-[#8C8299]">{label}</dt><dd className="mt-1 break-words font-mono text-[#C3BBD0]">{value}</dd></div>)}
            </dl>
            {aboutLinks.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-3 border-t border-violet-300/10 pt-4">
                {aboutLinks.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer" className="text-xs font-semibold text-violet-200 underline decoration-violet-300/40 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">{label}</a>)}
              </div>
            )}
            {(provenance.length > 0 || technicalFacts.length > 0) && (
              <details className="mt-4 border-t border-violet-300/10 pt-3">
                <summary className="cursor-pointer text-xs font-semibold text-[#8C8299]">Data sources and verification</summary>
                <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">{technicalFacts.map(([label, value]) => <div key={label}><dt className="text-[#8C8299]">{label}</dt><dd className="break-words text-[#C3BBD0]">{value}</dd></div>)}</dl>
                <ul className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                  {provenance.map((entry) => {
                    const href = safeExternalUrl(entry.url);
                    if (!href) return null;
                    const checkedAt = detailText(entry.checkedAt) ?? detailText(entry.verifiedAt);
                    return <li key={href} className="min-w-0"><a href={href} target="_blank" rel="noreferrer" className="break-all text-violet-200 underline decoration-violet-300/40 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">{entry.provider}</a>{checkedAt && <span className="ml-2 break-words text-[#8C8299]">{entry.checkedAt ? 'Checked' : 'Verified'} {checkedAt}</span>}</li>;
                  })}
                </ul>
              </details>
            )}

          </div>
        </section>


      </div>
    </div>
  );
}
