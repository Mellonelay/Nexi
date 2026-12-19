'use client';

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { toast } from 'sonner';
import api from '../lib/api';
import { getSessionGeneration } from '../lib/auth-session';
import { sessionPrincipalId } from '../lib/wallet-auth';
import { normalizePair } from '../state/active-instrument';

type TradingSettings = Record<string, unknown>;
type PublicPreferences = { tradingSettings: TradingSettings | null };
type FavoriteStatus = 'LOADING' | 'READY' | 'SIGN_IN_REQUIRED' | 'UNAVAILABLE';

function normalizedFavoriteSymbol(symbol: string) {
  const normalized = normalizePair(symbol).toUpperCase();
  return normalized || null;
}

function favoriteSymbolsFrom(settings: TradingSettings | null) {
  const saved = settings?.favoriteAssetSymbols;
  if (!Array.isArray(saved)) return [];
  return [...new Set(saved.filter((value): value is string => typeof value === 'string')
    .map(normalizedFavoriteSymbol)
    .filter((value): value is string => value !== null))];
}

function statusFromError(error: unknown): Exclude<FavoriteStatus, 'LOADING' | 'READY'> {
  if (axios.isAxiosError(error) && error.response?.status === 401) {
    return 'SIGN_IN_REQUIRED';
  }
  return 'UNAVAILABLE';
}

function subscribeToWalletSession(onChange: () => void) {
  window.addEventListener('nexi:wallet-session', onChange);
  return () => window.removeEventListener('nexi:wallet-session', onChange);
}

export function useFavoriteAssets() {
  const principal = useSyncExternalStore(subscribeToWalletSession, sessionPrincipalId, () => null);
  const generation = useSyncExternalStore(subscribeToWalletSession, getSessionGeneration, () => 0);
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['settings', 'private', principal, 'favorites', generation] as const,
    [principal, generation]);
  const ownsSession = useCallback(() => principal !== null &&
    sessionPrincipalId() === principal && getSessionGeneration() === generation, [principal, generation]);
  const query = useQuery({
    queryKey,
    enabled: principal !== null,
    retry: false,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      if (!ownsSession() || signal.aborted) throw new axios.CanceledError('Wallet session changed');
      const { data } = await api.get<PublicPreferences>('/auth/preferences', { signal });
      if (!ownsSession() || signal.aborted) throw new axios.CanceledError('Wallet session changed');
      return data;
    },
  });
  const settings = principal && query.isSuccess ? query.data.tradingSettings : null;
  const favoriteSymbols = useMemo(() => favoriteSymbolsFrom(settings), [settings]);
  const favoriteSymbolSet = useMemo(() => new Set(favoriteSymbols), [favoriteSymbols]);
  const status: FavoriteStatus = !principal ? 'SIGN_IN_REQUIRED'
    : query.isError ? statusFromError(query.error) : query.isSuccess ? 'READY' : 'LOADING';
  const pendingWrite = useRef<{ principal: string; generation: number } | null>(null);
  const [savingOwner, setSavingOwner] = useState<typeof pendingWrite.current>(null);
  const saving = savingOwner !== null && savingOwner.principal === principal && savingOwner.generation === generation;

  const isFavorite = useCallback((symbol: string) => {
    const normalized = normalizedFavoriteSymbol(symbol);
    return normalized !== null && favoriteSymbolSet.has(normalized);
  }, [favoriteSymbolSet]);

  const toggleFavorite = useCallback(async (symbol: string) => {
    const normalized = normalizedFavoriteSymbol(symbol);
    if (!normalized || !principal || !ownsSession() || status !== 'READY') return;
    if (pendingWrite.current?.principal === principal && pendingWrite.current.generation === generation) return;

    const wasFavorite = favoriteSymbolSet.has(normalized);
    const next = wasFavorite ? favoriteSymbols.filter(value => value !== normalized) : [...favoriteSymbols, normalized];
    const write = { principal, generation };
    pendingWrite.current = write;
    setSavingOwner(write);
    try {
      const response = await api.patch<PublicPreferences>('/auth/preferences', {
        tradingSettings: { ...settings, favoriteAssetSymbols: next },
      });
      if (!ownsSession()) return;
      queryClient.setQueryData(queryKey, response.data);
      // Settings reads the same preferences document under a separate query.
      void queryClient.invalidateQueries({ queryKey: ['settings', 'private', principal, 'account', generation] });
      toast.success(wasFavorite ? 'Removed from favorites.' : 'Added to favorites.');
    } catch {
      if (ownsSession()) toast.error('Could not update favorites. Try again.');
    } finally {
      if (pendingWrite.current === write) {
        pendingWrite.current = null;
        setSavingOwner(null);
      }
    }
  }, [favoriteSymbolSet, favoriteSymbols, generation, ownsSession, principal, queryClient, queryKey, settings, status]);

  return { favoriteSymbols, status, saving, isFavorite, toggleFavorite };
}
