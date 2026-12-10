import * as cheerio from 'cheerio';
import type { IArticleImageEnricher } from '../../domain/services/article-image-enricher.interface';
import type { NewsAPIArticle } from '../../domain/services/news-api-client.interface';
import { normalizeArticleImageUrl } from './article-image-url';
import { PublicHtmlReader, resolvePublicUrl } from './public-html-reader';

/** Best-effort publisher metadata only; never extracts or persists the article body. */
export class ArticleImageEnricher implements IArticleImageEnricher {
  private readonly cache = new Map<string, { image: string | null; until: number }>();
  private readonly pending = new Map<string, Promise<string | null>>();
  private readonly waiters: Array<() => void> = [];
  private active = 0;

  constructor(
    private readonly reader: Pick<PublicHtmlReader, 'readHead'> = new PublicHtmlReader(),
    private readonly validateImage: (url: string) => Promise<unknown> = resolvePublicUrl,
  ) {}

  async enrich(articles: NewsAPIArticle[]): Promise<NewsAPIArticle[]> {
    const result = articles.map(article => ({ ...article }));
    const jobs = new Map<string, Promise<string | null>>();
    const updates: Array<Promise<void>> = [];
    for (const article of result) {
      const current = article.urlToImage && normalizeArticleImageUrl(article.urlToImage, article.url);
      article.urlToImage = current || null;
      if (current) continue;
      const cached = this.cache.get(article.url);
      if (cached && cached.until > Date.now()) { article.urlToImage = cached.image; continue; }
      if (!jobs.has(article.url)) {
        if (jobs.size >= 4) continue;
        jobs.set(article.url, this.lookup(article.url));
      }
      updates.push(jobs.get(article.url)!.then(image => { article.urlToImage = image; }));
    }
    await Promise.all(updates);
    return result;
  }

  private lookup(url: string): Promise<string | null> {
    const previous = this.pending.get(url);
    if (previous) return previous;
    const work = this.readImage(url).then(image => {
      this.cache.delete(url);
      this.cache.set(url, { image, until: Date.now() + (image ? 6 * 60 * 60_000 : 15 * 60_000) });
      if (this.cache.size > 256) this.cache.delete(this.cache.keys().next().value!);
      return image;
    }).finally(() => { this.pending.delete(url); });
    this.pending.set(url, work);
    return work;
  }

  private async readImage(url: string): Promise<string | null> {
    if (this.active >= 2) await new Promise<void>(resolve => { this.waiters.push(resolve); });
    else this.active++;
    try {
      const page = await this.reader.readHead(url);
      const $ = cheerio.load(page.html);
      for (const selector of ['meta[property="og:image:secure_url"]', 'meta[property="og:image"]', 'meta[name="twitter:image"]', 'link[rel="image_src"]']) {
        const value = $(selector).attr(selector.startsWith('link') ? 'href' : 'content');
        if (!value) continue;
        const image = normalizeArticleImageUrl(value, page.url);
        if (!image) continue;
        try { await this.validateImage(image); return image; } catch { /* Try the next public metadata candidate. */ }
      }
      return null;
    } catch { return null; }
    finally {
      const next = this.waiters.shift();
      if (next) next(); else this.active--;
    }
  }
}
