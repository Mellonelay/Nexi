import { queryOptions } from '@tanstack/react-query';
import api from './api';

export type LearnArticle = {
  id?: unknown;
  slug?: unknown;
  title?: unknown;
  summary?: unknown;
  body?: unknown;
  category?: { name?: unknown } | unknown;
  status?: unknown;
};
export type LearnCategory = { id?: unknown; name?: unknown };

export const learnQueryKeys = {
  articles: (locale: string) => ['public', 'learn', 'articles', locale] as const,
  categories: ['public', 'learn', 'categories'] as const,
  article: (locale: string, slug: string | null) => ['public', 'learn', 'article', locale, slug] as const,
};

export function learnArticlesQueryOptions(locale: string) {
  return queryOptions({
    queryKey: learnQueryKeys.articles(locale),
    queryFn: async ({ signal }) => {
      const response = await api.get('/communications/learn', { params: { locale }, signal });
      return Array.isArray(response.data) ? response.data as LearnArticle[] : [];
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function learnCategoriesQueryOptions() {
  return queryOptions({
    queryKey: learnQueryKeys.categories,
    queryFn: async ({ signal }) => {
      const response = await api.get('/communications/learn/categories', { signal });
      return Array.isArray(response.data) ? response.data as LearnCategory[] : [];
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
      const response = await api.get(`/communications/learn/${encodeURIComponent(slug)}`, {
        params: { locale },
        signal,
      });
      return response.data && typeof response.data === 'object'
        ? response.data as LearnArticle
        : null;
    },
    enabled: Boolean(slug),
    staleTime: 60_000,
    retry: false,
  });
}
