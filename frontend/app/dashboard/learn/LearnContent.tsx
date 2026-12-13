'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Search } from 'lucide-react';
import { learnArticleQueryOptions, learnArticlesQueryOptions, learnCategoriesQueryOptions, type LearnArticle } from '../../lib/learn-queries';
import { authoritativeValue } from '../../lib/product-states';
import { DataStatePanel, inputClass, Panel, PanelHeading, SegmentedButton } from '../../components/PagePrimitives';
import { useLocale } from '../../state/LocaleProvider';

function articleCategoryValue(category: LearnArticle['category']) {
  if (typeof category === 'object' && category !== null && 'name' in category) {
    return (category as { name?: unknown }).name;
  }
  return category;
}

export default function LearnPage() {
  const { locale } = useLocale();
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<LearnArticle | null>(null);
  const articlesQuery = useQuery(learnArticlesQueryOptions(locale));
  const categoriesQuery = useQuery(learnCategoriesQueryOptions());
  const state = articlesQuery.isPending
    ? 'LOADING'
    : articlesQuery.isError
      ? articlesQuery.data ? 'STALE' : 'ERROR'
      : articlesQuery.data ? 'LIVE' : 'ERROR';
  const articles = state === 'LIVE' ? articlesQuery.data ?? [] : [];
  const categories = categoriesQuery.isError ? [] : categoriesQuery.data ?? [];
  const selectedSlug = typeof selected?.slug === 'string' ? selected.slug.trim() || null : null;
  const selectedArticleQuery = useQuery(learnArticleQueryOptions(locale, selectedSlug));
  const selectedArticle = selectedArticleQuery.data ?? selected;
  const selectedArticleLoading = Boolean(selectedSlug && selectedArticleQuery.isLoading);
  const selectedArticleFailed = Boolean(selectedSlug && selectedArticleQuery.isError);
  const selectedArticleUnavailable = Boolean(
    selected &&
      (!selectedSlug ||
        (selectedArticleQuery.isSuccess && !selectedArticleQuery.data)),
  );
  const detailHeadingRef = useRef<HTMLHeadingElement>(null);
  const returnFocusRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setSelected(null); }, [locale]);

  const openArticle = (item: LearnArticle) => setSelected(item);
  const categoryNames = ['All', ...categories.map((item) => authoritativeValue(item.name)).filter((item) => item !== '—')];
  const visible = useMemo(() => articles.filter((item) => {
    const itemCategory = authoritativeValue(articleCategoryValue(item.category));
    return (category === 'All' || itemCategory === category) && `${authoritativeValue(item.title)} ${authoritativeValue(item.summary)}`.toLowerCase().includes(query.toLowerCase());
  }), [articles, category, query]);
  const lessonListClass = selected ? 'hidden lg:block' : 'block';
  useEffect(() => {
    if (selected && window.matchMedia('(max-width: 1023px)').matches) detailHeadingRef.current?.focus();
    else if (!selected && returnFocusRef.current) { returnFocusRef.current.focus(); returnFocusRef.current = null; }
  }, [selected]);
  return <section className="mx-auto grid min-w-0 max-w-7xl gap-5 [&>*]:min-w-0 nexi-detail-columns"><div className="min-w-0 space-y-5"><Panel className={lessonListClass}><PanelHeading title="Articles" description="Published learning resources." /><div className="relative"><Search size={17} className="absolute left-3 top-3 text-[#8C8299]" /><input className={`${inputClass} pl-10`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search lessons" aria-label="Search lessons" /></div><div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Learning categories">{categoryNames.map((item) => <SegmentedButton key={item} active={category === item} onClick={() => setCategory(item)}>{item}</SegmentedButton>)}</div>{state === 'LOADING' && <DataStatePanel state="LOADING" title="Loading articles" />}{state === 'ERROR' && <DataStatePanel state="ERROR" title="Articles unavailable" message="Learning content could not be loaded." />}{state === 'STALE' && <DataStatePanel state="ERROR" title="Articles unavailable" message="Current learning content could not be confirmed. Refresh to try again." />}{state === 'LIVE' && <div className="mt-4 grid gap-3 md:grid-cols-2">{visible.map((item) => { const itemCategory = authoritativeValue(articleCategoryValue(item.category)); return <button type="button" key={String(item.id ?? item.slug)} onClick={(event) => { returnFocusRef.current = event.currentTarget; void openArticle(item); }} className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 text-left hover:border-[#49335E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"><div className="flex items-center gap-3"><BookOpen size={18} className="text-[#48C0CC]" /><span className="text-xs uppercase tracking-[0.1em] text-[#8C8299]">{itemCategory}</span></div><h2 className="mt-3 break-words font-semibold leading-5">{authoritativeValue(item.title)}</h2><p className="mt-2 break-words text-sm leading-5 text-[#C3BBD0]">{authoritativeValue(item.summary)}</p></button>; })}</div>}{state === 'LIVE' && visible.length === 0 && <DataStatePanel state="EMPTY" title={articles.length ? "No articles match this filter" : "No articles published"} message={articles.length ? "Try a different search or category." : "Published learning resources will appear here."} />}</Panel></div><aside className={selected ? 'block' : 'hidden lg:block'}><Panel><PanelHeading title="Article" />{selected && <button type="button" onClick={() => setSelected(null)} className="mb-3 min-h-11 text-sm font-semibold text-[#A995FF] underline-offset-4 hover:underline lg:hidden">Back to lessons</button>}{selectedArticle ? <article>
  <p className="text-xs uppercase tracking-[0.12em] text-[#48C0CC]">{authoritativeValue(articleCategoryValue(selectedArticle.category))}</p>
  <h2 ref={detailHeadingRef} tabIndex={-1} className="mt-3 break-words text-xl font-semibold">{authoritativeValue(selectedArticle.title)}</h2>
  {selectedArticleLoading && <p role="status" className="mt-2 text-xs text-[#C3BBD0]">Loading full article…</p>}
  {selectedArticleFailed && (
    <div className="mt-2 space-y-2">
      <p role="status" className="text-xs text-amber-200">
        {selectedArticleQuery.data
          ? "The full article could not be refreshed. Showing previously loaded content."
          : "The full article could not be loaded. Showing the lesson summary."}
      </p>
      <button type="button" onClick={() => { void selectedArticleQuery.refetch(); }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#A995FF] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">
        Try again
      </button>
    </div>
  )}
  {selectedArticleUnavailable && (
    <div className="mt-2 space-y-2">
      <p role="status" className="text-xs text-amber-200">
        {selectedSlug
          ? "The full article is unavailable. Showing the lesson summary."
          : "This lesson has no full article. Showing its available summary."}
      </p>
      {selectedSlug && (
        <button type="button" onClick={() => { void selectedArticleQuery.refetch(); }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#A995FF] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">
          Try again
        </button>
      )}
    </div>
  )}
  <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-[#C3BBD0]">{authoritativeValue(selectedArticle.body ?? selectedArticle.summary)}</p>
  <p className="mt-5 text-xs text-[#8C8299]">Media is unavailable for this article.</p>
</article> : <DataStatePanel state="UNAVAILABLE" title="Select a lesson" message="Select an article to read its full text." />}</Panel></aside></section>;
}
