import { describe, expect, it, vi } from 'vitest';
import { EnsureNewsFreshnessUseCase, FreshNewsUnavailableError, READABLE_NEWS_CATEGORIES } from './ensure-news-freshness.usecase';

const ok = (newArticles = 1) => ({ success: true, newArticles, errors: 0, totalFetched: 4 });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

describe('EnsureNewsFreshnessUseCase', () => {
  it('accepts only fixed reader categories, never local, favorites, URLs or overrides', async () => {
    const updater = vi.fn(async () => ok()), service = new EnsureNewsFreshnessUseCase(updater);
    for (const invalid of ['', 'favorites', 'local', 'https://example.invalid/rss', 'espana ', ' general', '__proto__', 'GENERAL', 'general?force=true']) {
      await expect(service.execute(invalid)).rejects.toThrow('Unsupported');
    }
    expect(updater).not.toHaveBeenCalled();
    expect(READABLE_NEWS_CATEGORIES).toHaveLength(12);
  });

  it('reports disabled for valid reader actions without scheduling any source work', async () => {
    const service = new EnsureNewsFreshnessUseCase(null);
    for (const category of READABLE_NEWS_CATEGORIES) {
      expect(await service.execute(category)).toEqual({ category, status: 'disabled', newArticles: 0, checkedAt: null, retryAfterSeconds: 0 });
    }
  });

  it('shares simultaneous readers and reuses the successful result for five minutes', async () => {
    let now = 0;
    const feed = deferred<ReturnType<typeof ok>>(), updater = vi.fn(() => feed.promise);
    const service = new EnsureNewsFreshnessUseCase(updater, { now: () => now });
    const first = service.execute('espana'), second = service.execute('espana');
    expect(first).toBe(second);
    await settle();expect(updater).toHaveBeenCalledTimes(1);
    feed.resolve(ok(3));
    expect(await first).toMatchObject({ status: 'updated', newArticles: 3, retryAfterSeconds: 300 });
    expect(await second).toEqual(await first);
    now = 299_999;
    expect(await service.execute('espana')).toMatchObject({ status: 'cached', newArticles: 0, retryAfterSeconds: 1 });
    expect(updater).toHaveBeenCalledTimes(1);
    now = 300_000;
    expect(await service.execute('espana')).toMatchObject({ status: 'updated', newArticles: 3 });
    expect(updater).toHaveBeenCalledTimes(2);
  });

  it('timestamps completion and starts freshness after the download finishes', async () => {
    let now = 10_000;
    const feed = deferred<ReturnType<typeof ok>>();
    const service = new EnsureNewsFreshnessUseCase(() => feed.promise, { now: () => now });
    const job = service.execute('general');await settle();now = 40_000;feed.resolve(ok());
    expect((await job).checkedAt).toBe(new Date(40_000).toISOString());
    now = 339_999;
    expect(await service.execute('general')).toMatchObject({ status: 'cached', retryAfterSeconds: 1 });
  });

  it.each([{ success: false, newArticles: 0, errors: 0 }, { success: true, newArticles: 1, errors: 1 }, { success: true, newArticles: -1, errors: 0 }])('backs off a failed or partial round without claiming freshness: %j', async outcome => {
    let now = 0;
    const updater = vi.fn().mockResolvedValueOnce(outcome).mockResolvedValue(ok(2));
    const service = new EnsureNewsFreshnessUseCase(updater, { now: () => now });
    await expect(service.execute('salud')).rejects.toBeInstanceOf(FreshNewsUnavailableError);
    now = 29_001;
    await expect(service.execute('salud')).rejects.toMatchObject({ code: 'NEWS_FRESHNESS_UNAVAILABLE', retryAfterSeconds: 1 });
    expect(updater).toHaveBeenCalledTimes(1);
    now = 30_000;
    expect(await service.execute('salud')).toMatchObject({ status: 'updated', newArticles: 2 });
    expect(updater).toHaveBeenCalledTimes(2);
  });

  it('sanitizes source exceptions and retries after backoff instead of retaining a rejected job', async () => {
    let now = 0;
    const updater = vi.fn().mockRejectedValueOnce(Error('private provider detail')).mockResolvedValue(ok());
    const service = new EnsureNewsFreshnessUseCase(updater, { now: () => now });
    await expect(service.execute('politica')).rejects.toThrow('News sources are temporarily unavailable');
    now = 30_001;
    expect((await service.execute('politica')).status).toBe('updated');
  });

  it('limits concurrent source work to two while deduplicating queued categories', async () => {
    let active = 0, maximum = 0;
    const releases: Array<() => void> = [];
    const updater = vi.fn(async () => {
      active++;maximum = Math.max(maximum, active);
      await new Promise<void>(resolve => { releases.push(resolve); });
      active--;return ok();
    });
    const service = new EnsureNewsFreshnessUseCase(updater);
    const categories = READABLE_NEWS_CATEGORIES.filter(category => category !== 'ciencia-tecnologia');
    const jobs = categories.map(category => service.execute(category));
    const sameQueued = service.execute('entretenimiento');
    await settle();expect(updater).toHaveBeenCalledTimes(2);
    for (let round = 0; round < categories.length; round++) { const next = releases.shift();if (next) next();await settle(); }
    await Promise.all([...jobs, sameQueued]);
    expect(maximum).toBe(2);expect(updater).toHaveBeenCalledTimes(11);
  });

  it('combines science and technology by sharing each source job with its individual category', async () => {
    const feeds = new Map<string, ReturnType<typeof deferred<ReturnType<typeof ok>>>>();
    const updater = vi.fn((category: string) => { const feed = deferred<ReturnType<typeof ok>>();feeds.set(category, feed);return feed.promise; });
    const service = new EnsureNewsFreshnessUseCase(updater);
    const science = service.execute('ciencia'), combined = service.execute('ciencia-tecnologia');
    await settle();expect(updater.mock.calls.map(args => args[0]).sort()).toEqual(['ciencia', 'tecnologia']);
    feeds.get('ciencia')!.resolve(ok(2));feeds.get('tecnologia')!.resolve(ok(3));
    expect((await science).newArticles).toBe(2);
    expect(await combined).toMatchObject({ category: 'ciencia-tecnologia', status: 'updated', newArticles: 5 });
    expect(await service.execute('ciencia-tecnologia')).toMatchObject({ status: 'cached', newArticles: 0 });
  });

  it('refreshes only the expired component of a combined category', async () => {
    let now = 0;
    const updater = vi.fn(async () => ok(2)), service = new EnsureNewsFreshnessUseCase(updater, { now: () => now });
    await service.execute('ciencia');now = 1000;await service.execute('tecnologia');now = 2000;
    expect(await service.execute('ciencia-tecnologia')).toMatchObject({ status: 'cached', checkedAt: new Date(0).toISOString(), retryAfterSeconds: 298 });
    now = 300_000;
    expect(await service.execute('ciencia-tecnologia')).toMatchObject({ status: 'updated', newArticles: 2, retryAfterSeconds: 1 });
    expect(updater.mock.calls.map(args => args[0])).toEqual(['ciencia', 'tecnologia', 'ciencia']);
  });

  it('general refresh only invokes the front-page source', async () => {
    const updater = vi.fn(async () => ok()), service = new EnsureNewsFreshnessUseCase(updater);
    await service.execute('general');expect(updater).toHaveBeenCalledExactlyOnceWith('general');
  });
});
