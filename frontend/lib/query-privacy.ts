import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';

export const PUBLIC_QUERY_STORAGE_KEY = 'verity-news-public-query-cache-v2';
export const PUBLIC_QUERY_CACHE_BUSTER = 'public-only-v2';
const LEGACY_QUERY_STORAGE_KEY = 'verity-news-query-cache';

/** Only anonymous public lists have a stable, non-personal representation. Unknown keys fail closed. */
export function isPublicQueryKey(key: QueryKey): boolean {
  const [family, category] = key;
  if (category === 'favorites' || category === 'local') return false;
  return typeof category === 'string' && (
    (family === 'news' && key.length === 5 && key[4] === 'anon') ||
    (family === 'news-infinite' && key.length === 4 && key[3] === 'anon')
  );
}

export function shouldPersistQuery(query: Query): boolean {
  return query.state.status === 'success' && isPublicQueryKey(query.queryKey);
}

export function removeLegacyQueryStorage(): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(LEGACY_QUERY_STORAGE_KEY); } catch { /* Storage may be disabled. */ }
}

/** Cancel before removal so an old request cannot refill a private cache after a session transition. */
export function clearPrivateQueries(client: QueryClient): void {
  const predicate = (query: Query) => !isPublicQueryKey(query.queryKey);
  void client.cancelQueries({ predicate });
  client.removeQueries({ predicate });
  client.getMutationCache().clear();
  removeLegacyQueryStorage();
}
