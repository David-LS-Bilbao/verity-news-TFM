/**
 * useNews - Custom Hook con React Query
 *
 * PRIVACY FIX: Ahora pasa token de autenticacion para:
 * - Favoritos: Filtrado per-user (junction table)
 * - Noticias: Enriquecimiento con estado de favorito per-user
 *
 * SPRINT 22: Actualizado para aceptar cualquier topic (string) en lugar de string
 */

import { useQuery, useQueryClient, useIsFetching, type Query, type InfiniteData } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
  fetchNews,
  fetchNewsByCategory,
  fetchFavorites,
  type NewsResponse,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBackendStatus } from '@/hooks/useBackendStatus';
import { canRefreshNews, ensureFreshNews } from '@/lib/news-freshness';
import { preserveAppliedFreshness, useReaderFreshness } from '@/hooks/useReaderFreshness';

export interface UseNewsParams {
  category?: string; // Sprint 22: Cambiado de string a string para soportar topics dinámicos
  limit?: number;
  offset?: number;
  refetchInterval?: number;
}

export function useNews(params: UseNewsParams = {}) {
  const { category = 'general', limit = 50, offset = 0, refetchInterval } = params;
  const { getToken, user, loading: authLoading } = useAuth();
  const { isReady: backendReady } = useBackendStatus();
  const requiresAuth = category === 'local' || category === 'favorites';
  const queryClient = useQueryClient();
  const queryKey = ['news', category, limit, offset, user?.uid ?? 'anon'];

  const staleTime = canRefreshNews(category) ? 0 : (category as string) === 'favorites' ? 2 * 60 * 1000 : undefined;

  const query = useQuery<NewsResponse>({
    queryKey,

    queryFn: async () => {
      // Get fresh token for this request
      const token = user ? await getToken() || undefined : undefined;
      if (user && !token) throw new Error('Authentication token is unavailable');
      if (requiresAuth && !token) {
        throw new Error('Authentication token not ready yet');
      }

      let result;
      if ((category as string) === 'favorites') {
        result = await fetchFavorites(limit, offset, token);
      } else if (category === 'general') {
        result = await fetchNews(limit, offset, token);
      } else {
        result = await fetchNewsByCategory(category, limit, offset, token);
      }

      return preserveAppliedFreshness(result, queryClient.getQueryData<NewsResponse>(queryKey));
    },

    placeholderData: (previous, previousQuery) => previousQuery?.queryKey.at(-1) === (user?.uid ?? 'anon') ? previous : undefined,
    enabled: backendReady && !authLoading && !!category && (!requiresAuth || !!user),
    staleTime,
    refetchOnMount: canRefreshNews(category) ? 'always' : true,
    refetchOnWindowFocus: canRefreshNews(category) ? false : undefined,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
  const freshness = useReaderFreshness({ category, identity: user?.uid ?? 'anon',
    enabled: backendReady && !authLoading && offset === 0,
    firstPage: query.isPlaceholderData ? undefined : query.data, refetch: query.refetch });
  return { ...query, ...freshness };
}

export function usePrefetchNews() {
  const queryClient = useQueryClient();
  const { user, getToken, loading } = useAuth();

  return (params: UseNewsParams) => {
    const { category = 'general', limit = 50, offset = 0 } = params;

    if (loading || (!user && ['favorites', 'local'].includes(category))) return;
    queryClient.prefetchQuery({
      queryKey: ['news', category, limit, offset, user?.uid ?? 'anon'],
      queryFn: async () => {
        const token = user ? await getToken() || undefined : undefined;
        if (user && !token) throw new Error('Authentication token is unavailable');
        if ((category as string) === 'favorites') {
          return fetchFavorites(limit, offset, token);
        } else if (category === 'general') {
          return fetchNews(limit, offset, token);
        } else {
          return fetchNewsByCategory(category, limit, offset, token);
        }
      },
    });
  };
}

export function useInvalidateNews() {
  const queryClient = useQueryClient();

  return useCallback(
    (category?: string, invalidateAll: boolean = false) => {
      if (invalidateAll) {
        queryClient.invalidateQueries({ queryKey: ['news'] });
      } else if (category) {
        queryClient.invalidateQueries({ queryKey: ['news', category] });
      } else {
        queryClient.invalidateQueries({ queryKey: ['news'] });
      }
    },
    [queryClient]
  );
}

export function useNewsRefresh() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const identity = user?.uid ?? 'anon';
  const matches = useCallback((query: Query) => {
    const [family] = query.queryKey;
    return family === 'dashboard' ||
      ((family === 'news' || family === 'news-infinite') && query.queryKey.at(-1) === identity);
  }, [identity]);
  const fetching = useIsFetching({ predicate: matches });
  const [refreshing, setRefreshing] = useState(false);

  return {
    refresh: async (category?: string) => {
      setRefreshing(true);
      try {
        const selected = (query: Query) => matches(query) &&
          (!category || query.queryKey[0] === 'dashboard' || query.queryKey[1] === category);
        const activeLists = queryClient.getQueryCache().findAll({ predicate: query =>
          selected(query) && ['news', 'news-infinite'].includes(String(query.queryKey[0])) && query.getObserversCount() > 0,
        });
        const categories = category ? [category] : [...new Set(activeLists.map(query => String(query.queryKey[1])))];
        if (categories.length === 0) categories.push('general');
        // Keep the existing list visible while checking once; subsequent GETs never request RSS themselves.
        const checked = await Promise.all(categories.map(category => ensureFreshNews(category)));
        const results = new Map(checked.filter((item): item is NonNullable<typeof item> => item !== null).map(item => [item.category, item]));
        await queryClient.cancelQueries({ predicate: query => selected(query) && query.queryKey[0] !== 'dashboard' });
        queryClient.setQueriesData<InfiniteData<NewsResponse>>({ predicate: query =>
          selected(query) && query.queryKey[0] === 'news-infinite',
        }, data => data && Array.isArray(data.pages) && data.pages.length > 1
          ? { ...data, pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }
          : data);
        await queryClient.invalidateQueries({ predicate: selected, refetchType: 'active' }, { throwOnError: true });
        const appliedAt = Date.now();
        for (const [resultCategory, result] of results) {
          queryClient.setQueriesData<NewsResponse | InfiniteData<NewsResponse>>({ predicate: query =>
            selected(query) && ['news', 'news-infinite'].includes(String(query.queryKey[0])) && query.queryKey[1] === resultCategory,
          }, data => {
            if (!data || typeof data !== 'object') return data;
            if ('pages' in data) return { ...data, pages: data.pages.map((page, index) => index === 0
              ? { ...page, freshness: result, freshnessAppliedAt: appliedAt } : page) };
            return { ...data, freshness: result, freshnessAppliedAt: appliedAt };
          });
        }
        if (checked.some(result => result && ['unavailable', 'disabled'].includes(result.status))) {
          throw new Error('No se pudieron comprobar los RSS; se muestran las noticias guardadas.');
        }
      } finally { setRefreshing(false); }
    },
    isRefreshing: refreshing || fetching > 0,
  };
}

/** Full-catalog administrative synchronization remains separate from reader freshness checks. */
export function useGlobalRefresh() {
  const queryClient = useQueryClient();
  const { getToken, user, loading } = useAuth();

  return useCallback(async () => {
    const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

    try {
      if (loading || !user) throw new Error('Authentication is required');
      const token = await getToken();
      if (!token) throw new Error('Authentication token is unavailable');
      // This operation requires the administrator ID token; the server verifies the role.
      const response = await fetch(`${API_BASE_URL}/api/ingest/trigger`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}), // Sprint 35: Acepta categories[] opcional
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();

      // Invalidar TODAS las queries de news para forzar refetch
      await queryClient.invalidateQueries({
        predicate: (query) => {
          const [base] = query.queryKey;
          return base === 'news' || base === 'news-infinite';
        },
        refetchType: 'active',
      });

      return {
        success: true,
        data: result.data,
      };
    } catch (error) {
      console.error('❌ [GlobalRefresh] Error:', error);
      throw error;
    }
  }, [queryClient, getToken, user, loading]);
}
