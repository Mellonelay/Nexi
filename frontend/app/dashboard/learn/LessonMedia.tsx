'use client';

import Image from 'next/image';
import { useState } from 'react';
import { PlayCircle } from 'lucide-react';
import type { LearnMedia } from '../../lib/learn-media';

export function LessonArtwork({ item }: { item: LearnMedia }) {
  const [failed, setFailed] = useState(false);
  const source = item.kind === 'video' ? item.poster : item.url;
  if (!source || failed) return null;
  return <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--nexi-surface)] ${item.kind === 'video' ? 'w-16 aspect-[3/4] sm:w-20' : 'size-16 sm:size-20'}`}>
    <Image src={source} alt="" width={96} height={96} unoptimized className="h-full w-full object-contain" onError={() => setFailed(true)} />
    {item.kind === 'video' && <span className="absolute inset-0 grid place-items-center bg-black/20"><PlayCircle size={28} aria-hidden="true" className="rounded-full bg-black/40 text-white" /></span>}
  </span>;
}

function LessonMediaItem({ item }: { item: LearnMedia }) {
  const [failed, setFailed] = useState(false);
  if (failed) return item.kind === 'video'
    ? <p role="status" className="text-sm text-[var(--nexi-text-secondary)]">The video could not load. Read the written guide below.</p>
    : null;
  if (item.kind === 'image') {
    return <figure className="overflow-hidden rounded-xl border border-white/10 bg-[var(--nexi-surface)]">
      <Image src={item.url} alt={item.altText} width={item.width} height={item.height}
        unoptimized className="h-auto w-full" onError={() => setFailed(true)} />
    </figure>;
  }
  return <figure className="mx-auto w-full max-w-[min(22rem,max(14rem,37dvh))] overflow-hidden rounded-xl border border-white/10 bg-black">
    <video className="block h-auto w-full object-contain" width={item.width} height={item.height}
      src={item.url} poster={item.poster} controls playsInline preload="metadata"
      aria-label={item.altText} onError={() => setFailed(true)}>
      {item.captions && <track kind="captions" src={item.captions} srcLang="en" label="English" />}
      Read the written guide below.
    </video>
  </figure>;
}

export default function LessonMedia({ items }: { items: LearnMedia[] }) {
  if (!items.length) return null;
  return <div className="mt-4 space-y-3">{items.map((item) => <LessonMediaItem key={item.url} item={item} />)}</div>;
}
