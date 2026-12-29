'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, PlayCircle, Search } from 'lucide-react';
import { learnArticlesQueryOptions, learnCategoriesQueryOptions, isLearnAccessDenied, type LearnArticle } from '../../lib/learn-queries';
import { resolveLearnMedia, type LearnMedia } from '../../lib/learn-media';
import { authoritativeValue } from '../../lib/product-states';
import { DataStatePanel, inputClass, Panel, PanelHeading, SegmentedButton } from '../../components/PagePrimitives';
import { useLocale } from '../../state/LocaleProvider';
import { LessonArtwork } from './LessonMedia';
import LessonDetail, { lessonCategory } from './LessonDetail';

type Lesson = {article: LearnArticle; slug: string; category: string; media: LearnMedia[]; video?: LearnMedia};

function presentLesson(article: LearnArticle): Lesson | null {
  if (typeof article.slug !== 'string' || !article.slug.trim()) return null;
  const media = resolveLearnMedia(article.media);
  return {article, slug: article.slug, category: lessonCategory(article), media, video: media.find(item => item.kind === 'video')};
}
function matchesLesson(lesson: Lesson, category: string, query: string) {
  const categoryMatches = category === 'All' || (category === 'Videos' ? Boolean(lesson.video) : lesson.category === category);
  const haystack = `${authoritativeValue(lesson.article.title)} ${authoritativeValue(lesson.article.summary)} ${lesson.category}`;
  return categoryMatches && haystack.toLowerCase().includes(query.trim().toLowerCase());
}
function ArticleCard({ lesson, selected, href, rememberFocus }: {lesson: Lesson; selected: boolean; href: string; rememberFocus: (link: HTMLAnchorElement) => void}) {
  const {article, media, video, category} = lesson;
  const preview = video ?? media[0];
  const Icon = video ? PlayCircle : BookOpen;
  return <Link href={href} prefetch={false} replace scroll={false} onClick={(event) => rememberFocus(event.currentTarget)} aria-current={selected ? 'true' : undefined}
    className="flex min-w-0 gap-3 rounded-xl border border-[#2B2037] bg-[#171022] p-3 text-left hover:border-[#49335E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF] aria-[current=true]:border-violet-300/60">
    {preview && <LessonArtwork key={preview.url} item={preview} />}
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#C3BBD0]"><Icon size={16} aria-hidden="true" className="shrink-0 text-[#48C0CC]" /><span>{video ? video.duration ? `Video · ${video.duration}s` : 'Video' : 'Guide'}</span><span className="break-words text-[#8C8299]">{category}</span></div>
      <p className="mt-1.5 break-words text-base font-semibold leading-5">{authoritativeValue(article.title)}</p>
      <p className="mt-1 break-words text-sm leading-5 text-[#C3BBD0]">{authoritativeValue(article.summary)}</p>
    </div>
  </Link>;
}
function LessonGroup({title, lessons, selectedSlug, lessonHref, rememberFocus}: {title: string; lessons: Lesson[]; selectedSlug: string | null; lessonHref: (slug: string) => string; rememberFocus: (link: HTMLAnchorElement) => void}) {
  if (!lessons.length) return null;
  return <section className="min-w-0 space-y-2"><h3 className="text-sm font-semibold text-[#CFC4FF]">{title}</h3>
    <div className="grid min-w-0 gap-2 sm:gap-3">{lessons.map((lesson) => <ArticleCard key={lesson.slug} lesson={lesson} selected={lesson.slug === selectedSlug} href={lessonHref(lesson.slug)} rememberFocus={rememberFocus} />)}</div>
  </section>;
}
function LessonsList({lessons, categories, selectedSlug, searchRef, lessonHref, rememberFocus, loading, failed, retry}: {lessons: Lesson[]; categories: string[]; selectedSlug: string | null; searchRef: RefObject<HTMLInputElement | null>; lessonHref: (slug: string) => string; rememberFocus: (link: HTMLAnchorElement) => void; loading: boolean; failed: boolean; retry: () => void}) {
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const visible = useMemo(() => lessons.filter((lesson) => matchesLesson(lesson,category,query)),[lessons,category,query]);
  const videos = visible.filter(lesson => lesson.video);
  const guides = visible.filter(lesson => !lesson.video);
  return <Panel>
    <PanelHeading title="Explore lessons" />
    <div className="relative"><Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3 text-[#8C8299]" /><input ref={searchRef} className={`${inputClass} pl-10`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search lessons" aria-label="Search lessons" /></div>
    <div className="nexi-scroll-rail mt-3 flex min-w-0 gap-2 overflow-x-auto pb-1" role="group" aria-label="Learning categories">{categories.map(item => <SegmentedButton key={item} active={category === item} onClick={() => setCategory(item)}>{item}</SegmentedButton>)}</div>
    {loading && <DataStatePanel state="LOADING" title="Loading articles" />}
    {failed && <div className="mt-3"><DataStatePanel state="ERROR" title="Articles unavailable" message="Learning content could not be loaded." /><button type="button" className="min-h-11 text-sm font-semibold text-[#A995FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]" onClick={retry}>Try again</button></div>}
    {!loading && !failed && <div className="mt-4 min-w-0 space-y-5">
      <LessonGroup title="Quick videos" lessons={videos} selectedSlug={selectedSlug} lessonHref={lessonHref} rememberFocus={rememberFocus} />
      <LessonGroup title="Illustrated lessons" lessons={guides} selectedSlug={selectedSlug} lessonHref={lessonHref} rememberFocus={rememberFocus} />
      {!visible.length && <DataStatePanel state="EMPTY" title={lessons.length ? 'No lessons match' : 'No lessons published'} message={lessons.length ? 'Try another search or category.' : 'Learning resources will appear here.'} />}
    </div>}
  </Panel>;
}

export default function LearnPage() {
  const {locale} = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedSlug = params.get('lesson')?.trim() || null;
  const articlesQuery = useQuery(learnArticlesQueryOptions(locale));
  const categoriesQuery = useQuery(learnCategoriesQueryOptions());
  const articleData = isLearnAccessDenied(articlesQuery.error) ? undefined : articlesQuery.data;
  const lessons = useMemo(() => (articleData ?? []).map(presentLesson).filter((lesson): lesson is Lesson => lesson !== null),[articleData]);
  const categoryNames = [...new Set(['All','Videos',...(categoriesQuery.data ?? []).map(item => authoritativeValue(item.name)).filter(name => name !== '—')])];
  const selected = lessons.find(lesson => lesson.slug === selectedSlug);
  const searchRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLAnchorElement>(null);
  const previousSlug = useRef<string | null>(null);
  function lessonHref(slug: string | null) {
    const next = new URLSearchParams(params.toString());
    if (slug) next.set('lesson',slug); else next.delete('lesson');
    const search = next.toString();
    return search ? `${pathname}?${search}` : pathname;
  }
  useEffect(() => {
    if (!selectedSlug && previousSlug.current) {
      (returnFocusRef.current?.isConnected ? returnFocusRef.current : searchRef.current)?.focus();
      returnFocusRef.current = null;
    }
    previousSlug.current = selectedSlug;
  },[selectedSlug]);

  return <section className="mx-auto grid min-w-0 max-w-7xl gap-4 [&>*]:min-w-0 nexi-detail-columns">
    <div className={selectedSlug ? 'hidden lg:block' : 'block'}>
      <LessonsList lessons={lessons} categories={categoryNames} selectedSlug={selectedSlug} searchRef={searchRef}
        lessonHref={lessonHref} rememberFocus={(link)=>{returnFocusRef.current=link;}} loading={articlesQuery.isPending}
        failed={articlesQuery.isError && !articleData} retry={()=>void articlesQuery.refetch()} />
    </div>
    <aside className={selectedSlug ? 'block' : 'hidden lg:block'}>
      {selectedSlug ? <LessonDetail key={selectedSlug} slug={selectedSlug} locale={locale} summary={selected?.article ?? null} close={() => router.replace(lessonHref(null), {scroll:false})} />
        : <Panel><DataStatePanel state="UNAVAILABLE" title="Select a lesson" message="Choose a video or illustrated guide." /></Panel>}
    </aside>
  </section>;
}
