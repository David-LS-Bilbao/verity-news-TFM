/** Bounded, provider-free category regression in the explicitly owned local UAT DB. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { IngestNewsUseCase } from '../src/application/use-cases/ingest-news.usecase';
import { isAllowedFeedCategory } from '../src/domain/services/feed-category-policy';
import { ToggleFavoriteUseCase } from '../src/application/use-cases/toggle-favorite.usecase';
import { PrismaNewsArticleRepository } from '../src/infrastructure/persistence/prisma-news-article.repository';
import { NewsArticle } from '../src/domain/entities/news-article.entity';
import { NewsController } from '../src/infrastructure/http/controllers/news.controller';
import { createNewsRoutes } from '../src/infrastructure/http/routes/news.routes';
import type { INewsAPIClient, NewsAPIArticle } from '../src/domain/services/news-api-client.interface';

const ROOT = path.resolve(__dirname, '../..');
const categories = ['general', 'economia', 'deportes', 'tecnologia', 'ciencia', 'politica', 'internacional', 'cultura', 'salud', 'espana', 'entretenimiento'];

async function main() {
  if (process.argv[2] !== 'run') {
    console.log(JSON.stringify({ operation: 'phase2-category-validation', defaultConnects: false, writes: 'owned UAT database only; catalog replay rolled back and concurrent fixture removed', providers: false }));
    return;
  }
  const session = JSON.parse(fs.readFileSync(path.join(ROOT, 'tmp/uat/status.json'), 'utf8'));
  assert.equal(session.project, 'verity-v2-uat'); assert.equal(session.ready, true);
  assert.equal(fs.readFileSync(path.join(ROOT, 'tmp/uat/owned'), 'utf8'), session.session);
  assert.equal(process.env.VERITY_AI_ENABLED, 'false'); assert.equal(process.env.VERITY_BACKGROUND_JOBS_ENABLED, 'false');
  const url = require(path.join(ROOT, 'tests/harness/database-guard.cjs')).requireIntegrationDatabase({ module: 'verity', env: process.env });
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const run = randomUUID();
  const raceUrl = `https://phase2-categories.example.invalid/${run}/race`;
  const rollback = new Error('expected-validation-rollback');
  let evidence: Record<string, unknown> = {};
  try {
    const identity = await prisma.$queryRaw<Array<{ database: string; owner: string }>>`select current_database() as database, current_user as owner`;
    assert.equal(identity[0].database, 'verity_news_integration_test'); assert.equal(identity[0].owner, 'verity_integration');
    const snapshot = async () => createHash('sha256').update(JSON.stringify(await prisma.article.findMany({ orderBy: { id: 'asc' } }))).digest('hex');
    const before = await snapshot();
    const report = JSON.parse(fs.readFileSync(path.join(ROOT, 'tmp/real-sources/catalog-phase2-2026-12-09T17-28-31-371Z.json'), 'utf8'));
    assert.equal(report.version, 'verity-v2-rss-catalog-probe/v1');
    const inputs = new Map<string, NewsAPIArticle[]>(categories.map(category => [category, []]));
    for (const row of report.results) {
      if (row.status !== 'parsed') continue;
      for (const reference of row.references) {
        if (reference.module !== 'verity') continue;
        const bucket = inputs.get(reference.category); assert.ok(bucket);
        for (const item of row.sample || []) {
          if (!isAllowedFeedCategory(reference.category, item.url)) continue;
          if (!Number.isFinite(Date.parse(item.publishedAt || ''))) continue;
          bucket.push({ title: item.title, url: item.url, publishedAt: item.publishedAt, source: { id: row.host, name: row.host }, description: null, content: null, urlToImage: null, author: null });
        }
      }
    }
    try {
      await prisma.$transaction(async tx => {
        const repository = new PrismaNewsArticleRepository(tx as unknown as PrismaClient);
        const source: INewsAPIClient = {
          async fetchTopHeadlines(params) { const articles = inputs.get(params.category || 'general') || []; return { status: 'ok', totalResults: articles.length, articles }; },
          async fetchEverything(params) { return this.fetchTopHeadlines(params); },
        };
        const ingest = new IngestNewsUseCase(source, repository, tx as unknown as PrismaClient);
        for (const category of categories) assert.equal((await ingest.execute({ category, pageSize: 100 })).errors, 0);
        const firstCount = await tx.article.count(); const firstMemberships = await tx.articleCategory.count();
        for (const category of categories) assert.equal((await ingest.execute({ category, pageSize: 100 })).newArticles, 0);
        assert.equal(await tx.article.count(), firstCount); assert.equal(await tx.articleCategory.count(), firstMemberships);
        for (const [category, samples] of inputs) for (const item of samples) {
          const article = await tx.article.findUniqueOrThrow({ where: { url: item.url } });
          assert.ok(await tx.articleCategory.findUnique({ where: { articleId_category: { articleId: article.id, category } } }));
        }
        const sharedUrl = `https://phase2-categories.example.invalid/${run}/shared`;
        const sample = (category: string) => NewsArticle.reconstitute({
          id: randomUUID(), title: 'Prueba técnica de categorías: Móstoles', description: null, content: null,
          url: sharedUrl, urlToImage: null, source: 'Category regression fixture', author: null,
          publishedAt: new Date('2026-12-09T23:59:00Z'), category, topicId: null, language: 'es', embedding: null,
          summary: null, biasScore: null, analysis: null, analyzedAt: null, internalReasoning: null,
          isFavorite: false, fetchedAt: new Date(), updatedAt: new Date(),
        });
        await repository.saveMany([sample('ciencia')]);
        const shared = await tx.article.findUniqueOrThrow({ where: { url: sharedUrl } });
        const archive = JSON.stringify({ summary: 'Stored fixture analysis' });
        await tx.article.update({ where: { id: shared.id }, data: { analysis: archive, analyzedAt: new Date(), urlToImage: 'https://images.example.invalid/original.jpg' } });
        await tx.user.create({ data: { id: run, email: `${run}@example.invalid`, name: 'Category fixture' } });
        await tx.favorite.create({ data: { userId: run, articleId: shared.id, unlockedAnalysis: true } });
        await repository.saveMany([sample('tecnologia'), sample('ciencia')]);
        const preserved = await tx.article.findUniqueOrThrow({ where: { url: sharedUrl } });
        assert.equal(preserved.id, shared.id); assert.equal(preserved.analysis, archive);
        assert.equal(preserved.urlToImage, 'https://images.example.invalid/original.jpg');
        assert.equal(await tx.articleCategory.count({ where: { articleId: shared.id } }), 2);
        assert.ok(await tx.favorite.findUnique({ where: { userId_articleId: { userId: run, articleId: shared.id } } }));
        for (const category of ['ciencia', 'tecnologia']) assert.ok((await repository.findAll({ category, limit: 100, offset: 0 })).some(item => item.id === shared.id));
        const app = express(); app.use('/api/news', createNewsRoutes(new NewsController(repository, new ToggleFavoriteUseCase(repository))));
        const p1 = await request(app).get('/api/news').query({ category: 'ciencia-tecnologia', limit: 5, offset: 0 }).expect(200);
        const p2 = await request(app).get('/api/news').query({ category: 'ciencia-tecnologia', limit: 5, offset: 5 }).expect(200);
        const ids = [...p1.body.data, ...p2.body.data].map((item: { id: string }) => item.id);
        assert.equal(new Set(ids).size, ids.length); assert.equal(ids.filter(id => id === shared.id).length, 1);
        const expected = await tx.article.findMany({ where: { OR: [
          { categoryMemberships: { some: { category: { in: ['ciencia', 'tecnologia', 'ciencia-tecnologia'] } } } },
          { category: { in: ['ciencia', 'tecnologia', 'ciencia-tecnologia'] } },
        ] }, select: { id: true } });
        assert.equal(p1.body.pagination.total, expected.length); assert.equal(p2.body.pagination.total, expected.length);
        await repository.saveMany([sample('local'), sample('politica')]);
        assert.ok((await repository.searchLocalArticles({ city: 'Móstoles' }, 100, 0)).articles.some(item => item.id === shared.id));
        assert.ok(await repository.countLocalArticles('Móstoles') > 0);
        evidence = { replayArticles: firstCount, replayMemberships: firstMemberships, categories: categories.length, idempotent: true, sharedIdAnalysisImageFavoritePreserved: true, unionApiTotal: expected.length, distinctPages: true, localMembershipPreserved: true };
        throw rollback;
      }, { timeout: 60000 });
    } catch (error) { if (error !== rollback) throw error; }
    const repository = new PrismaNewsArticleRepository(prisma);
    const entity = (category: string) => NewsArticle.reconstitute({
      id: randomUUID(), title: 'Prueba técnica temporal (no es noticia)', description: null, content: null, url: raceUrl,
      urlToImage: null, source: 'Category concurrency fixture', author: null, publishedAt: new Date(), category,
      topicId: null, language: 'es', embedding: null, summary: null, biasScore: null, analysis: null, analyzedAt: null,
      internalReasoning: null, isFavorite: false, fetchedAt: new Date(), updatedAt: new Date(),
    });
    try {
      await Promise.all(['ciencia', 'tecnologia'].map(category => repository.saveMany([entity(category)])));
      const article = await prisma.article.findUniqueOrThrow({ where: { url: raceUrl } });
      assert.equal(await prisma.article.count({ where: { url: raceUrl } }), 1);
      assert.equal(await prisma.articleCategory.count({ where: { articleId: article.id } }), 2);
    } finally { await prisma.article.deleteMany({ where: { url: raceUrl } }); }
    assert.equal(await snapshot(), before);
    const result = { status: 'passed', ...evidence, concurrentUrlInsert: true, originalArticlesUnchanged: true, rollback: 'completed', paidAiCalls: 0, externalRssCalls: 0 };
    fs.writeFileSync(path.join(ROOT, 'tmp/real-sources/phase2-category-validation.json'), JSON.stringify(result, null, 2));
    console.log('CATEGORY_VALIDATION ' + JSON.stringify(result));
  } finally { await prisma.$disconnect(); }
}
main().catch(() => { console.error('Category validation failed; private values omitted.'); process.exitCode = 1; });
