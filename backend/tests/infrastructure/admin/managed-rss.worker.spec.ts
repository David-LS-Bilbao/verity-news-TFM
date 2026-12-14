import { describe, it, expect, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { effectiveFeeds, FeedStore } from '../../../src/infrastructure/admin/feeds.store';
import { ManagedRssWorker } from '../../../src/infrastructure/admin/managed-rss.worker';
import { DirectSpanishRssClient } from '../../../src/infrastructure/external/direct-spanish-rss.client';

const input = { title: 'Noticia', url: 'https://news.example.org/noticia', urlToImage: null, author: null,
  source: { id: null, name: 'Agencia' }, publishedAt: '2026-10-12T00:00:00Z', content: 'no guardar', description: 'no guardar' };

async function fixture() {
  const feeds = await effectiveFeeds({ $queryRaw: vi.fn(async () => []) } as never);
  const local = feeds.filter(feed => feed.category === 'general')
    .map((feed, index) => ({ ...feed, url: 'https://news.example.org/' + index, name: 'Prueba', active: index === 0, version: '1' }));
  const db = {
    $queryRaw: vi.fn(async (sql: TemplateStringsArray) => sql.join('').includes('rss_feed_overrides') ? local : []),
    $executeRaw: vi.fn(async () => 1),
    $transaction: vi.fn((work: (tx: unknown) => Promise<unknown>) => work(db)),
    article: { upsert: vi.fn(async ({ create }) => ({ id: create.id, urlToImage: null })) },
    topic: { findUnique: vi.fn(async () => null) },
    articleCategory: { createMany: vi.fn() },
    ingestMetadata: { create: vi.fn(async () => ({})) },
  };
  const guard = vi.fn(async () => {});
  const download = vi.fn(async () => [input, input]);
  const images = { enrich: vi.fn(async rows => rows) };
  const worker = new ManagedRssWorker(db as unknown as PrismaClient, guard, { fetchSingleFeed: download }, images);
  return { worker, db, local, download, guard };
}

describe('D effective catalogue and reader worker', () => {
  it('uses the edited URL, skips paused feeds, preserves metadata and counts duplicate links only once', async () => {
    const { worker, db, local, download } = await fixture();
    expect(await worker.category('general')).toMatchObject({ success: true, newArticles: 1, totalFetched: 2, duplicates: 1 });
    expect(download).toHaveBeenCalledOnce();
    expect(download).toHaveBeenCalledWith(local[0].url, 'Prueba', local[0].id, expect.anything());
    expect(db.article.upsert).toHaveBeenCalledOnce();
    expect(db.ingestMetadata.create).toHaveBeenCalledWith({ data: expect.objectContaining({ source: 'rss', articlesCount: 1, status: 'success' }) });
    const update = db.article.upsert.mock.calls[0][0];
    expect(update.update).toEqual({ title: input.title, source: 'Prueba', author: null });
    expect(update.create).not.toHaveProperty('content');
    expect(update.create).not.toHaveProperty('description');
    expect(db.articleCategory.createMany).toHaveBeenCalledWith({ data: [{ articleId: update.create.id, category: 'general' }], skipDuplicates: true });
  });

  it('preserves pre-selection validity and rejects future dates before the page limit', async () => {
    const { worker, db, download } = await fixture();
    download.mockResolvedValueOnce([
      { ...input, title: 'Future', publishedAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString() },
      input, { ...input, title: 'Older', publishedAt: '2020-04-04T05:10:30Z' },
    ]);
    expect(await worker.category('general', 1)).toMatchObject({ success: true, newArticles: 1, totalFetched: 1 });
    expect(db.article.upsert.mock.calls[0][0].create.title).toBe(input.title);
    expect(db.$executeRaw.mock.calls.at(-1)?.slice(1, 7)).toEqual(['PARTIAL', 'ENTRIES_REJECTED', 2, 1, 0, 1]);
  });

  it('does not perform network work without a committed reservation or current storage permission', async () => {
    const { db, worker, download, guard } = await fixture();
    guard.mockRejectedValueOnce(Error('storage'));
    await expect(worker.category('general')).rejects.toThrow('storage');
    db.$executeRaw.mockRejectedValueOnce(Error('audit'));
    await expect(worker.category('general')).rejects.toThrow('audit');
    db.$executeRaw.mockResolvedValueOnce(0);
    await expect(worker.category('general')).rejects.toThrow();
    await expect(worker.sync('unknown')).rejects.toThrow();
    await expect(worker.category('other')).rejects.toThrow();
    expect(download).not.toHaveBeenCalled();
    expect(db.article.upsert).not.toHaveBeenCalled();
  });

  it('denies persistence if capacity changes after the download', async () => {
    const { db, worker, download, guard } = await fixture();
    guard.mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('storage'));
    expect(await worker.category('general')).toMatchObject({ success: false, newArticles: 0 });
    expect(download).toHaveBeenCalledOnce();
    expect(db.article.upsert).not.toHaveBeenCalled();
  });

  it('does not book a sync without a trusted dispatch adapter', async () => {
    const { db, local } = await fixture();
    const store = new FeedStore(db as unknown as PrismaClient);
    await expect(store.write('owner', 'key', { action: 'sync', id: local[0].id, expectedVersion: '1',
      reason: 'Comprobar el catálogo' })).rejects.toThrow('COORDINATION_UNAVAILABLE');
    expect(db.$executeRaw).not.toHaveBeenCalled();
  });

  it('measures invalid items and ignores nonpublic article links even in valid XML', async () => {
    const rss = new DirectSpanishRssClient(async () => `<rss version="2.0"><channel>
      <title>RSS</title><link>https://news.example.org</link><description>Descripción</description>
      <item><title>Interna</title><link>http://127.0.0.1/</link><pubDate>Wed, 09 Dec 2026 12:00:00 GMT</pubDate></item>
      <item><title>Válida</title><link>https://news.example.org/n</link><pubDate>Wed, 09 Dec 2026 12:00:00 GMT</pubDate></item>
      <item><title>Sin fecha</title><link>https://news.example.org/d</link></item>
    </channel></rss>`);
    const metrics = { rejected: 0 };
    const accepted = await rss.fetchSingleFeed('https://news.example.org/rss', 'News', 'news', metrics);
    expect(accepted.map(a => a.title)).toEqual(['Válida']);
    expect(metrics.rejected).toBe(2);
  });
});
