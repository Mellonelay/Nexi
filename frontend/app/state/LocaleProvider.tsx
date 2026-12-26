'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { preferencesQueryOptions, validPreferenceTimeZone } from '../lib/settings-queries';
import { sessionPrincipalId } from '../lib/wallet-auth';
import { getSessionGeneration } from '../lib/auth-session';
import api from '../lib/api';
import { DEFAULT_LOCALE, LocaleCode, localeFromStoredValue, SUPPORTED_LOCALES } from './locale';
import { messageFor, PublicMessageOverrides, UiMessageKey } from './messages';
import { normalizePublicLocalization } from './public-settings';

type LocaleContextValue = {
  locale: LocaleCode;
  setLocale: (locale: LocaleCode) => void;
  timezone?: string;
  languages: typeof SUPPORTED_LOCALES;
  t: (key: UiMessageKey) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function subscribeWalletSession(onChange: () => void) {
  window.addEventListener('nexi:wallet-session', onChange);
  return () => window.removeEventListener('nexi:wallet-session', onChange);
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const principal = useSyncExternalStore(subscribeWalletSession, sessionPrincipalId, () => null);
  const generation = useSyncExternalStore(subscribeWalletSession, getSessionGeneration, () => 0);
  const preferences = useQuery(preferencesQueryOptions(principal));
  const ownsPreferences = Boolean(principal) && principal === sessionPrincipalId() && generation === getSessionGeneration() && preferences.isSuccess;
  const timezone = ownsPreferences && validPreferenceTimeZone(preferences.data?.timezone) ? preferences.data.timezone : undefined;
  const [locale, setLocaleState] = useState<LocaleCode>(DEFAULT_LOCALE);
  const [translations, setTranslations] = useState<PublicMessageOverrides>({});

  useEffect(() => {
    const stored = window.localStorage.getItem('nexi-locale-code') ?? window.localStorage.getItem('nexi-locale');
    const next = localeFromStoredValue(stored);
    setLocaleState(next);
    document.documentElement.lang = SUPPORTED_LOCALES.find((item) => item.code === next)?.htmlLang ?? 'en';
  }, []);

  useEffect(() => {
    // Do not carry another authenticated account's transient locale into a new session.
    const next = principal ? DEFAULT_LOCALE : localeFromStoredValue(window.localStorage.getItem('nexi-locale-code') ?? window.localStorage.getItem('nexi-locale'));
    setLocaleState(next);
    document.documentElement.lang = SUPPORTED_LOCALES.find((item) => item.code === next)?.htmlLang ?? 'en';
  }, [principal, generation]);

  useEffect(() => {
    if (!ownsPreferences) return;
    const next = localeFromStoredValue(preferences.data?.locale);
    setLocaleState(next);
    document.documentElement.lang = SUPPORTED_LOCALES.find((item) => item.code === next)?.htmlLang ?? 'en';
  }, [ownsPreferences, principal, generation, preferences.data?.locale]);

  useEffect(() => {
    let active = true;
    void api.get<unknown>('/public/config/localization')
      .then(({ data }) => {
        if (active) setTranslations(normalizePublicLocalization(data));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
    window.localStorage.setItem('nexi-locale-code', next);
    window.localStorage.setItem('nexi-locale', next);
    document.documentElement.lang = SUPPORTED_LOCALES.find((item) => item.code === next)?.htmlLang ?? 'en';
  }, []);

  const t = useCallback((key: UiMessageKey) => messageFor(locale, key, translations), [locale, translations]);
  const value = useMemo(() => ({ locale, setLocale, timezone, languages: SUPPORTED_LOCALES, t }), [locale, setLocale, timezone, t]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside LocaleProvider');
  return value;
}
