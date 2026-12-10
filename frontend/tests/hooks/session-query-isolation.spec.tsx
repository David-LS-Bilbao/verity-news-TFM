import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
const session = vi.hoisted(() => ({ user: { uid: 'A' } as { uid: string } | null, loading: false, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => session }));
vi.mock('@/hooks/useBackendStatus', () => ({ useBackendStatus: () => ({ isReady: true }) }));
vi.mock('@/hooks/useDebounce', () => ({ useDebounce: (value: string) => value }));
const articleApi = vi.hoisted(() => ({ fetchNewsById: vi.fn() }));
vi.mock('@/lib/api', () => ({ ...articleApi, fetchNews: vi.fn(), fetchNewsByCategory: vi.fn(), fetchFavorites: vi.fn() }));
vi.mock('@/lib/news-freshness', () => ({ canRefreshNews: () => true, ensureFreshNews: vi.fn(async (category: string) => ({ category, status: 'cached', newArticles: 0, checkedAt: '2026-12-10T09:30:00Z', retryAfterSeconds: 300 })) }));
import { useArticle } from '@/hooks/useArticle';
import { useNewsSearch } from '@/hooks/useNewsSearch';
import { useGlobalRefresh, useNewsRefresh } from '@/hooks/useNews';
function setup() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
 return { client, wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> }; }
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach(c => c.clear()); vi.unstubAllGlobals(); });
beforeEach(() => { vi.clearAllMocks(); session.user = { uid: 'A' }; session.loading = false; session.getToken.mockImplementation(async () => session.user ? 'token-' + session.user.uid : null); });
describe('identity-scoped requests', () => {
 it('reloads active news and counters while invalidating only the current reader lists', async () => {
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  const { client, wrapper } = setup(); clients.push(client);
  const listKey = ['news-infinite', 'general', 20, 'A'];
  const otherKey = ['news-infinite', 'favorites', 20, 'B'];
  const inactiveKey = ['news', 'tecnologia', 50, 0, 'A'];
  client.setQueryData(listKey, 'old news'); client.setQueryData(otherKey, 'private B');
  client.setQueryData(inactiveKey, 'old technology'); client.setQueryData(['dashboard', 'stats'], 1);
  const list = vi.fn().mockResolvedValue('latest news');
  const counters = vi.fn().mockResolvedValue(2);
  const { result } = renderHook(() => ({
   refresh: useNewsRefresh(),
   list: useQuery({ queryKey: listKey, queryFn: list, staleTime: Infinity }),
   counters: useQuery({ queryKey: ['dashboard', 'stats'], queryFn: counters, staleTime: Infinity }),
  }), { wrapper });
  await act(async () => { await result.current.refresh.refresh(); });
  await waitFor(() => expect(result.current.list.data).toBe('latest news'));
  expect(result.current.counters.data).toBe(2);
  expect(client.getQueryState(inactiveKey)?.isInvalidated).toBe(true);
  expect(client.getQueryState(otherKey)?.isInvalidated).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
 });
 it('propagates a failed news reload rather than showing success', async () => {
  const { client, wrapper } = setup(); clients.push(client);
  const key = ['news-infinite', 'general', 20, 'A']; client.setQueryData(key, 'old news');
  const { result } = renderHook(() => ({ refresh: useNewsRefresh(), list: useQuery({
   queryKey: key, queryFn: async () => { throw new Error('offline'); }, staleTime: Infinity,
  }) }), { wrapper });
  await act(async () => { await expect(result.current.refresh.refresh()).rejects.toThrow('offline'); });
  expect(result.current.list.data).toBe('old news');
 });
 it('does not reuse the previous account article within staleTime', async () => {
  articleApi.fetchNewsById.mockImplementation(async (_id, token) => ({ data: { id: 'article-1', title: 'News', summary: token } }));
  const { client, wrapper } = setup(); clients.push(client); const { result, rerender } = renderHook(() => useArticle({ id: 'article-1' }), { wrapper });
  await waitFor(() => expect(result.current.data?.summary).toBe('token-A'));
  session.user = { uid: 'B' }; rerender();
  expect(result.current.data?.summary).not.toBe('token-A');
  await waitFor(() => expect(result.current.data?.summary).toBe('token-B'));
  session.user = null; rerender();
  expect(result.current.data?.summary).not.toBe('token-B');
  await waitFor(() => expect(articleApi.fetchNewsById).toHaveBeenCalledWith('article-1', undefined));
 });
 it('does not reuse personalized search results after account changes', async () => {
  vi.stubGlobal('fetch', vi.fn(async (_url, options) => ({ ok: true, json: async () => ({ success: true, data: [{ id: options.headers.Authorization || 'anonymous' }] }) })));
  const { client, wrapper } = setup(); clients.push(client); const { result, rerender } = renderHook(() => useNewsSearch('query', 0), { wrapper });
  await waitFor(() => expect(result.current.data?.data[0].id).toBe('Bearer token-A'));
  session.user = null; rerender(); expect(result.current.data?.data[0].id).not.toBe('Bearer token-A');
  await waitFor(() => expect(result.current.data?.data[0].id).toBe('anonymous'));
  session.user = { uid: 'B' }; rerender(); await waitFor(() => expect(result.current.data?.data[0].id).toBe('Bearer token-B'));
 });
 it('sends the current Bearer on an explicit administrative refresh', async () => {
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: {} }) }); vi.stubGlobal('fetch', fetcher);
  const { client, wrapper } = setup(); clients.push(client); const { result } = renderHook(() => useGlobalRefresh(), { wrapper });
  await act(async () => { await result.current(); });
  expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('/api/ingest/trigger'), expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token-A' }) }));
 });
 it('does not attempt administrative refresh without a session token', async () => {
  session.user = null; const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  const { client, wrapper } = setup(); clients.push(client); const { result } = renderHook(() => useGlobalRefresh(), { wrapper });
  await expect(result.current()).rejects.toThrow(); expect(fetcher).not.toHaveBeenCalled();
 });
});
