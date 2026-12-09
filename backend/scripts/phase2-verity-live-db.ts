/** One bounded pass from Verity's production RSS adapter into a disposable local DB. */
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { IngestNewsUseCase } from '../src/application/use-cases/ingest-news.usecase';
import { PrismaNewsArticleRepository } from '../src/infrastructure/persistence/prisma-news-article.repository';
import { DirectSpanishRssClient } from '../src/infrastructure/external/direct-spanish-rss.client';

const ROOT = path.resolve(__dirname, '../..');
const guard = require(path.join(ROOT, 'tests/harness/database-guard.cjs'));
const db = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
if (process.env.VERITY_AI_ENABLED !== 'false' || process.env.VERITY_BACKGROUND_JOBS_ENABLED !== 'false') {
  throw new Error('AI and jobs must be explicitly disabled');
}
const categories = ['general','economia','deportes','tecnologia','ciencia','politica','internacional','cultura','salud','espana','entretenimiento'];

async function main() {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: db }) });
  try {
    const identity = await prisma.$queryRawUnsafe<Array<{ database: string; owner: string }>>('select current_database() as database, current_user as owner');
    if (identity[0]?.database !== 'verity_news_integration_test' || identity[0]?.owner !== 'verity_integration') throw new Error('Unexpected database identity');
    if (await prisma.article.count() !== 0) throw new Error('Database is not empty');
    const client = new DirectSpanishRssClient();
    const useCase = new IngestNewsUseCase(client, new PrismaNewsArticleRepository(prisma), prisma);
    const outcomes: Array<{ category: string; fetched: number; new: number; duplicates: number; errors: number }> = [];
    for (const category of categories) {
      const result = await useCase.execute({ category, pageSize: 100 });
      outcomes.push({ category, fetched: result.totalFetched, new: result.newArticles, duplicates: result.duplicates, errors: result.errors });
    }
    const stored = await prisma.article.findMany({ select: { url: true, source: true, publishedAt: true } });
    const invalidLinks = stored.filter(item => { try { return !['http:', 'https:'].includes(new URL(item.url).protocol); } catch { return true; } }).length;
    const invalidDates = stored.filter(item => !Number.isFinite(item.publishedAt.getTime())).length;
    const unknownSources = stored.filter(item => item.source === 'Unknown').length;
    if (outcomes.length !== 11 || outcomes.some(x => x.fetched < 1 || x.errors !== 0) || stored.length < 1 || invalidLinks || invalidDates || unknownSources) {
      throw new Error('Live Verity RSS ingestion failed validation');
    }
    console.log(JSON.stringify({ module: 'verity', status: 'passed', mode: 'live-adapter', categories: outcomes,
      feedsAttempted: 83, storedArticles: stored.length, invalidLinks, invalidDates, unknownSources,
      paidAiCalls: 0 }));
  } finally { await prisma.$disconnect(); }
}
main().then(() => process.exit(0)).catch(() => {
  console.error('Live Verity RSS DB validation failed; no private data logged.');process.exitCode = 1;
});
