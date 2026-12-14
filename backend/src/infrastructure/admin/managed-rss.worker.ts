import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { Feed, Operation } from '../../application/admin/feed-management';
import type { IngestNewsResponse } from '../../application/use-cases/ingest-news.usecase';
import type { NewsAPIArticle } from '../../domain/services/news-api-client.interface';
import type { IArticleImageEnricher } from '../../domain/services/article-image-enricher.interface';
import { isAllowedFeedCategory } from '../../domain/services/feed-category-policy';
import { identifyPublisher } from '../../domain/services/publisher-identity';
import { DirectSpanishRssClient } from '../external/direct-spanish-rss.client';
import { ArticleImageEnricher } from '../external/article-image-enricher';
import { categories, effectiveFeeds, lockCatalog } from './feeds.store';

type Attempt = { id: string; feed: Feed; operationId: string | null };
type Outcome = { valid: number; created: number; repeated: number; failed: number };
type Download = { attempt: Attempt; articles: NewsAPIArticle[]; valid: number; rejected: number; error: string | null };

async function finish(tx: Prisma.TransactionClient, attempt: Attempt, counts: Outcome | null, error: string | null) {
  const status = !counts || (!counts.valid && counts.failed) ? 'FAILED' : counts.failed ? 'PARTIAL' : 'COMPLETED';
  const changed = await tx.$executeRaw`UPDATE rss_feed_attempts
    SET status=${status}, finished_at=clock_timestamp(), error=${error},
        valid=${counts?.valid ?? null}::integer, created=${counts?.created ?? null}::integer,
        repeated=${counts?.repeated ?? null}::integer, failed=${counts?.failed ?? null}::integer
    WHERE id=${attempt.id}::uuid AND status='PENDING'`;
  if (changed !== 1) throw Error('Attempt already completed');
  if (attempt.operationId) {
    const updated = await tx.$executeRaw`UPDATE rss_feed_operations
      SET status=${status}, finished_at=clock_timestamp(), after_json=${JSON.stringify({ counts, error })}::jsonb
      WHERE id=${attempt.operationId}::uuid AND status='PENDING'`;
    if (updated !== 1) throw Error('Operation already completed');
  }
}

/** Update only reader metadata. Existing bodies, images, analysis, paywall, topics, favourites
 * and historical memberships survive. Read back the candidate UUID to count genuine inserts.
 */
async function persist(tx: Prisma.TransactionClient, feed: Feed, articles: NewsAPIArticle[]) {
  if (!articles.length) return 0;
  let created = 0;
  const topic = await tx.topic.findUnique({ where: { slug: feed.category }, select: { id: true } });
  const memberships: Prisma.ArticleCategoryCreateManyInput[] = [];
  for (const article of articles) {
    const id = randomUUID();
    const metadata = { title: article.title, author: article.author, source: identifyPublisher(article.url)?.name ?? feed.name };
    const saved = await tx.article.upsert({
      where: { url: article.url },
      create: { ...metadata, id, url: article.url, urlToImage: article.urlToImage, publishedAt: new Date(article.publishedAt),
        category: feed.category, topicId: topic?.id ?? null, language: 'es' },
      update: metadata,
      select: { id: true, urlToImage: true },
    });
    if (saved.id === id) created++;
    else if (!saved.urlToImage && article.urlToImage) {
      await tx.article.updateMany({ where: { id: saved.id, OR: [{ urlToImage: null }, { urlToImage: '' }] },
        data: { urlToImage: article.urlToImage } });
    }
    memberships.push({ articleId: saved.id, category: feed.category });
  }
  await tx.articleCategory.createMany({ data: memberships, skipDuplicates: true });
  return created;
}

/** All three dispatch paths use the same catalogue, reservation and commit protocol. */
export class ManagedRssWorker {
  constructor(
    private readonly db: PrismaClient,
    private readonly guard: () => Promise<void>,
    private readonly rss: Pick<DirectSpanishRssClient, 'fetchSingleFeed'> = new DirectSpanishRssClient(),
    private readonly images: IArticleImageEnricher = new ArticleImageEnricher(),
  ) {}

  private reserve(runId: string, category?: string, operationId?: string) {
    return this.db.$transaction(async tx => {
      await lockCatalog(tx);
      const feeds = await effectiveFeeds(tx);
      let selection: Feed[];
      if (operationId) {
        const [intent] = await tx.$queryRaw<Array<{target: string; version: string}>>`
          SELECT target, before_json->>'version' AS version FROM rss_feed_operations
          WHERE id=${operationId}::uuid AND action='sync' AND status='PENDING' FOR UPDATE`;
        selection = feeds.filter(f => f.active && f.id === intent?.target && f.version === intent.version);
        if (selection.length !== 1) throw Error('Unverified feed operation');
      } else selection = feeds.filter(f => f.active && f.category === category);
      if (selection.length > 16) throw Error('RSS category limit');
      const attempts: Attempt[] = [];
      for (const feed of selection) {
        const id = randomUUID();
        const claimed = await tx.$executeRaw`INSERT INTO rss_feed_attempts
          (id, feed_id, version, run_id, operation_id, status)
          VALUES (${id}::uuid, ${feed.id}, ${Number(feed.version)}::int, ${runId}::uuid, ${operationId ?? null}::uuid, 'PENDING')
          ON CONFLICT DO NOTHING`;
        if (claimed === 1) attempts.push({ id, feed, operationId: operationId ?? null });
      }
      return attempts;
    });
  }

  private async download(attempt: Attempt, limit: number): Promise<Download> {
    const { feed } = attempt;
    const metrics = { rejected: 0 };
    try {
      const items = await this.rss.fetchSingleFeed(feed.url, feed.name, feed.id, metrics);
      const latest = Date.now() + 15 * 60_000;
      const articles = items.filter(item => Date.parse(item.publishedAt) <= latest && isAllowedFeedCategory(feed.category, item.url));
      const rejected = metrics.rejected + items.length - articles.length;
      return { attempt, articles: articles.slice(0, limit), valid: articles.length, rejected, error: null };
    } catch { return { attempt, articles: [], valid: 0, rejected: 0, error: 'RSS_UNAVAILABLE' }; }
  }

  private async execute(attempts: Attempt[], pageSize: number): Promise<IngestNewsResponse> {
    if (!attempts.length) throw Error('No available RSS feeds');
    const limit = Math.max(15, Math.ceil(pageSize / attempts.length));
    const downloads = await Promise.all(attempts.map(a => this.download(a, limit)));
    const candidates = downloads.flatMap(download => download.articles.map(article => ({ download, article })))
      .sort((a, b) => Date.parse(b.article.publishedAt) - Date.parse(a.article.publishedAt))
      .slice(0, pageSize);
    const selected = candidates.map(c => c.article);
    const enriched = await this.images.enrich(selected).catch(() => selected);
    const groups = new Map<Download, NewsAPIArticle[]>();
    candidates.forEach(({ download }, i) => {
      const group = groups.get(download) ?? [];
      group.push(enriched[i]);
      groups.set(download, group);
    });
    let totalFetched = 0, newArticles = 0;
    let blocked = false, partial = false;
    try { await this.guard(); } catch { blocked = true; }
    for (const download of downloads) {
      const { attempt, rejected } = download;
      const articles = groups.get(download) ?? [];
      if (download.error || rejected > 0) partial = true;
      try {
        const created = await this.db.$transaction(async tx => {
          if (blocked || download.error) {
            await finish(tx, attempt, null, blocked ? 'STORAGE_BLOCKED' : download.error);
            return null;
          }
          // Store each distinct URL once per feed. Repeated entries must never inflate new articles.
          const unique = [...new Map(articles.map(a => [a.url, a])).values()];
          const inserted = await persist(tx, attempt.feed, unique);
          await finish(tx, attempt, { valid: download.valid, created: inserted, repeated: articles.length - inserted,
            failed: rejected }, rejected ? 'ENTRIES_REJECTED' : null);
          return inserted;
        }, { timeout: 15_000 });
        if (created !== null) { totalFetched += articles.length; newArticles += created; }
      } catch {
        partial = true;
        // Article writes and attempt result share a transaction. Never overwrite a committed result.
        await this.db.$transaction(tx => finish(tx, attempt, null, 'PERSISTENCE_ERROR'));
      }
    }
    // Preserve the existing category-level last-check series for legacy readers.
    // Per-feed transactions above are authoritative even if this optional projection is unavailable.
    if (!blocked && attempts[0].operationId === null) {
      await this.db.ingestMetadata.create({ data: { source: 'rss', lastFetch: new Date(), articlesCount: newArticles,
        status: !totalFetched ? 'error' : partial ? 'partial_success' : 'success' } })
        .catch(() => console.warn('RSS aggregate unavailable. Individual feed results retained.'));
    }
    return { success: totalFetched > 0, totalFetched, newArticles, duplicates: totalFetched - newArticles,
      errors: totalFetched > 0 ? 0 : 1, source: 'rss', timestamp: new Date() };
  }

  async sync(operationId: string): Promise<Operation> {
    await this.guard();
    await this.execute(await this.reserve(operationId, undefined, operationId), 50);
    const [result] = await this.db.$queryRaw<Operation[]>`SELECT id, actor_uid AS "actorUid", status
      FROM rss_feed_operations WHERE id=${operationId}::uuid`;
    if (!result) throw Error('Missing audit');
    return result;
  }

  async category(category: string, pageSize = 50, runId: string = randomUUID()) {
    if (!categories.includes(category)) throw Error('Unknown RSS category');
    await this.guard();
    return this.execute(await this.reserve(runId, category), Math.min(100, pageSize));
  }

  async all() {
    const runId = randomUUID();
    const results: Record<string, IngestNewsResponse> = {};
    for (let i = 0; i < categories.length; i += 3) {
      const batch = categories.slice(i, i + 3);
      await Promise.all(batch.map(async category => {
        try { results[category] = await this.category(category, 50, runId); }
        catch { results[category] = { success: false, totalFetched: 0, newArticles: 0, duplicates: 0, errors: 1,
          source: 'rss', timestamp: new Date() }; }
      }));
    }
    const processed = Object.values(results).filter(r => r.success).length;
    return { processed, errors: categories.length - processed, results };
  }
}
