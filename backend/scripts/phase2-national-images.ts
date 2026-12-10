/** Explicit, bounded repair of the owned UAT sample; no new articles or AI calls. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { DirectSpanishRssClient } from '../src/infrastructure/external/direct-spanish-rss.client';
import { identifyPublisher } from '../src/domain/services/publisher-identity';
import { isAllowedFeedCategory } from '../src/domain/services/feed-category-policy';
import { ArticleImageEnricher } from '../src/infrastructure/external/article-image-enricher';
import { PublicHtmlReader } from '../src/infrastructure/external/public-html-reader';
import type { NewsAPIArticle } from '../src/domain/services/news-api-client.interface';

const ROOT = path.resolve(__dirname, '../..');
async function main() {
  if (process.argv[2] !== 'run') {
    console.log(JSON.stringify({ operation: 'national-and-images-uat', defaultConnects: false, writes: 'owned UAT metadata only; no new articles', network: 'one pass of 8 national RSS feeds, at most 4 public HTML heads', paidAiCalls: 0 }));
    return;
  }
  const session = JSON.parse(fs.readFileSync(path.join(ROOT, 'tmp/uat/status.json'), 'utf8'));
  assert.equal(session.project, 'verity-v2-uat'); assert.equal(session.ready, true);
  assert.equal(fs.readFileSync(path.join(ROOT, 'tmp/uat/owned'), 'utf8'), session.session);
  assert.equal(process.env.VERITY_AI_ENABLED, 'false'); assert.equal(process.env.VERITY_BACKGROUND_JOBS_ENABLED, 'false');
  const db = require(path.join(ROOT, 'tests/harness/database-guard.cjs')).requireIntegrationDatabase({ module: 'verity', env: process.env });
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: db }) });
  try {
    const identity = await prisma.$queryRaw<Array<{ database: string; owner: string }>>`select current_database() as database, current_user as owner`;
    assert.equal(identity[0].database, 'verity_news_integration_test'); assert.equal(identity[0].owner, 'verity_integration');
    const rows = await prisma.article.findMany({
      select: { id: true, title: true, url: true, source: true, publishedAt: true, category: true, urlToImage: true, categoryMemberships: true },
      where: { NOT: { url: { startsWith: 'https://fixture.example.invalid/' } } },
    });
    assert.ok(rows.length > 0 && rows.length <= 1000);
    const national = await new DirectSpanishRssClient().fetchTopHeadlines({ category: 'espana', pageSize: 100 });
    assert.ok(national.articles.length > 0 && national.articles.every(article => isAllowedFeedCategory('espana', article.url)));
    const rssImages = new Map(national.articles.filter(article => article.urlToImage).map(article => [article.url, article.urlToImage!]));
    const missing: NewsAPIArticle[] = rows.filter(row => !row.urlToImage && !rssImages.has(row.url)).map(row => ({
      title: row.title, url: row.url, source: { id: null, name: row.source }, publishedAt: row.publishedAt.toISOString(),
      urlToImage: null, description: null, content: null, author: null,
    }));
    let htmlReads = 0;
    const reader = new PublicHtmlReader();
    const enriched = await new ArticleImageEnricher({ readHead: url => { htmlReads++; return reader.readHead(url); } }).enrich(missing);
    for (const article of enriched) if (article.urlToImage) rssImages.set(article.url, article.urlToImage);
    assert.ok(htmlReads <= 4);
    let recategorized = 0, publisherNames = 0, images = 0;
    await prisma.$transaction(async tx => {
      for (const row of rows) {
        const data: { source?: string; urlToImage?: string; category?: string } = {};
        const publisher = identifyPublisher(row.url);
        if (publisher && publisher.name !== row.source) { data.source = publisher.name; publisherNames++; }
        if (!row.urlToImage && rssImages.has(row.url)) { data.urlToImage = rssImages.get(row.url)!; images++; }
        const nationalMembership = row.categoryMemberships.some(item => item.category === 'espana') || row.category === 'espana';
        if (nationalMembership && !isAllowedFeedCategory('espana', row.url)) {
          await tx.articleCategory.deleteMany({ where: { articleId: row.id, category: 'espana' } });
          await tx.articleCategory.createMany({ data: [{ articleId: row.id, category: 'internacional' }], skipDuplicates: true });
          if (row.category === 'espana') data.category = 'internacional';
          recategorized++;
        }
        if (Object.keys(data).length) await tx.article.update({ where: { id: row.id }, data });
      }
    }, { timeout: 30000 });
    assert.equal(await prisma.article.count({ where: { id: { in: rows.map(row => row.id) } } }), rows.length);
    const nationalRows = await prisma.article.findMany({ where: { OR: [{ categoryMemberships: { some: { category: 'espana' } } }, { category: 'espana' }] }, select: { url: true } });
    assert.ok(nationalRows.every(row => isAllowedFeedCategory('espana', row.url)));
    const result = { status: 'passed', rssArticlesConsidered: national.articles.length, nationalFeedAttempts: 8, htmlReads, recategorized, publisherNames, recoveredImages: images, originalArticleIdsPreserved: true, totalArticles: await prisma.article.count(), nationalArticles: nationalRows.length, paidAiCalls: 0, articleBodiesSaved: false };
    fs.writeFileSync(path.join(ROOT, 'tmp/real-sources/national-image-repair.json'), JSON.stringify(result, null, 2));
    console.log('NATIONAL_IMAGE_REPAIR ' + JSON.stringify(result));
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error('Owned national/image repair failed: ' + String(error?.message || error).replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '<db-url>').slice(0, 180)); process.exitCode = 1; });
