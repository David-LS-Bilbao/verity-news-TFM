import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
const session = vi.hoisted(() => ({ user: null as { uid: string } | null, loading: false, getToken: vi.fn() }));
const api = vi.hoisted(() => ({ fetchNews: vi.fn(), fetchNewsByCategory: vi.fn(), fetchFavorites: vi.fn() }));
const freshness = vi.hoisted(() => ({ ensureFreshNews: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => session }));
vi.mock('@/hooks/useBackendStatus', () => ({ useBackendStatus: () => ({ isReady: true }) }));
vi.mock('@/lib/api', () => api);
vi.mock('@/lib/news-freshness', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/news-freshness')>(), ...freshness }));
import { useNewsInfinite } from '@/hooks/useNewsInfinite';
import { useNews, useNewsRefresh } from '@/hooks/useNews';
const page = (offset = 0, title = 'Saved news') => ({ success: true, data: [{ id: String(offset), title }], pagination: { offset, limit: 20, total: 60, hasMore: offset < 40 } });
const clients: QueryClient[] = [];
function setup() {const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });clients.push(client);return { client, wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> };}
afterEach(() => {clients.splice(0).forEach(client => client.clear());});
beforeEach(() => {
 vi.clearAllMocks();session.user = null;session.loading = false;session.getToken.mockImplementation(async () => session.user ? 'token-' + session.user.uid : null);
 freshness.ensureFreshNews.mockImplementation(async category => ({ category, status: 'cached', newArticles: 0, checkedAt: '2026-12-10T09:30:00Z', retryAfterSeconds: 300 }));
 api.fetchNews.mockImplementation(async (_limit, offset) => page(offset));api.fetchNewsByCategory.mockImplementation(async (category, _limit, offset) => page(offset, category));api.fetchFavorites.mockResolvedValue(page());
});
const check = (category = 'general', status: 'updated' | 'cached' | 'disabled' | 'unavailable' = 'cached', newArticles = 0) => ({ category, status, newArticles, checkedAt: '2026-12-10T09:30:00Z', retryAfterSeconds: 300 });
function deferred<T>() {let resolve!: (value: T) => void;const promise = new Promise<T>(done => resolve = done);return { promise, resolve };}
const emptyPage = () => ({ ...page(), data: [], pagination: { offset: 0, limit: 20, total: 0, hasMore: false } });
describe('immediate reading with background RSS checks', () => {
 it('renders saved GET results before a pending RSS response and does not reorder them afterwards', async () => {
  const pending = deferred<ReturnType<typeof check>>(), order: string[] = [];
  api.fetchNews.mockImplementation(async () => {order.push('GET');return page();});
  freshness.ensureFreshNews.mockImplementation(() => {order.push('RSS');return pending.promise;});
  const { wrapper } = setup();const { result } = renderHook(() => useNewsInfinite(), { wrapper });
  await waitFor(() => expect(result.current.data?.pages[0].data[0].title).toBe('Saved news'));
  expect(order).toEqual(['GET', 'RSS']);expect(result.current.isCheckingFreshness).toBe(true);expect(result.current.hasFreshNews).toBe(false);
  await act(async () => {pending.resolve(check('general', 'updated', 3));});
  await waitFor(() => expect(result.current.hasFreshNews).toBe(true));expect(result.current.isCheckingFreshness).toBe(false);
  expect(result.current.data?.pages[0].data[0].title).toBe('Saved news');expect(api.fetchNews).toHaveBeenCalledOnce();expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
  await act(async () => {await result.current.refetch();});expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
 });
 it('checks on opening and changing category, including returning to a cached category', async () => {
  const { wrapper } = setup();const { result, rerender } = renderHook(({ category }) => useNewsInfinite({ category }), { initialProps: { category: 'general' }, wrapper });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));await waitFor(() => expect(freshness.ensureFreshNews).toHaveBeenCalledWith('general'));
  rerender({ category: 'espana' });await waitFor(() => expect(result.current.data?.pages[0].data[0].title).toBe('espana'));expect(freshness.ensureFreshNews).toHaveBeenCalledWith('espana');
  rerender({ category: 'general' });await waitFor(() => expect(freshness.ensureFreshNews.mock.calls.filter(([category]) => category === 'general')).toHaveLength(2));
 });
 it('checks on a browser-style remount even when saved data is cached', async () => {
  const { wrapper } = setup();const first = renderHook(() => useNewsInfinite(), { wrapper });await waitFor(() => expect(first.result.current.isSuccess).toBe(true));first.unmount();
  const second = renderHook(() => useNewsInfinite(), { wrapper });await waitFor(() => expect(second.result.current.isSuccess).toBe(true));await waitFor(() => expect(freshness.ensureFreshNews).toHaveBeenCalledTimes(2));
 });
 it('does not request RSS for subsequent pages or a plain GET refetch', async () => {
  const { wrapper } = setup();const { result } = renderHook(() => useNewsInfinite(), { wrapper });await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(result.current.data?.pages).toHaveLength(1);await act(async () => {await result.current.fetchNextPage();});await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
  expect(api.fetchNews).toHaveBeenLastCalledWith(20, 20, undefined);expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
  await act(async () => {await result.current.refetch();});expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
 });
 it('starts the normal query check after its GET and skips offset pages', async () => {
  const pending = deferred<ReturnType<typeof check>>();freshness.ensureFreshNews.mockReturnValue(pending.promise);
  const { wrapper } = setup();const { result, rerender } = renderHook(({ offset }) => useNews({ category: 'salud', offset }), { initialProps: { offset: 0 }, wrapper });
  await waitFor(() => expect(result.current.data?.data[0].title).toBe('salud'));expect(freshness.ensureFreshNews).toHaveBeenCalledWith('salud');expect(result.current.isCheckingFreshness).toBe(true);
  rerender({ offset: 20 });await waitFor(() => expect(api.fetchNewsByCategory).toHaveBeenLastCalledWith('salud', 50, 20, undefined));
  await act(async () => {pending.resolve(check('salud', 'updated', 2));});expect(result.current.hasFreshNews).toBe(false);expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
 });
 it('waits for the real category response rather than checking with a previous-category placeholder', async () => {
  const next = deferred<ReturnType<typeof page>>();api.fetchNewsByCategory.mockImplementation(async category => category === 'espana' ? next.promise : page(0, category));
  const { wrapper } = setup();const { result, rerender } = renderHook(({ category }) => useNews({ category }), { initialProps: { category: 'salud' }, wrapper });
  await waitFor(() => expect(result.current.data?.data[0].title).toBe('salud'));expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
  rerender({ category: 'espana' });expect(result.current.isPlaceholderData).toBe(true);expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
  await act(async () => {next.resolve(page(0, 'espana'));});await waitFor(() => expect(freshness.ensureFreshNews).toHaveBeenCalledWith('espana'));
 });
 it('fills an empty initial list exactly once after RSS completes', async () => {
  const pending = deferred<ReturnType<typeof check>>();freshness.ensureFreshNews.mockReturnValue(pending.promise);
  api.fetchNews.mockResolvedValueOnce(emptyPage()).mockResolvedValue(page(0, 'First current article'));
  const { wrapper } = setup();const { result } = renderHook(() => useNewsInfinite(), { wrapper });await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(result.current.data?.pages[0].data).toHaveLength(0);expect(result.current.isCheckingFreshness).toBe(true);
  await act(async () => {pending.resolve(check('general', 'updated', 1));});await waitFor(() => expect(result.current.data?.pages[0].data[0].title).toBe('First current article'));
  await waitFor(() => expect(result.current.isCheckingFreshness).toBe(false));expect(result.current.hasFreshNews).toBe(false);expect(api.fetchNews).toHaveBeenCalledTimes(2);expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
 });
 it('keeps saved headlines and exposes a warning if background RSS is unavailable', async () => {
  freshness.ensureFreshNews.mockResolvedValue(check('general', 'unavailable'));
  const { wrapper } = setup();const { result } = renderHook(() => useNewsInfinite(), { wrapper });await waitFor(() => expect(result.current.freshnessUnavailable).toBe(true));
  expect(result.current.data?.pages[0].data[0].title).toBe('Saved news');expect(result.current.isCheckingFreshness).toBe(false);expect(api.fetchNews).toHaveBeenCalledOnce();
 });
 it('does not auto-refetch an empty list after an unsuccessful RSS check', async () => {
  freshness.ensureFreshNews.mockResolvedValue(check('general', 'unavailable'));api.fetchNews.mockResolvedValue(emptyPage());
  const { wrapper } = setup();const { result } = renderHook(() => useNewsInfinite(), { wrapper });await waitFor(() => expect(result.current.freshnessUnavailable).toBe(true));
  expect(result.current.data?.pages[0].data).toHaveLength(0);expect(api.fetchNews).toHaveBeenCalledOnce();
 });
 it('applies manual updates once, resets offsets, clears the new-news notice and protects another identity', async () => {
  session.user = { uid: 'A' };freshness.ensureFreshNews.mockResolvedValue(check('general', 'updated', 3));
  const { client, wrapper } = setup();const privateKey = ['news-infinite', 'favorites', 20, 'B'];client.setQueryData(privateKey, { pages: [page(0, 'Private B'), page(20, 'Private B')], pageParams: [0, 20] });
  const { result } = renderHook(() => ({ news: useNewsInfinite(), refresh: useNewsRefresh() }), { wrapper });await waitFor(() => expect(result.current.news.hasFreshNews).toBe(true));
  await act(async () => {await result.current.news.fetchNextPage();});await waitFor(() => expect(result.current.news.data?.pages).toHaveLength(2));
  freshness.ensureFreshNews.mockResolvedValue(check('general'));api.fetchNews.mockResolvedValue(page(0, 'Applied current article'));
  await act(async () => {await result.current.refresh.refresh('general');});await waitFor(() => expect(result.current.news.hasFreshNews).toBe(false));
  expect(result.current.news.data?.pages).toHaveLength(1);expect(result.current.news.data?.pages[0].data[0].title).toBe('Applied current article');expect(result.current.news.data?.pages[0].freshnessAppliedAt).toBeGreaterThan(0);
  expect(freshness.ensureFreshNews).toHaveBeenCalledTimes(2);expect(api.fetchNews).toHaveBeenLastCalledWith(20, 0, 'token-A');expect(client.getQueryData(privateKey)).toMatchObject({ pageParams: [0, 20] });
  await act(async () => {await result.current.news.refetch();});expect(result.current.news.hasFreshNews).toBe(false);expect(freshness.ensureFreshNews).toHaveBeenCalledTimes(2);
 });
 it.each(['unavailable', 'disabled'] as const)('refetches saved data on a failed manual RSS check (%s) and reports the failure', async status => {
  const { wrapper } = setup();const { result } = renderHook(() => ({ news: useNewsInfinite(), refresh: useNewsRefresh() }), { wrapper });await waitFor(() => expect(result.current.news.isCheckingFreshness).toBe(false));
  freshness.ensureFreshNews.mockResolvedValue(check('general', status));api.fetchNews.mockResolvedValue(page(0, 'Latest saved article'));
  await act(async () => {await expect(result.current.refresh.refresh('general')).rejects.toThrow('RSS');});
  expect(result.current.news.data?.pages[0].data[0].title).toBe('Latest saved article');expect(result.current.news.freshnessUnavailable).toBe(true);expect(freshness.ensureFreshNews).toHaveBeenCalledTimes(2);
 });
 it('waits for one manual check from a screen without an active news list', async () => {
  const pending = deferred<ReturnType<typeof check>>();freshness.ensureFreshNews.mockReturnValue(pending.promise);
  const { wrapper } = setup();const { result } = renderHook(() => useNewsRefresh(), { wrapper });let work!: Promise<void>;
  act(() => {work = result.current.refresh('politica');});expect(result.current.isRefreshing).toBe(true);expect(freshness.ensureFreshNews).toHaveBeenCalledOnce();
  await act(async () => {pending.resolve(check('politica'));await work;});expect(result.current.isRefreshing).toBe(false);
 });
 it('ignores a previous scope finishing after account and category navigation', async () => {
  const old = deferred<ReturnType<typeof check>>(), current = deferred<ReturnType<typeof check>>();
  freshness.ensureFreshNews.mockImplementation(category => category === 'general' ? old.promise : current.promise);
  api.fetchNews.mockResolvedValue(emptyPage());api.fetchNewsByCategory.mockImplementation(async (_category, _limit, _offset, token) => page(0, token));
  session.user = { uid: 'A' };const { wrapper } = setup();const { result, rerender } = renderHook(({ category }) => useNewsInfinite({ category }), { initialProps: { category: 'general' }, wrapper });
  await waitFor(() => expect(result.current.isCheckingFreshness).toBe(true));session.user = { uid: 'B' };rerender({ category: 'espana' });await waitFor(() => expect(result.current.data?.pages[0].data[0].title).toBe('token-B'));
  await act(async () => {old.resolve(check('general', 'updated', 4));});expect(result.current.hasFreshNews).toBe(false);expect(result.current.isCheckingFreshness).toBe(true);expect(api.fetchNews).toHaveBeenCalledOnce();expect(api.fetchNewsByCategory).toHaveBeenCalledOnce();
  await act(async () => {current.resolve(check('espana'));});await waitFor(() => expect(result.current.isCheckingFreshness).toBe(false));expect(result.current.hasFreshNews).toBe(false);
 });
 it('skips RSS and preserves required authentication for local and favorites', async () => {
  const { wrapper } = setup();const { result, rerender } = renderHook(({ category }) => useNewsInfinite({ category }), { initialProps: { category: 'local' }, wrapper });expect(api.fetchNewsByCategory).not.toHaveBeenCalled();expect(freshness.ensureFreshNews).not.toHaveBeenCalled();
  session.user = { uid: 'A' };rerender({ category: 'favorites' });await waitFor(() => expect(result.current.isSuccess).toBe(true));expect(api.fetchFavorites).toHaveBeenCalledWith(20, 0, 'token-A');expect(freshness.ensureFreshNews).not.toHaveBeenCalled();expect(result.current.isCheckingFreshness).toBe(false);
 });
});
