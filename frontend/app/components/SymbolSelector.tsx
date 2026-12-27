'use client';

import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { instrumentPickerGeometry } from '../lib/instrument-picker-geometry';
import { visibleDockClearance } from '../lib/viewport-obstruction';
import { useFreshMarketData, MarketPair } from '../hooks/useMarketData';
import AssetIcon from './AssetIcon';
import { findAsset, type AssetCategory } from '../lib/asset-registry';
import { normalizePair } from '../state/active-instrument';
import { formatMarketDecimal } from '../lib/format-market-decimal';

interface SymbolSelectorProps {
  readonly currentSymbol: string;
  readonly onSelect: (symbol: string) => void;
  readonly cryptoOnly?: boolean;
  readonly compact?: boolean;
  readonly freshnessAware?: boolean;
}

export default function SymbolSelector({ currentSymbol, onSelect, cryptoOnly = false, compact = false, freshnessAware = false }: SymbolSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuGeometry, setMenuGeometry] = useState({ top: 72, left: 12, width: 296, maxHeight: 320, sheet: false });
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<AssetCategory>('Crypto');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { marketPairs, metal, shares, forex, loading, error } = useFreshMarketData(freshnessAware);
  const normalizedCurrent = normalizePair(currentSymbol);
  const currentAsset = findAsset(currentSymbol);

  useEffect(() => {
    const asset = findAsset(currentSymbol);
    if (!cryptoOnly && asset) setActiveTab(asset.category);
  }, [cryptoOnly, currentSymbol]);

  const getList = (): MarketPair[] => {
    if (cryptoOnly) return marketPairs;
    if (query.trim()) return [...marketPairs, ...shares, ...metal, ...forex];
    switch (activeTab) {
      case 'Crypto': return marketPairs;
      case 'Metals': return metal;
      case 'Stocks': return shares;
      case 'Forex': return forex;
      default: return marketPairs;
    }
  };

  useLayoutEffect(() => {
    if (!isOpen) return;

    let frame = 0;
    const positionMenu = () => {
      frame = 0;
      const viewport = window.visualViewport;
      const anchor = dropdownRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const root = getComputedStyle(document.documentElement);
      const inset = (name: string) => Math.max(0, parseFloat(root.getPropertyValue(name)) || 0);
      const top = viewport?.offsetTop ?? 0;
      const height = viewport?.height ?? window.innerHeight;
      const dock = document.querySelector<HTMLElement>('.nexi-mobile-dock-wrap')?.getBoundingClientRect();
      const shortLandscape = height < 400 && (viewport?.width ?? window.innerWidth) > height;
      const clearance = shortLandscape ? inset('--nexi-safe-bottom') : visibleDockClearance(top, height, inset('--nexi-safe-bottom'),
        document.documentElement.classList.contains('nexi-flow-fallback') ? null : dock);
      const next = instrumentPickerGeometry({
        top, left: viewport?.offsetLeft ?? 0,
        width: viewport?.width ?? window.innerWidth, height,
        safeTop: inset('--nexi-safe-top'), safeBottom: clearance,
        safeLeft: inset('--nexi-safe-left'), safeRight: inset('--nexi-safe-right'),
      }, anchor);
      setMenuGeometry(previous => Object.keys(next).every(key => next[key as keyof typeof next] === previous[key as keyof typeof previous]) ? previous : next);
    };

    const schedulePosition = () => {
      if (!frame) frame = window.requestAnimationFrame(positionMenu);
    };
    const handlePageScroll = (event: Event) => {
      if (event.target instanceof Node && (dropdownRef.current?.contains(event.target) || menuRef.current?.contains(event.target))) return;
      schedulePosition();
    };
    positionMenu();
    window.addEventListener('resize', schedulePosition);
    window.addEventListener('nexi:dock-measured', schedulePosition);
    window.addEventListener('scroll', handlePageScroll, true);
    window.visualViewport?.addEventListener('resize', schedulePosition);
    window.visualViewport?.addEventListener('scroll', schedulePosition);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedulePosition);
      window.removeEventListener('nexi:dock-measured', schedulePosition);
      window.removeEventListener('scroll', handlePageScroll, true);
      window.visualViewport?.removeEventListener('resize', schedulePosition);
      window.visualViewport?.removeEventListener('scroll', schedulePosition);
    };
  }, [isOpen]);

  const pairLabel = currentAsset?.pair ?? currentSymbol;
  const pairSeparator = pairLabel.indexOf('/');
  const term = query.trim().toLowerCase().replace(/[\s/_-]+/g, '');
  const options = getList().filter((item) => !term || [item.pair, item.symbol, item.name]
    .some((value) => value.toLowerCase().replace(/[\s/_-]+/g, '').includes(term)));
  const setOpen = (open: boolean) => {
    if (open) {
      setQuery('');
      setActiveTab(currentAsset?.category ?? 'Crypto');
    }
    setIsOpen(open);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
      <div className="relative min-w-0" ref={dropdownRef}>
      <Dialog.Trigger asChild>
      <button
        ref={triggerRef}
        type="button"
        className={`nexi-interactive nexi-symbol-selector-trigger flex min-h-[var(--nexi-touch-target)] min-w-0 max-w-full items-center gap-1.5 px-2 ${compact ? "text-base sm:text-lg" : "text-lg"} font-semibold transition-colors hover:text-gray-300`}
      >
        {currentAsset && <AssetIcon item={{ assetId: currentAsset.id, symbol: currentAsset.symbol, displaySymbol: currentAsset.displaySymbol, name: currentAsset.name }} size={compact ? "sm" : "md"} />}
        <span className="min-w-0 whitespace-normal text-left leading-tight">
          {pairSeparator > 0 ? <><span className="whitespace-nowrap">{pairLabel.slice(0, pairSeparator + 1)}</span><wbr /><span className="whitespace-nowrap">{pairLabel.slice(pairSeparator + 1)}</span></> : pairLabel}
        </span>
        <ChevronDown size={compact ? 18 : 20} className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[99] bg-[var(--nexi-glass-overlay)]" />
        <Dialog.Content ref={menuRef} aria-describedby={undefined}
          onOpenAutoFocus={(event) => { event.preventDefault(); menuRef.current?.querySelector<HTMLElement>('[data-picker-close]')?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (triggerRef.current?.isConnected) triggerRef.current.focus({ preventScroll: true });
            else document.getElementById('nexi-primary-scroll')?.focus({ preventScroll: true });
          }}
          data-picker-sheet={menuGeometry.sheet || undefined}
          data-picker-short={menuGeometry.maxHeight < 132 || undefined}
          className={'nexi-instrument-picker fixed z-[100] flex flex-col rounded-xl border border-white/10 bg-[var(--nexi-surface-execution)] shadow-xl' + (menuGeometry.maxHeight >= 132 ? ' nexi-instrument-picker-grid' : '')}
          style={{ top: menuGeometry.top, left: menuGeometry.left, width: menuGeometry.width, maxHeight: menuGeometry.maxHeight }}>
          <div className="nexi-picker-header flex min-w-0 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3">
            <Dialog.Title className="min-w-0 break-words text-sm font-semibold">Choose a market</Dialog.Title>
            <Dialog.Close data-picker-close aria-label="Close market picker" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2"><X size={18} aria-hidden="true" /></Dialog.Close>
          </div>
          <label className="nexi-picker-search mx-3 my-2 flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-white/15 px-3 text-[var(--nexi-text-secondary)] focus-within:border-violet-300">
            <Search size={17} aria-hidden="true" className="shrink-0" />
            <span className="sr-only">Search markets</span>
            <input type="search" value={query} onChange={(event) => {
              setQuery(event.target.value);
              if (listRef.current) listRef.current.scrollTop = 0;
            }} placeholder="Search markets" className="min-w-0 flex-1 bg-transparent text-base text-white outline-none" />
          </label>
          {!cryptoOnly && (
            <div className="grid shrink-0 grid-cols-4 border-b border-white/10" role="group" aria-label="Asset categories">
              {(['Crypto', 'Stocks', 'Metals', 'Forex'] as AssetCategory[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={!term && activeTab === tab}
                  data-haptic="selection"
                  onClick={() => { setQuery(''); setActiveTab(tab); if (listRef.current) listRef.current.scrollTop = 0; }}
                  className={`min-h-[44px] min-w-0 px-1 py-2 text-xs font-semibold transition-colors ${!term && activeTab === tab
                      ? 'border-b-2 border-[#7353DD] bg-white/5 text-white'
                      : 'text-[var(--nexi-text-secondary)] hover:text-white'
                    }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}

          {/* List */}
          <div ref={listRef} className="nexi-instrument-list min-h-0 flex-1 overflow-y-auto overscroll-contain" role="group" aria-label="Available instruments">
            {(loading || error) && <p className="p-4 text-sm text-[#8C8299]" role="status">{loading ? 'Loading prices…' : freshnessAware ? 'Price refresh failed. Some prices may be unavailable.' : 'Prices unavailable. You can still explore instruments.'}</p>}
            {term && options.length === 0 && <p className="px-3 py-4 text-sm text-[var(--nexi-text-secondary)]" role="status">No matching markets.</p>}
            {options.map((item: MarketPair) => {
              const selected = normalizedCurrent === normalizePair(item.symbol);
              const hasPrice = item.dataState === 'LIVE' && item.source !== 'fallback' && item.price !== null && Number.isFinite(item.price) && (!freshnessAware || (item.sessionState !== 'CLOSED' && item.price > 0));
              return (
                <button
                  key={item.symbol}
                  type="button"
                  aria-pressed={selected}
                  data-haptic="selection"
                  onClick={() => {
                    onSelect(item.symbol);
                    setOpen(false);
                  }}
                  className="grid min-h-14 w-full cursor-pointer grid-cols-[minmax(0,1fr)_minmax(0,auto)_1rem] items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-white/5 aria-pressed:bg-violet-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AssetIcon item={item} />
                    <div className="min-w-0">
                      <div className="break-words text-sm font-bold text-white">
                        {item.pair}
                      </div>
                      <div className="break-words text-xs leading-4 text-gray-400">{item.name}</div>
                    </div>
                  </div>
                  <div className="min-w-0 max-w-[7.25rem] text-right [overflow-wrap:anywhere]">
                    <span className="block min-w-0 break-words font-mono text-sm font-semibold tabular-nums text-white">{hasPrice ? (freshnessAware ? formatMarketDecimal(String(item.price)) : new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 }).format(item.price!)) : freshnessAware && item.sessionState === 'CLOSED' ? 'Closed' : 'Unavailable'}</span>
                  </div>
                  {selected && <Check size={16} aria-hidden="true" className="text-violet-200" />}
                </button>
              );
            })}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
