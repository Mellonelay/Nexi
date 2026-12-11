const primaryRoutes = new Set([
  'dashboard',
  'spot',
  'binary',
  'wallet',
  'mining',
  'loans',
  'support',
  'announcement',
  'learn',
  'messages',
  'settings',
]);

export function isSafeNexiRoute(route: string) {
  if (!route.startsWith('/dashboard/') && route !== '/dashboard') return false;
  const path = route.split(/[?#]/, 1)[0];
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 1 && parts[0] === 'dashboard') return true;
  if (parts.length === 2 && primaryRoutes.has(parts[1])) return true;
  return parts.length === 3 && parts[1] === 'asset' && Boolean(parts[2]);
}

export function previousSafeRoute(history: string[], current: string, fallback: string) {
  const safeFallback = isSafeNexiRoute(fallback) ? fallback : '/dashboard';
  const hasSafePrevious = history.at(-1) === current && isSafeNexiRoute(history.at(-2) ?? '');
  const target = hasSafePrevious
    ? history.at(-2) as string
    : safeFallback;
  return {
    target,
    history: hasSafePrevious ? history.slice(0, -1) : [current],
  };
}

export type DashboardVisit = { route: string; entryId: string | null };

export function scrollHistoryMarker(state: unknown, route: string, createId: () => string) {
  const current = state && typeof state === 'object' && !Array.isArray(state)
    ? state as Record<string, unknown> : {};
  const marker = current.nexiScrollEntry as { route?: unknown; id?: unknown } | undefined;
  if (marker?.route === route && typeof marker.id === 'string' && marker.id)
    return { id: marker.id, state: current, changed: false };
  const id = createId();
  return { id, state: { ...current, nexiScrollEntry: { route, id } }, changed: true };
}

export function updateDashboardVisits(history: DashboardVisit[], visit: DashboardVisit, returning: boolean) {
  if (!isSafeNexiRoute(visit.route)) return history;
  if (returning && visit.entryId !== null) {
    const index = history.findLastIndex(item => item.entryId === visit.entryId && item.route === visit.route);
    if (index >= 0) return history.slice(0, index + 1);
  }
  const last = history.at(-1);
  if (last?.route === visit.route && (last.entryId === visit.entryId || last.entryId === null))
    return [...history.slice(0, -1), visit];
  return [...history, visit].slice(-20);
}

export function entryScrollKey(id: string, route: string) {
  return JSON.stringify([id, route]);
}
