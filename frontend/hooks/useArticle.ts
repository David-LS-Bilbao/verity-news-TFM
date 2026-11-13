/**
 * useArticle - Hook de React Query para fetching de articulo por ID
 *
 * PRIVACY: Pasa token de autenticacion para enriquecer con estado de favorito per-user.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchNewsById, type NewsArticle } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBackendStatus } from '@/hooks/useBackendStatus';

export interface UseArticleParams {
  id: string | null | undefined;
}

export function useArticle({ id }: UseArticleParams) {
  const { getToken, user, loading: authLoading } = useAuth();
  const { isReady: backendReady } = useBackendStatus();

  return useQuery<NewsArticle>({
    queryKey: ['article', id, user?.uid ?? 'anon'],

    queryFn: async () => {
      console.log(`[useArticle] 🔵 Fetching article: ${id?.substring(0, 8)}...`);
      if (!id) {
        throw new Error('Article ID is required');
      }

      // Get auth token for per-user favorite enrichment
      const token = user ? await getToken() || undefined : undefined;
      if (user && !token) throw new Error('Authentication token is unavailable');
      const response = await fetchNewsById(id, token);

      return response.data;
    },

    enabled: backendReady && !authLoading && !!id,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

export function useInvalidateArticle() {
  const queryClient = useQueryClient();

  return (id: string) => {
    queryClient.invalidateQueries({ queryKey: ['article', id] });
  };
}
