import { describe, expect, it, vi } from 'vitest';
import { ArticleImageEnricher } from '../../../src/infrastructure/external/article-image-enricher';
import type { NewsAPIArticle } from '../../../src/domain/services/news-api-client.interface';
const article = (key: string, image: string | null = null): NewsAPIArticle => ({ title: key, url: 'https://news.example/' + key, urlToImage: image, description: null, content: null, source: { id: 'news', name: 'News' }, author: null, publishedAt: '2026-12-09T12:00:00Z' });
const page = { html: '<head><meta property="og:image" content="/photo.jpg"></head>', url: 'https://news.example/canonical' };
describe('Bounded image enrichment', () => {
  it('retains RSS photographs without fetching HTML', async () => {
    const reader = { readHead: vi.fn() };
    const result = await new ArticleImageEnricher(reader, vi.fn()).enrich([article('one', 'https://images.example/rss.jpg')]);
    expect(result[0].urlToImage).toBe('https://images.example/rss.jpg'); expect(reader.readHead).not.toHaveBeenCalled();
  });
  it('resolves metadata against the canonical URL without changing the article body', async () => {
    const reader = { readHead: vi.fn().mockResolvedValue(page) }, validate = vi.fn().mockResolvedValue({});
    const input = article('one');
    const result = await new ArticleImageEnricher(reader, validate).enrich([input]);
    expect(result[0].urlToImage).toBe('https://news.example/photo.jpg');
    expect(result[0].content).toBeNull(); expect(input.urlToImage).toBeNull();
    expect(validate).toHaveBeenCalledWith('https://news.example/photo.jpg');
  });
  it('limits each batch and uses cache to let later missing photographs advance', async () => {
    const reader = { readHead: vi.fn().mockResolvedValue(page) };
    const service = new ArticleImageEnricher(reader, vi.fn().mockResolvedValue({}));
    const inputs = Array.from({ length: 6 }, (_, index) => article(String(index)));
    expect((await service.enrich(inputs)).filter(row => row.urlToImage)).toHaveLength(4);
    expect((await service.enrich(inputs)).filter(row => row.urlToImage)).toHaveLength(6);
    expect(reader.readHead).toHaveBeenCalledTimes(6);
  });
  it('keeps failed metadata optional and caches a refusal without retrying', async () => {
    const reader = { readHead: vi.fn().mockRejectedValue(new Error('HTTP refused')) };
    const service = new ArticleImageEnricher(reader, vi.fn());
    expect((await service.enrich([article('one')]))[0].urlToImage).toBeNull();
    await service.enrich([article('one')]); expect(reader.readHead).toHaveBeenCalledOnce();
  });
  it('rejects unsafe metadata URLs and validates the public Twitter fallback', async () => {
    const reader = { readHead: vi.fn().mockResolvedValue({ ...page, html: '<head><meta property="og:image" content="https://127.0.0.1/private"><meta name="twitter:image" content="https://images.example/photo.jpg"></head>' }) };
    const validate = vi.fn().mockResolvedValue({});
    const result = await new ArticleImageEnricher(reader, validate).enrich([article('one')]);
    expect(result[0].urlToImage).toBe('https://images.example/photo.jpg'); expect(validate).toHaveBeenCalledOnce();
  });
  it('limits concurrent reads across batches and deduplicates the same URL', async () => {
    let active = 0, peak = 0;
    const reader = { readHead: vi.fn(async () => { active++; peak = Math.max(peak, active); await new Promise(resolve => setTimeout(resolve, 5)); active--; return page; }) };
    const service = new ArticleImageEnricher(reader, vi.fn().mockResolvedValue({}));
    await Promise.all([service.enrich([article('a'), article('b'), article('c')]), service.enrich([article('a'), article('d'), article('e')])]);
    expect(peak).toBe(2); expect(reader.readHead).toHaveBeenCalledTimes(5);
  });
});
