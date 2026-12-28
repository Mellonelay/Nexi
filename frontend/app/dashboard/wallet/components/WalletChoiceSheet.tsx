'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import ModalSurface from '../../../components/ModalSurface';

interface Choice {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  detail?: ReactNode;
  disabledReason?: string;
}

export function walletNetworkName(name: string | undefined, code: string) {
  const friendly = name?.trim();
  const duplicate = friendly?.toUpperCase().endsWith(' (' + code.toUpperCase() + ')');
  return (duplicate ? friendly?.slice(0, -(code.length + 3)).trim() : friendly) || ({ ETHEREUM: 'Ethereum', BASE: 'Base', BITCOIN: 'Bitcoin', SOLANA: 'Solana', TRON: 'Tron' } as Record<string, string>)[code] || code;
}

function rankChoice(choice: Choice, term: string) {
  const symbol = choice.value.toLowerCase();
  const label = choice.label.toLowerCase();
  const name = choice.description?.toLowerCase() ?? '';
  if (symbol === term) return 0;
  if (label === term || name === term) return 1;
  if (symbol.startsWith(term) || label.startsWith(term)) return 2;
  if (name.startsWith(term)) return 3;
  return [symbol, label, name].some((part) => part.includes(term)) ? 4 : -1;
}

function searchChoices(choices: Choice[], query: string) {
  const term = query.trim().toLowerCase();
  if (!term) return choices;
  return choices.map((item) => ({ item, rank: rankChoice(item, term) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

export default function WalletChoiceSheet({ label, value, choices, onSelect, searchable = false, disabled = false, context, detailLabel }: {
  label: string; value: string; choices: Choice[]; onSelect: (value: string) => void;
  searchable?: boolean; disabled?: boolean; context?: string; detailLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  const search = useRef<HTMLInputElement>(null);
  const selected = choices.find((item) => item.value === value);
  const results = searchChoices(choices, query);
  const close = () => { setOpen(false); setQuery(''); };

  return <div className="min-w-0">
    <button ref={trigger} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={label + ': ' + (selected?.label ?? 'Choose')} disabled={disabled}
      onClick={() => setOpen(true)} className="flex min-h-12 w-full min-w-0 items-center gap-2 rounded-xl border border-violet-300/25 bg-[#151020] px-3 py-2 text-left text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-50">
      {selected?.icon}<span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]"><span className="block text-xs text-[#C3BBD0]">{label}</span><span className="block font-semibold">{selected?.label ?? 'Choose'}</span>{selected?.description && <span className="block text-xs text-[#C3BBD0]">{selected.description}</span>}</span><ChevronDown size={16} aria-hidden="true" />
    </button>
    <ModalSurface open={open} onClose={close} title={'Choose ' + label.toLowerCase()} returnFocus={() => trigger.current}>
      <section className="mt-auto w-full max-w-md rounded-2xl border border-violet-300/25 bg-[var(--nexi-ref-surface-execution)] p-3 text-white shadow-2xl sm:my-auto">
        <div className={'nexi-wallet-picker-header sticky top-0 z-10 rounded-xl bg-[#151020] px-2 pb-2' + (searchable ? ' nexi-wallet-picker-header-searchable' : '')}>
          <div className="nexi-wallet-picker-title flex min-h-11 min-w-0 items-center justify-between gap-2"><div className="min-w-0 py-1"><p className="break-words text-sm font-semibold leading-snug">{'Choose ' + label.toLowerCase()}</p>{context && <p className="break-words text-xs text-[var(--nexi-text-secondary)]">{context}</p>}</div><button type="button" onClick={close} aria-label={'Close ' + label.toLowerCase() + ' picker'} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><X size={19} aria-hidden="true" /></button></div>
          {searchable && <div className="nexi-wallet-picker-search relative min-w-0">
            <label className="sr-only" htmlFor={searchId}>Search assets</label>
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C3BBD0]" />
            <input ref={search} id={searchId} name="asset-search" type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} className="nexi-input min-h-11 w-full !pl-9 !pr-12 !text-base [&::-webkit-search-cancel-button]:appearance-none" placeholder="Name or symbol" />
            {query && <button type="button" onClick={() => { setQuery(''); search.current?.focus(); }} aria-label="Clear asset search" className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-lg text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><X size={16} aria-hidden="true" /></button>}
          </div>}
          {detailLabel && results.length > 0 && <div className="nexi-wallet-picker-columns flex justify-between gap-2 pt-2 text-xs text-[var(--nexi-text-secondary)]" aria-hidden="true"><span>Asset</span><span>{detailLabel}</span></div>}
        </div>
        {results.length ? <ul className="divide-y divide-white/10" aria-label={label}>
          {results.map((item) => <li key={item.value}><button type="button" aria-current={item.value === value || undefined} aria-disabled={Boolean(item.disabledReason)}
            onClick={() => { if (item.disabledReason) return; if (item.value !== value) onSelect(item.value); close(); }}
            className={`grid min-h-12 w-full ${item.detail != null ? "grid-cols-[auto_minmax(0,1fr)_minmax(0,42%)]" : "grid-cols-[auto_minmax(0,1fr)_auto]"} items-center gap-2 rounded-lg px-2 py-3 text-left aria-[current=true]:bg-violet-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 aria-disabled:opacity-65`}>
            <span aria-hidden="true">{item.icon}{!item.icon && item.value === value && <Check size={16} aria-hidden="true" />}</span>
            <span className="min-w-0 break-words text-sm font-semibold">{item.label}{item.description && <span className="block text-xs font-normal text-[#C3BBD0]">{item.description}</span>}{item.disabledReason && <span className="block text-xs font-normal text-amber-100">{item.disabledReason}</span>}</span>
            <span className="min-w-0 text-right text-sm leading-snug tabular-nums [overflow-wrap:anywhere]">{detailLabel && item.detail && <span className="sr-only">{detailLabel}: </span>}{item.detail}{item.icon && item.value === value && <Check className="ml-auto mt-0.5 text-violet-200" size={15} aria-hidden="true" />}</span>
          </button></li>)}
        </ul> : <p className="p-3 text-sm text-[#C3BBD0]" role="status">{searchable ? 'No matching assets. Try another name or symbol.' : 'No choices available.'}</p>}
      </section>
    </ModalSurface>
  </div>;
}
