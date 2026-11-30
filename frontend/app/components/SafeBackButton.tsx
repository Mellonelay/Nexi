'use client';

import { ArrowLeft } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { isSafeNexiRoute, previousSafeRoute } from '../lib/nexi-navigation';

const HISTORY_KEY = 'nexi:dashboard-route-history';
let restoreRoute: string | null = null;

function readHistory() {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((route): route is string => typeof route === 'string' && isSafeNexiRoute(route)) : [];
  } catch {
    return [];
  }
}

function writeHistory(history: string[]) {
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-20)));
  } catch {
    // Private browsing may deny session storage; the deterministic fallback still works.
  }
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

  useEffect(() => {
    const onPop = () => {
      restoreRoute = currentRoute(window.location.pathname, window.location.search.slice(1));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useLayoutEffect(() => {
    const restoreTarget = restoreRoute;
    restoreRoute = null;
    const returning = restoreTarget === route;
    const main = document.getElementById('nexi-primary-scroll');
    if (!main) return;
    const path = pathname;
    const changed = previousPath.current !== null && previousPath.current !== path;
    const target = returning ? positions.current.get(route) ?? 0 : 0;
    previousPath.current = path;
    let frame = 0;
    let observer: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      if (timer !== undefined) clearTimeout(timer);
    };
    const save = () => {
      const entries = positions.current;
      entries.delete(route);
      entries.set(route, main.scrollTop);
      if (entries.size > 20) entries.delete(entries.keys().next().value!);
    };
    if (changed || returning) {
      const apply = () => {
        main.scrollTop = target;
        if (main.scrollTop >= target - 1) stop();
      };
      frame = requestAnimationFrame(apply);
      if (returning && target > 0 && typeof ResizeObserver !== 'undefined') {
        const content = main.querySelector('.nexi-dashboard-content');
        if (content) {
          observer = new ResizeObserver(apply);
          observer.observe(content);
          timer = setTimeout(stop, 1500);
        }
      }
    }
    main.addEventListener('scroll', save, { passive: true });
    // Do not fight intentional user input while a route is loading.
    main.addEventListener('pointerdown', stop);
    main.addEventListener('wheel', stop, { passive: true });
    main.addEventListener('keydown', stop);
    return () => {
      stop();
      main.removeEventListener('scroll', save);
      main.removeEventListener('pointerdown', stop);
      main.removeEventListener('wheel', stop);
      main.removeEventListener('keydown', stop);
    };
  }, [pathname, route]);

  useEffect(() => {
    if (!isSafeNexiRoute(route)) return;
    const history = readHistory();
    if (history.at(-1) === route) return;
    if (history.at(-2) === route) {
      writeHistory(history.slice(0, -1));
      return;
    }
    writeHistory([...history, route]);
  }, [route]);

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
    const result = previousSafeRoute(readHistory(), route, fallback);
    writeHistory(result.history);
    restoreRoute = result.target;
    router.replace(result.target, { scroll: false });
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
