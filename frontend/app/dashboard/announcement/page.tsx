'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, CalendarDays, Megaphone, Search } from 'lucide-react';
import { announcementsQueryOptions } from '../../lib/public-reference-queries';
import { authoritativeValue } from '../../lib/product-states';
import { DataStatePanel, inputClass, PageHeader, PageShell, Panel, PanelHeading, SecondaryButton, SegmentedButton } from '../../components/PagePrimitives';
import SafeBackButton from '../../components/SafeBackButton';
import { useLocale } from '../../state/LocaleProvider';

type RecordValue = Record<string, unknown>;
const categories = ['All'];

export default function AnnouncementPage() {
  const { locale } = useLocale();
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<RecordValue | null>(null);
  const detailHeadingRef = useRef<HTMLHeadingElement>(null);
  const returnFocusRef = useRef<HTMLButtonElement>(null);
  const announcementEndpoint = process.env.NEXT_PUBLIC_ANNOUNCEMENT_ENDPOINT || '/communications/announcements';
  const announcements = useQuery(announcementsQueryOptions(announcementEndpoint, locale));
  const state = announcements.isPending
    ? 'LOADING'
    : announcements.isError
      ? announcements.data !== undefined ? 'STALE' : 'ERROR'
      : 'LIVE';
  const items = state === 'LIVE' ? announcements.data ?? [] : [];
  const displaySelected = state === 'LIVE' ? selected : null;
  useEffect(() => { setSelected(null); }, [locale]);
  const filtered = useMemo(() => items.filter((item) => (category === 'All' || authoritativeValue(item.category) === category) && `${authoritativeValue(item.title)} ${authoritativeValue(item.body)}`.toLowerCase().includes(query.toLowerCase())), [items, category, query]);
  const announcementListClass = displaySelected ? 'hidden lg:block' : 'block';
  useEffect(() => {
    if (selected && window.matchMedia('(max-width: 1023px)').matches) detailHeadingRef.current?.focus();
    else if (!selected && returnFocusRef.current) { returnFocusRef.current.focus(); returnFocusRef.current = null; }
  }, [selected]);
  return <PageShell><PageHeader eyebrow="Announcements" title="Announcements" description="Read updates from NEXI." action={<SecondaryButton onClick={() => void announcements.refetch()}>Refresh</SecondaryButton>} /><section className="mx-auto grid min-w-0 max-w-7xl gap-5 [&>*]:min-w-0 nexi-detail-columns"><Panel className={announcementListClass}><PanelHeading title="Announcement directory" description="Find published updates and open an announcement to read more." /><div className="relative"><Search size={17} className="absolute left-3 top-3 text-[#8C8299]" /><input className={`${inputClass} pl-10`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search announcements" aria-label="Search announcements" /></div><div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Announcement categories">{categories.map((item) => <SegmentedButton key={item} active={category === item} onClick={() => setCategory(item)}>{item}</SegmentedButton>)}</div><div className="mt-5">{state === 'LOADING' && <DataStatePanel state="LOADING" title="Loading announcements" />}{state === 'ERROR' && <DataStatePanel state="ERROR" title="Couldn’t load announcements" />}
{state === 'STALE' && <DataStatePanel state="ERROR" title="Announcements unavailable" message="Current announcements could not be confirmed. Refresh to try again." />}{(state === 'LIVE') && filtered.length === 0 && <DataStatePanel state="EMPTY" title={items.length ? "No announcements match this filter" : "No announcements published"} message={items.length ? "Try a different search or category." : "Published announcements will appear here."} />}{(state === 'LIVE') && filtered.length > 0 && <div className="space-y-3">{filtered.map((item) => <button type="button" key={String(item.id)} onClick={(event) => { returnFocusRef.current = event.currentTarget; setSelected(item); }} className="block w-full rounded-xl border border-[#2B2037] bg-[#171022] p-3 text-left sm:p-4 hover:border-[#49335E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs uppercase tracking-[0.1em] text-[#48C0CC]">Announcement</span><span className="text-xs text-[#8C8299]"><CalendarDays size={13} className="mr-1 inline" />{authoritativeValue(item.updatedAt || item.createdAt)}</span></div><h2 className="mt-2 break-words font-semibold leading-5 sm:mt-3">{authoritativeValue(item.title)}</h2><p className="mt-2 break-words text-sm leading-5 text-[#C3BBD0] sm:leading-6">{authoritativeValue(item.body)}</p></button>)}</div>}</div></Panel><aside className={displaySelected ? 'block' : 'hidden lg:block'}><Panel><PanelHeading title="Announcement detail" action={<Bookmark size={18} className="text-[#8C8299]" />} />{displaySelected ? <SafeBackButton onBack={() => setSelected(null)} label="Back to announcements" showLabel className="mt-2 border-transparent px-2 text-sm font-semibold text-[#A995FF]" /> : null}{displaySelected ? <article><div className="flex items-center gap-2 text-xs text-[#8C8299]"><Megaphone size={15} className="text-[#48C0CC]" />Announcement · {authoritativeValue(displaySelected.updatedAt || displaySelected.createdAt)}</div><h2 ref={detailHeadingRef} tabIndex={-1} className="mt-4 break-words text-xl font-semibold">{authoritativeValue(displaySelected.title)}</h2><p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-[#C3BBD0]">{authoritativeValue(displaySelected.body || displaySelected.content || displaySelected.excerpt)}</p></article> : <DataStatePanel state="UNAVAILABLE" title="Select an announcement to read" message="Announcement details will appear here when available." />}</Panel></aside></section></PageShell>;
}
