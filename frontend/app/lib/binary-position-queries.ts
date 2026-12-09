import { preserveAcceptedTermsOnOmission } from '../dashboard/binary/options-live-status';
import { getSessionGeneration } from './auth-session';
import { queryOptions } from '@tanstack/react-query';
import api from './api';
import { sessionPrincipalId } from './wallet-auth';

export type BinaryPositionSnapshot = {
  rows: unknown[];
  startedAtSocketRevision: number;
};


export const binaryPositionQueryKeys = {
  all: ['binary', 'positions'] as const,
  current: (principalId: string | null | undefined) => ['binary', 'positions', principalId ?? '', 'current', getSessionGeneration()] as const,
  history: (principalId: string | null | undefined) => ['binary', 'positions', principalId ?? '', 'history', getSessionGeneration()] as const,
};

export function binaryPositionQueryOptions(
  principalId: string | null,
  collection: 'current' | 'history',
  enabled: boolean,
  readSocketRevision: () => number,
  recoverInForeground = false,
) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: collection === 'current'
      ? binaryPositionQueryKeys.current(principalId)
      : binaryPositionQueryKeys.history(principalId),
    queryFn: async ({ signal }): Promise<BinaryPositionSnapshot> => {
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error("Session changed before private read");
      if (!principalId || sessionPrincipalId() !== principalId) {
        throw new Error('An authenticated Options account is required.');
      }
      const startedAtSocketRevision = readSocketRevision();
      const response = await api.get<unknown>(`/binary/positions/${collection}`, { signal });
      if (!Array.isArray(response.data)) throw new Error('Options position records returned an invalid shape.');
      return { rows: response.data, startedAtSocketRevision };
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 0,
    // A connected socket can still miss a delivery. Poll only while an owned
    // position requires convergence; the revision-fenced REST snapshot is authoritative.
    refetchInterval: recoverInForeground ? 15_000 : false,
    refetchIntervalInBackground: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function updateBinaryPositionSnapshot(
  snapshot: BinaryPositionSnapshot | undefined,
  rawPosition: unknown,
  collection: 'current' | 'history',
  terminal: boolean,
  socketRevision: number,
): BinaryPositionSnapshot {
  const incoming = rawPosition && typeof rawPosition === 'object' ? rawPosition as Record<string, unknown> : {};
  const existing = snapshot?.rows ?? [];
  const raw = preserveAcceptedTermsOnOmission(incoming, existing);
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' ? row.id : '';
  if (!id) return snapshot ?? { rows: [], startedAtSocketRevision: socketRevision };
  const withoutPosition = existing.filter((value) =>
    !value || typeof value !== 'object' || String((value as Record<string, unknown>).id ?? '') !== id,
  );
  const shouldInclude = collection === 'current' ? !terminal : terminal;
  return {
    rows: shouldInclude ? [raw, ...withoutPosition] : withoutPosition,
    startedAtSocketRevision: socketRevision,
  };
}
