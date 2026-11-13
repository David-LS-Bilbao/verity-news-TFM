/**
 * useNews - Custom Hook con React Query
 *
 * PRIVACY FIX: Ahora pasa token de autenticacion para:
 * - Favoritos: Filtrado per-user (junction table)
 * - Noticias: Enriquecimiento con estado de favorito per-user
 *
 * SPRINT 22: Actualizado para aceptar cualquier topic (string) en lugar de string
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  fetchNews,
  fetchNewsByCategory,
  fetchFavorites,
  type NewsResponse,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBackendStatus } from '@/hooks/useBackendStatus';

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

  const staleTime = (category as string) === 'favorites' ? 2 * 60 * 1000 : undefined;

  return useQuery<NewsResponse>({
    queryKey: ['news', category, limit, offset, user?.uid ?? 'anon'],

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

      return result;
    },

    placeholderData: (previous, previousQuery) => previousQuery?.queryKey.at(-1) === (user?.uid ?? 'anon') ? previous : undefined,
    enabled: backendReady && !authLoading && !!category && (!requiresAuth || !!user),
    staleTime,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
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

  return {
    refresh: async (category?: string) => {
      if (category) {
        await queryClient.refetchQueries({
          queryKey: ['news', category],
          type: 'active',
        });
      } else {
        await queryClient.refetchQueries({
          queryKey: ['news'],
          type: 'active',
        });
      }
    },

    isRefreshing: queryClient.isFetching({ queryKey: ['news'] }) > 0,
  };
}

/** Explicit administrator operation; ordinary navigation never initiates ingestion. */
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
