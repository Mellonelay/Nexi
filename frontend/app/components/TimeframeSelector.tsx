'use client';

import { useEffect, useRef } from 'react';

const timeframes = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'] as const;
export type ChartInterval = typeof timeframes[number];

interface TimeframeSelectorProps {
  interval: string;
  onChange: (interval: ChartInterval) => void;
}


export default function TimeframeSelector({ interval, onChange }: TimeframeSelectorProps) {
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = rail.current;
    const selected = host?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!host || !selected) return;
    const bounds = host.getBoundingClientRect(), item = selected.getBoundingClientRect();
    if (item.left < bounds.left) host.scrollLeft -= bounds.left - item.left;
    else if (item.right > bounds.right) host.scrollLeft += item.right - bounds.right;
  }, [interval]);
  return (
    <div ref={rail} role="group" aria-label="Chart timeframe" className="nexi-scroll-rail flex min-w-0 items-center gap-1 overflow-x-auto text-xs font-semibold">
      {timeframes.map((tf) => (
        <button key={tf} type="button" aria-pressed={interval === tf} data-haptic="selection" onClick={() => { if (interval !== tf) onChange(tf); }}
          className={`nexi-interactive min-h-11 min-w-11 shrink-0 rounded-lg px-2 transition-colors ${interval === tf ? 'bg-[#2A1742] text-[#F8F6FF]' : 'text-[#8C8299] hover:bg-white/5 hover:text-white'}`}>
          {tf}
        </button>
      ))}
    </div>
  );
}
