import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensureFreshNews } from '@/lib/news-freshness';
const result = (category = 'espana') => ({ success: true, data: { category, status: 'updated', newArticles: 2, checkedAt: '2026-12-10T09:30:00Z', retryAfterSeconds: 300 } });
afterEach(() => vi.unstubAllGlobals());
describe('public reader freshness checks', () => {
 it('sends only a predefined category without account or administrator credentials', async () => {
  const request = vi.fn().mockResolvedValue({ ok: true, json: async () => result() });vi.stubGlobal('fetch', request);
  expect(await ensureFreshNews('espana')).toMatchObject({ status: 'updated', newArticles: 2 });
  expect(request).toHaveBeenCalledOnce();const [url, options] = request.mock.calls[0];
  expect(url).toContain('/api/news/refresh');expect(options.method).toBe('POST');expect(JSON.parse(options.body)).toEqual({ category: 'espana' });
  expect(options.headers).toEqual({ 'Content-Type': 'application/json' });expect(options.credentials).toBe('omit');
 });
 it('shares an in-flight check but checks again after it completes', async () => {
  let release!: () => void;const request = vi.fn(async () => {await new Promise<void>(resolve => release = resolve);return { ok: true, json: async () => result('economia') };});
  vi.stubGlobal('fetch', request);const first = ensureFreshNews('economia'), second = ensureFreshNews('economia');expect(first).toBe(second);expect(request).toHaveBeenCalledOnce();release();await first;
  const third = ensureFreshNews('economia');expect(request).toHaveBeenCalledTimes(2);release();await third;
 });
 it.each([429, 503])('retains the saved-news fallback when refresh returns HTTP %s', async status => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status }));expect(await ensureFreshNews('salud')).toMatchObject({ status: 'unavailable', newArticles: 0 });
 });
 it('does not present malformed responses or network errors as an update', async () => {
  const request = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => result('other-category') }).mockRejectedValueOnce(new Error('offline'));vi.stubGlobal('fetch', request);
  expect(await ensureFreshNews('general')).toMatchObject({ status: 'unavailable', newArticles: 0 });expect(await ensureFreshNews('general')).toMatchObject({ status: 'unavailable', newArticles: 0 });
 });
 it('does not trigger RSS for local, favorites, arbitrary queries or URLs', async () => {
  const request = vi.fn();vi.stubGlobal('fetch', request);for (const category of ['local', 'favorites', 'https://example.invalid/rss', 'custom query']) expect(await ensureFreshNews(category)).toBeNull();expect(request).not.toHaveBeenCalled();
 });
});
