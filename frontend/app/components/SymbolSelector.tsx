'use client';

import { useState, useRef, useEffect, useLayoutEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { instrumentPickerGeometry } from '../lib/instrument-picker-geometry';
import { visibleDockClearance } from '../lib/viewport-obstruction';
import { useMarketData, MarketPair } from '../hooks/useMarketData';
import AssetIcon from './AssetIcon';
import { findAsset, type AssetCategory } from '../lib/asset-registry';
import { normalizePair } from '../state/active-instrument';

interface SymbolSelectorProps {
  readonly currentSymbol: string;
  readonly onSelect: (symbol: string) => void;
  readonly cryptoOnly?: boolean;
  readonly compact?: boolean;
}

export default function SymbolSelector({ currentSymbol, onSelect, cryptoOnly = false, compact = false }: SymbolSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuGeometry, setMenuGeometry] = useState({ top: 72, left: 12, width: 296, maxHeight: 320, sheet: false });
  const pickerId = useId();
  const [activeTab, setActiveTab] = useState<AssetCategory>('Crypto');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { marketPairs, metal, shares, forex, loading, error } = useMarketData();
  const normalizedCurrent = normalizePair(currentSymbol);
  const currentAsset = findAsset(currentSymbol);

  useEffect(() => {
    const asset = findAsset(currentSymbol);
    if (!cryptoOnly && asset) setActiveTab(asset.category);
  }, [cryptoOnly, currentSymbol]);

  const getList = (): MarketPair[] => {
    if (cryptoOnly) return marketPairs;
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
      const clearance = visibleDockClearance(top, height, inset('--nexi-safe-bottom'),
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

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!dropdownRef.current?.contains(event.target as Node) && !menuRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const options = getList();
  const closePicker = () => {
    setIsOpen(false);
    dropdownRef.current?.querySelector('button')?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (isOpen) menuRef.current?.querySelector<HTMLElement>('[data-picker-close]')?.focus({ preventScroll: true });
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className={`nexi-interactive nexi-symbol-selector-trigger flex min-h-[44px] min-w-0 max-w-full items-center gap-2 ${compact ? "text-base sm:text-lg" : "text-lg"} font-bold transition-colors hover:text-gray-300`}
        aria-controls={pickerId}
        aria-expanded={isOpen}
      >
        {currentAsset && <AssetIcon item={{ assetId: currentAsset.id, symbol: currentAsset.symbol, displaySymbol: currentAsset.displaySymbol, name: currentAsset.name }} size={compact ? "sm" : "md"} />}
        <span className="min-w-0 whitespace-normal break-words text-left leading-tight">
          {currentAsset?.pair ?? currentSymbol}
        </span>
        <ChevronDown size={compact ? 18 : 20} className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Content */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div ref={menuRef} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); closePicker(); } }} id={pickerId} role="group" aria-label="Choose an instrument" data-picker-sheet={menuGeometry.sheet || undefined} className="nexi-instrument-picker fixed z-[100] flex flex-col rounded-xl border border-white/10 bg-[#100A18] shadow-xl" style={{ top: menuGeometry.top, left: menuGeometry.left, width: menuGeometry.width, maxHeight: menuGeometry.maxHeight }}>
          <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3">
            <span className="min-w-0 break-words text-sm font-semibold">Choose an instrument</span>
            <button type="button" data-picker-close onClick={closePicker} aria-label="Close instrument picker" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg"><X size={18} aria-hidden="true" /></button>
          </div>
          {/* Tabs */}
          {!cryptoOnly && (
            <div className="grid shrink-0 grid-cols-4 border-b border-white/10" role="group" aria-label="Asset categories">
              {(['Crypto', 'Stocks', 'Metals', 'Forex'] as AssetCategory[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={activeTab === tab}
                  data-haptic="selection"
                  onClick={() => { if (activeTab !== tab) setActiveTab(tab); }}
                  className={`min-h-[44px] min-w-0 px-1 py-2 text-xs font-semibold transition-colors ${activeTab === tab
                      ? 'border-b-2 border-[#7353DD] bg-white/5 text-white'
                      : 'text-gray-500 hover:text-gray-300'
                    }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}

          {/* List */}
          <div className="nexi-instrument-list min-h-0 flex-1 overflow-y-auto overscroll-contain" role="group" aria-label="Available instruments">
            {(loading || error) && <p className="p-4 text-sm text-[#8C8299]" role="status">{loading ? 'Loading prices…' : 'Prices unavailable. You can still explore instruments.'}</p>}
            {options.map((item: MarketPair) => {
              const hasPrice = item.dataState === 'LIVE' && item.source !== 'fallback' && item.price !== null && Number.isFinite(item.price);
              return (
                <button
                  key={item.symbol}
                  type="button"
                  aria-pressed={normalizedCurrent === normalizePair(item.symbol)}
                  data-haptic="selection"
                  onClick={() => {
                    onSelect(item.symbol);
                    closePicker();
                  }}
                  className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 px-3 py-3 text-left transition-colors hover:bg-white/5"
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
                  <div className="min-w-0 max-w-[46%] pl-2 text-right">
                    <span className="block min-w-0 break-words font-mono text-sm font-semibold tabular-nums text-white">{hasPrice ? new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 }).format(item.price!) : 'Unavailable'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
