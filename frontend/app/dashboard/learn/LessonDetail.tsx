'use client';

import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { Panel } from '../../components/PagePrimitives';
import { learnArticleQueryOptions, isLearnAccessDenied, type LearnArticle } from '../../lib/learn-queries';
import { resolveLearnMedia } from '../../lib/learn-media';
import { authoritativeValue } from '../../lib/product-states';
import LessonMedia from './LessonMedia';
import LessonProse from './LessonProse';

export function lessonCategory(item: LearnArticle) {
  const c = item.category;
  return authoritativeValue(typeof c === 'object' && c !== null && 'name' in c ? (c as {name?: unknown}).name : c);
}

type LessonRead =
  | { kind: 'confirmed'; article: LearnArticle }
  | { kind: 'loading' | 'failed'; article: LearnArticle | null }
  | { kind: 'unavailable'; article: null };

function lessonRead(data: LearnArticle | undefined, error: unknown, pending: boolean, summary: LearnArticle | null): LessonRead {
  if (isLearnAccessDenied(error)) return {kind: 'unavailable', article: null};
  if (data) return {kind: 'confirmed', article: data};
  return {kind: pending ? 'loading' : 'failed', article: summary};
}

function LessonReadNotice({read, retry}: {read: LessonRead; retry: () => void}) {
  if (read.kind === 'confirmed') return null;
  if (read.kind === 'loading') return <p role="status" className="mt-3 text-sm text-[#C3BBD0]">Loading lesson…</p>;
  if (read.kind === 'unavailable') return <p role="status" className="mt-3 text-sm text-[#C3BBD0]">This lesson is no longer available.</p>;
  return <div className="mt-3 space-y-1">
    <p role="status" className="text-sm text-[#C3BBD0]">{read.article ? 'Showing the lesson summary.' : 'This lesson could not be loaded.'}</p>
    <button type="button" onClick={retry} className="min-h-11 text-sm font-semibold text-[#A995FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">Try again</button>
  </div>;
}
function LessonBody({read}: {read: LessonRead}) {
  const body = read.kind === 'confirmed' ? read.article.body ?? read.article.summary : read.article?.summary;
  return <>
    {read.kind === 'confirmed' && <LessonMedia items={resolveLearnMedia(read.article.media)} />}
    {typeof body === 'string' && body.trim() && <LessonProse value={body} />}
  </>;
}

export default function LessonDetail({slug, locale, summary, close}: {slug: string; locale: string; summary: LearnArticle | null; close: () => void}) {
  const query = useQuery(learnArticleQueryOptions(locale, slug));
  const read = lessonRead(query.data, query.error, query.isPending, summary);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) heading.current?.focus();
  }, [slug]);
  return <Panel><article>
    <button type="button" onClick={close} className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#A995FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"><ChevronLeft size={19} aria-hidden="true" />Back to lessons</button>
    {read.article && <p className="text-xs font-semibold text-[#48C0CC]">{lessonCategory(read.article)}</p>}
    <h2 ref={heading} tabIndex={-1} className="mt-1 text-balance break-words text-xl font-semibold leading-snug">{read.article ? authoritativeValue(read.article.title) : 'Lesson'}</h2>
    <LessonReadNotice read={read} retry={() => void query.refetch()} />
    <LessonBody read={read} />
  </article></Panel>;
}
