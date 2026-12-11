'use client';

import { ArrowLeft } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isSafeNexiRoute, previousSafeRoute, scrollHistoryMarker, updateDashboardVisits, entryScrollKey, type DashboardVisit } from '../lib/nexi-navigation';

const HISTORY_KEY = 'nexi:dashboard-route-history';
const SCROLL_KEY = 'nexi:dashboard-entry-scroll';
const RESTORE_EVENT = 'nexi:restore-dashboard-entry';
let restoreRoute: { route: string; entryId: string | null } | null = null;
let entrySerial = 0;

function readHistory(): DashboardVisit[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(value) ? value.flatMap((item): DashboardVisit[] => {
      const visit = typeof item === 'string' ? { route: item, entryId: null } : item;
      return visit && typeof visit.route === 'string' && isSafeNexiRoute(visit.route)
        ? [{ route: visit.route, entryId: typeof visit.entryId === 'string' ? visit.entryId : null }] : [];
    }).slice(-20) : [];
  } catch {
    return [];
  }
}

function writeHistory(history: DashboardVisit[]) {
  try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-20))); }
  catch { /* Private browsing may deny session storage. */ }
}

function currentEntryId(route: string) {
  const navigation = (window as Window & { navigation?: { currentEntry?: { key?: string } } }).navigation;
  const key = navigation?.currentEntry?.key;
  if (key) return 'navigation:' + key;
  // Preserve all Next.js-owned fields; never replace the router's state object
  // with an application-only object.
  const marker = scrollHistoryMarker(window.history.state, route,
    () => 'history:' + performance.timeOrigin + ':' + (++entrySerial));
  if (marker.changed) {
    try { window.history.replaceState(marker.state, ''); } catch { /* Unsupported host. */ }
  }
  return marker.id;
}

function currentRoute(pathname: string, search: string) {
  return `${pathname}${search ? `?${search}` : ''}`;
}

export function RouteHistoryTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const route = currentRoute(pathname, search);

  const previousPath = useRef<string | null>(null);
  const positions = useRef(new Map<string, number>());
  const restoredStorage = useRef(false);
  const [traversal, setTraversal] = useState(0);

  useEffect(() => {
    const onPop = () => {
      restoreRoute = { route: currentRoute(window.location.pathname, new URLSearchParams(window.location.search).toString()), entryId: null };
      setTraversal(value => value + 1);
    };
    const refreshEntry = () => setTraversal(value => value + 1);
    window.addEventListener('popstate', onPop, true);
    window.addEventListener('hashchange', refreshEntry);
    window.addEventListener(RESTORE_EVENT, refreshEntry);
    return () => {
      window.removeEventListener('popstate', onPop, true);
      window.removeEventListener('hashchange', refreshEntry);
      window.removeEventListener(RESTORE_EVENT, refreshEntry);
    };
  }, []);

  useLayoutEffect(() => {
    const browserRoute = () => currentRoute(window.location.pathname, new URLSearchParams(window.location.search).toString());
    // The browser may traverse before App Router commits the new route.
    if (browserRoute() !== route || !isSafeNexiRoute(route)) return;
    const main = document.getElementById('nexi-primary-scroll');
    if (!main) return;
    if (!restoredStorage.current) {
      restoredStorage.current = true;
      try {
        const stored: unknown = JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? '[]');
        if (Array.isArray(stored)) positions.current = new Map(stored.filter((item): item is [string, number] =>
          Array.isArray(item) && typeof item[0] === 'string' && typeof item[1] === 'number' && Number.isFinite(item[1]) && item[1] >= 0).slice(-20));
      } catch { /* Storage is optional. */ }
    }
    const entryId = currentEntryId(route);
    const key = entryScrollKey(entryId, route);
    const request = restoreRoute?.route === route ? restoreRoute : null;
    if (request) restoreRoute = null;
    const initial = previousPath.current === null;
    const changed = !initial && previousPath.current !== pathname;
    previousPath.current = pathname;
    const source = request?.entryId ? entryScrollKey(request.entryId, route) : key;
    const hasHash = Boolean(window.location.hash);
    const target = request ? positions.current.get(source) ?? (changed && !hasHash ? 0 : null)
      : hasHash ? null : initial ? positions.current.get(key) ?? null : changed ? 0 : null;
    const flow = () => document.documentElement.classList.contains('nexi-flow-fallback');
    const readOffset = () => flow() ? window.scrollY : main.scrollTop;
    const writeOffset = (value: number) => {
      if (flow()) window.scrollTo({ top: value, behavior: 'instant' });
      else main.scrollTop = value;
    };
    let frame = 0;
    let observer: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hashTarget = hasHash && target === null ? window.location.hash.slice(1) : null;
    let restoring = target !== null || hashTarget !== null;
    let expected = readOffset();
    let preserveTarget = restoring;
    const stop = () => {
      restoring = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      if (timer !== undefined) clearTimeout(timer);
    };
    const remember = (offset: number) => {
      const entries = positions.current;
      entries.delete(key);
      entries.set(key, offset);
      if (entries.size > 20) entries.delete(entries.keys().next().value!);
    };
    const save = () => {
      if (browserRoute() !== route) return;
      // A temporary clamped offset from our own restoration is not departure state.
      if (preserveTarget && Math.abs(readOffset() - expected) <= 1) return;
      preserveTarget = false;
      stop();
      remember(readOffset());
    };
    const capture = () => {
      if (browserRoute() === route && !preserveTarget) remember(readOffset());
      try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(Array.from(positions.current.entries()))); }
      catch { /* Storage is optional. */ }
    };
    const onIntent = () => {
      preserveTarget = false;
      stop();
      capture();
    };
    const onNavigationClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href]')) capture();
    };
    if (target !== null) {
      remember(target);
      const apply = () => {
        if (!restoring || browserRoute() !== route) return;
        writeOffset(target);
        expected = readOffset();
        if (Math.abs(expected - target) <= 1) {
          preserveTarget = false;
          remember(expected);
          stop();
        }
      };
      frame = requestAnimationFrame(apply);
      if (target > 0 && typeof ResizeObserver !== 'undefined') {
        const content = main.querySelector('.nexi-dashboard-content');
        if (content) {
          observer = new ResizeObserver(apply);
          observer.observe(content);
        }
      }
      timer = setTimeout(stop, 1500);
    } else if (hashTarget !== null) {
      const applyHash = () => {
        if (!restoring || browserRoute() !== route) return;
        let id = hashTarget;
        try { id = decodeURIComponent(id); } catch { /* Preserve literal hash. */ }
        const anchor = document.getElementById(id);
        if (!anchor || !main.contains(anchor)) return;
        anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
        expected = readOffset();
        preserveTarget = false;
        remember(expected);
        stop();
      };
      frame = requestAnimationFrame(applyHash);
      const content = main.querySelector('.nexi-dashboard-content');
      if (content && typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(applyHash);
        observer.observe(content);
      }
      timer = setTimeout(stop, 1500);
    } else {
      remember(readOffset());
    }
    main.addEventListener('scroll', save, { passive: true });
    const saveDocument = () => { if (flow()) save(); };
    window.addEventListener('scroll', saveDocument, { passive: true });
    main.addEventListener('pointerdown', onIntent);
    main.addEventListener('wheel', onIntent, { passive: true });
    main.addEventListener('keydown', onIntent);
    document.addEventListener('click', onNavigationClick, true);
    window.addEventListener('pagehide', capture);
    const history = readHistory();
    const visit = { route, entryId };
    if (request?.entryId && history.at(-1)?.entryId === request.entryId && history.at(-1)?.route === route) {
      writeHistory([...history.slice(0, -1), visit]);
    } else {
      writeHistory(updateDashboardVisits(history, visit, Boolean(request)));
    }
    return () => {
      stop();
      try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(Array.from(positions.current.entries()))); }
      catch { /* Storage is optional. */ }
      main.removeEventListener('scroll', save);
      window.removeEventListener('scroll', saveDocument);
      main.removeEventListener('pointerdown', onIntent);
      main.removeEventListener('wheel', onIntent);
      main.removeEventListener('keydown', onIntent);
      document.removeEventListener('click', onNavigationClick, true);
      window.removeEventListener('pagehide', capture);
    };
  }, [pathname, route, traversal]);

  return null;
}

export default function SafeBackButton({
  fallback = '/dashboard',
  label = 'Back',
  className = '',
  onBack,
  showLabel = false,
}: {
  fallback?: string;
  label?: string;
  className?: string;
  onBack?: () => void;
  showLabel?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const route = currentRoute(pathname, searchParams.toString());

  const goBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    const history = readHistory();
    const result = previousSafeRoute(history.map(visit => visit.route), route, fallback);
    const previous = history.at(-1)?.route === route && history.at(-2)?.route === result.target
      ? history.at(-2) : undefined;
    writeHistory(previous ? history.slice(0, -1) : [{ route, entryId: null }]);
    restoreRoute = { route: result.target, entryId: previous?.entryId ?? null };
    if (result.target === route) window.dispatchEvent(new Event(RESTORE_EVENT));
    else router.replace(result.target, { scroll: false });
  };

  return (
    <button
      type="button"
      aria-label={label}
      onClick={goBack}
      className={`nexi-interactive inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-violet-300/15 text-[#C3BBD0] transition hover:border-violet-300/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)] ${className}`}
    >
      <ArrowLeft size={18} aria-hidden="true" />
      <span className={showLabel ? '' : 'sr-only'}>{label}</span>
    </button>
  );
}
