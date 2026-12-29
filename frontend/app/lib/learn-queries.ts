import { queryOptions } from '@tanstack/react-query';
import { publicContentApi } from './api';
import { isAxiosError } from 'axios';

// A definitive denial differs from a failed background refresh.
export function isLearnAccessDenied(error: unknown) {
  return isAxiosError(error) && [401, 403, 404].includes(error.response?.status ?? 0);
}

export type LearnArticle = {
  id?: unknown;
  slug?: unknown;
  title?: unknown;
  summary?: unknown;
  body?: unknown;
  category?: { name?: unknown } | unknown;
  status?: unknown;
  media?: unknown;
};
type LearnCategory = { id?: unknown; name?: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isLearnArticle(value: unknown): value is LearnArticle {
  return isRecord(value) && typeof value.slug === 'string' && value.slug.length > 0;
}

function validatedList<T>(value: unknown, valid: (item: unknown) => item is T, label: string): T[] {
  if (!Array.isArray(value) || !value.every(valid)) throw new Error(`Invalid ${label} response.`);
  return value;
}
function isLearnCategory(value: unknown): value is LearnCategory {
  return isRecord(value) && typeof value.name === 'string';
}

const learnQueryKeys = {
  articles: (locale: string) => ['public', 'learn', 'articles', locale] as const,
  categories: ['public', 'learn', 'categories'] as const,
  article: (locale: string, slug: string | null) => ['public', 'learn', 'article', locale, slug] as const,
};

export function learnArticlesQueryOptions(locale: string) {
  return queryOptions({
    queryKey: learnQueryKeys.articles(locale),
    queryFn: async ({ signal }) => {
      const response = await publicContentApi.get('/communications/learn', { params: { locale }, signal });
      return validatedList(response.data, isLearnArticle, 'learning article');
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function learnCategoriesQueryOptions() {
  return queryOptions({
    queryKey: learnQueryKeys.categories,
    queryFn: async ({ signal }) => {
      const response = await publicContentApi.get('/communications/learn/categories', { signal });
      return validatedList(response.data, isLearnCategory, 'learning category');
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function learnArticleQueryOptions(locale: string, slug: string | null) {
  return queryOptions({
    queryKey: learnQueryKeys.article(locale, slug),
    queryFn: async ({ signal }) => {
      if (!slug) throw new Error('An article slug is required.');
      const response = await publicContentApi.get(`/communications/learn/${encodeURIComponent(slug)}`, {
        params: { locale },
        signal,
      });
      if (!isLearnArticle(response.data) || response.data.slug !== slug) throw new Error('Invalid learning article detail.');
      return response.data;
    },
    enabled: Boolean(slug),
    staleTime: 60_000,
    retry: false,
  });
}
