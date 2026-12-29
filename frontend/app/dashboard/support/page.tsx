'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChartCandlestick, ChevronDown, Mail, MessageCircle, Search, Send, UserRound, WalletCards } from 'lucide-react';
import Link from 'next/link';
import { supportContactsQueryOptions } from '../../lib/public-reference-queries';
import { inputClass, PageHeader, PageShell, Panel, PanelHeading, SegmentedButton } from '../../components/PagePrimitives';

import { helpTopics } from './help-topics';

type SupportContacts = { telegramUrl: string | null; email: string | null };

const categories = ['All topics', 'Wallet', 'Account', 'Trading', 'Finance'];
const categoryIcons = { Wallet: WalletCards, Account: UserRound, Trading: ChartCandlestick, Finance: WalletCards } as const;

function configuredTelegramUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const telegram = new URL(value);
  const allowed = telegram.protocol === 'https:' && telegram.hostname === 't.me'
    && telegram.pathname.length > 1 && !telegram.username && !telegram.password
    && !telegram.search && !telegram.hash;
  return allowed ? telegram.href : null;
}

function configuredSupportEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim();
  // The address becomes a mailto: URL; reject URI delimiters and control characters.
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email) ? email : null;
}

function supportActions(value: unknown): SupportContacts {
  const contacts = value && typeof value === 'object' ? value as Partial<SupportContacts> : {};
  return {
    telegramUrl: configuredTelegramUrl(contacts.telegramUrl),
    email: configuredSupportEmail(contacts.email),
  };
}

export default function SupportPage() {
  const [category, setCategory] = useState('All topics');
  const [query, setQuery] = useState('');
  const contactsQuery = useQuery(supportContactsQueryOptions());
  const contacts = contactsQuery.isError ? supportActions(null) : supportActions(contactsQuery.data);
  const contactsState = contactsQuery.isPending ? 'loading' : contactsQuery.isError || contactsQuery.data === undefined ? 'unavailable' : 'ready';

  const filtered = useMemo(() => helpTopics.filter((topic) =>
    (category === 'All topics' || topic.category === category)
    && (topic.question + ' ' + topic.answer).toLowerCase().includes(query.trim().toLowerCase())), [category, query]);
  const telegramUsername = contacts.telegramUrl
    ? contacts.telegramUrl.split('/').filter(Boolean).pop() ?? null
    : null;

  return (
    <PageShell>
      <PageHeader eyebrow="Help center" title="Help" description="Browse help topics or contact NEXI." action={<Link href="/dashboard/messages" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-violet-300/30 px-3 text-sm font-semibold text-[#CFC4FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]"><MessageCircle size={17} aria-hidden="true" />Messages</Link>} />
      <section className="mx-auto min-w-0 max-w-7xl space-y-3 sm:space-y-5">
        <Panel>
          <PanelHeading title="Find help" description="Search guidance for common account and product questions." />
          <div className="relative min-w-0">
            <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3 text-[#8C8299]" />
            <input className={`${inputClass} pl-10`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search help topics" aria-label="Search help topics" />
          </div>
          <div className="nexi-scroll-rail mt-3 flex min-w-0 gap-2 overflow-x-auto pb-1 sm:mt-4" role="group" aria-label="Support categories">
            {categories.map((item) => <SegmentedButton key={item} active={category === item} onClick={() => setCategory(item)}>{item}</SegmentedButton>)}
          </div>
          <div className="mt-3 space-y-2 sm:mt-5 sm:space-y-3" role="group" aria-label="Frequently asked questions">
            {filtered.length ? filtered.map((topic) => {
              const Icon = categoryIcons[topic.category];
              return <details key={topic.id} className="group rounded-xl border border-[#2B2037] bg-[#171022]">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)] [&::-webkit-details-marker]:hidden">
                  <Icon size={18} aria-hidden="true" className="shrink-0 text-[#48C0CC]" />
                  <span className="min-w-0 flex-1 break-words">{topic.question}</span>
                  <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-[#A995FF] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="border-t border-white/10 px-3 pb-3 pt-2">
                  <p className="max-w-[68ch] break-words text-pretty text-base leading-7 text-[#C3BBD0]">{topic.answer}</p>
                  <Link href={`/dashboard/learn?lesson=${encodeURIComponent(topic.lesson)}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[#A995FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">Read the related guide <ChevronDown size={14} aria-hidden="true" className="-rotate-90" /></Link>
                </div>
              </details>;
            }) : <p className="rounded-xl border border-dashed border-[#49335E] p-5 text-sm text-[#8C8299]" role="status">No help topic matches. Try a different search or category.</p>}

          </div>
        </Panel>

        <Panel>
          <PanelHeading title="Contact NEXI" description="Need help with your account or a specific request?" />
          <Link href="/dashboard/messages" className="mb-3 flex min-h-12 items-center gap-3 rounded-xl border border-violet-300/30 bg-violet-400/10 px-3 font-semibold text-[#CFC4FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]"><MessageCircle size={19} aria-hidden="true" />Message NEXI Support</Link>
          {contactsState === 'ready' && (contacts.telegramUrl || contacts.email) ? (
            <div className="grid min-w-0 gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))" }}>
              {contacts.telegramUrl && (
                <div className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 sm:p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold"><Send size={17} aria-hidden="true" className="text-[#48C0CC]" />Telegram</div>
                  <p className="mt-2 text-sm text-[#C3BBD0]">{telegramUsername?.startsWith('+') ? 'Telegram support' : `@${telegramUsername}`}</p>
                  <a href={contacts.telegramUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#A995FF] underline-offset-4 hover:underline">Open Telegram</a>
                </div>
              )}
              {contacts.email && (
                <div className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 sm:p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold"><Mail size={17} aria-hidden="true" className="text-[#48C0CC]" />Email</div>
                  <p className="mt-2 break-words text-sm text-[#C3BBD0]">{contacts.email}</p>
                  <a href={`mailto:${contacts.email}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#A995FF] underline-offset-4 hover:underline">Send email</a>
                </div>
              )}
            </div>
          ) : null}
        </Panel>
      </section>
    </PageShell>
  );
}
