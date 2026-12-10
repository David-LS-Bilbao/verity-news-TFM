/** Replay metadata sampled from real RSS through the Verity ingestion use case into a disposable DB. */
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { IngestNewsUseCase } from '../src/application/use-cases/ingest-news.usecase';
import { PrismaNewsArticleRepository } from '../src/infrastructure/persistence/prisma-news-article.repository';
import { FetchNewsResult, INewsAPIClient, NewsAPIArticle } from '../src/domain/services/news-api-client.interface';

const ROOT = path.resolve(__dirname, '../..');
const guard = require(path.join(ROOT, 'tests/harness/database-guard.cjs'));
const db = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
if (process.env.VERITY_AI_ENABLED !== 'false' || process.env.VERITY_BACKGROUND_JOBS_ENABLED !== 'false') {
  throw new Error('AI and jobs must be explicitly disabled');
}
const file = path.resolve(process.argv[2] || '');
if (!file.startsWith(path.join(ROOT, 'tmp/real-sources') + path.sep) || fs.statSync(file).size > 2_000_000) {
  throw new Error('Only a bounded local RSS catalog report is accepted');
}
const report = JSON.parse(fs.readFileSync(file, 'utf8'));
if (report.version !== 'verity-v2-rss-catalog-probe/v1' || report.counts?.verityEntries !== 83 || ![153, 154].includes(report.counts?.uniqueUrls ?? 154) || report.results?.length !== (report.counts?.uniqueUrls ?? 154) || report.paidAiCalls !== 0) {
  throw new Error('RSS report does not match the reviewed catalog');
}

const categories = ['general','economia','deportes','tecnologia','ciencia','politica','internacional','cultura','salud','espana','entretenimiento'];
const articles = new Map<string, NewsAPIArticle[]>();
for (const category of categories) articles.set(category, []);
for (const row of report.results) {
  if (row.status !== 'parsed') continue;
  for (const reference of row.references) {
    if (reference.module !== 'verity') continue;
    const bucket = articles.get(reference.category);
    if (!bucket) throw new Error('Unexpected category');
    for (const sample of row.sample || []) {
      const date = Date.parse(sample.publishedAt || '');
      if (!Number.isFinite(date) || !sample.title?.trim()) continue;
      let articleUrl: URL;
      try { articleUrl = new URL(sample.url); } catch { continue; }
      if (!['http:', 'https:'].includes(articleUrl.protocol)) continue;
      bucket.push({
        title: sample.title, description: null, content: null, url: articleUrl.href,
        urlToImage: null, source: { id: row.host, name: row.host }, author: null,
        publishedAt: new Date(date).toISOString(),
      });
    }
  }
}
const source: INewsAPIClient = {
  async fetchTopHeadlines(params): Promise<FetchNewsResult> {
    const selected = articles.get(params.category || 'general');
    if (!selected) throw new Error('Unknown category');
    return { status: 'ok', totalResults: selected.length, articles: selected };
  },
  async fetchEverything(params): Promise<FetchNewsResult> { return this.fetchTopHeadlines(params); },
};

async function main() {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: db }) });
  try {
    const identity = await prisma.$queryRawUnsafe<Array<{ database: string; owner: string }>>('select current_database() as database, current_user as owner');
    if (identity[0]?.database !== 'verity_news_integration_test' || identity[0]?.owner !== 'verity_integration') throw new Error('Unexpected database identity');
    if (await prisma.article.count() !== 0) throw new Error('Database is not empty');
    const useCase = new IngestNewsUseCase(source, new PrismaNewsArticleRepository(prisma), prisma);
    const first = [];
    const second = [];
    for (const category of categories) first.push({ category, available: articles.get(category)!.length, result: await useCase.execute({ category, pageSize: 100 }) });
    const afterFirst = await prisma.article.count();
    for (const category of categories) second.push({ category, result: await useCase.execute({ category, pageSize: 100 }) });
    const afterSecond = await prisma.article.count();
    if (afterFirst < 1 || afterSecond !== afterFirst || second.some(x => x.result.newArticles !== 0)) throw new Error('Idempotence or persistence failed');
    // Simulate a later RSS correction to a real sampled item, in the disposable DB only.
    const refreshed = articles.get('general')![0];
    const originalTitle = refreshed.title;
    refreshed.title = `${originalTitle} [phase2 refresh]`;
    const refresh = await useCase.execute({ category: 'general', pageSize: 100 });
    const refreshedRow = await prisma.article.findUnique({ where: { url: refreshed.url } });
    const afterRefresh = await prisma.article.count();
    if (refresh.newArticles !== 0 || afterRefresh !== afterSecond || refreshedRow?.title !== refreshed.title) {
      throw new Error('Existing RSS item was not updated in place');
    }
    const result = {
      module: 'verity', status: 'passed', categories: categories.length,
      sampledItems: [...articles.values()].reduce((sum, items) => sum + items.length, 0),
      databaseArticlesAfterFirst: afterFirst, databaseArticlesAfterSecond: afterSecond,
      databaseArticlesAfterRefresh: afterRefresh, existingItemRefreshPassed: true,
      first: first.map(x => ({ category: x.category, available: x.available, fetched: x.result.totalFetched, new: x.result.newArticles, duplicates: x.result.duplicates, errors: x.result.errors })),
      second: second.map(x => ({ category: x.category, new: x.result.newArticles, duplicates: x.result.duplicates, errors: x.result.errors })),
      paidAiCalls: 0,
    };
    console.log(JSON.stringify(result));
  } finally { await prisma.$disconnect(); }
}
main().catch((error: unknown) => {
  const value = error instanceof Error ? error : new Error('unknown');
  const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : null;
  const message = value.message.replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '<db-url>').replace(/https?:\/\/[^\s"']+/g, '<url>').slice(0, 240);
  const file = path.join(ROOT, 'tmp/real-sources/phase2-verity-diagnostic.json');
  fs.writeFileSync(file, JSON.stringify({ name: value.name, code, message }) + '\n');
  console.error('Verity RSS DB replay failed; diagnostic saved without private data.');
  process.exitCode = 1;
});
