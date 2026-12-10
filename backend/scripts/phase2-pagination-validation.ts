/** Provider-free PostgreSQL/HTTP regression; all fixture writes roll back. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaNewsArticleRepository } from '../src/infrastructure/persistence/prisma-news-article.repository';
import { articleCategoryWhere } from '../src/infrastructure/persistence/article-category-filter';
import { NewsController } from '../src/infrastructure/http/controllers/news.controller';
import type {} from '../src/infrastructure/http/middleware/auth.middleware';
import { ToggleFavoriteUseCase } from '../src/application/use-cases/toggle-favorite.usecase';

const ROOT = path.resolve(__dirname, '../..');
async function main() {
  if (process.argv[2] !== 'run') {
    console.log(JSON.stringify({ operation: 'pagination-validation', defaultConnects: false, writes: 'owned UAT database, all fixtures rolled back', providers: false }));
    return;
  }
  const session = JSON.parse(fs.readFileSync(path.join(ROOT, 'tmp/uat/status.json'), 'utf8'));
  assert.equal(session.project, 'verity-v2-uat'); assert.equal(session.ready, true);
  assert.equal(fs.readFileSync(path.join(ROOT, 'tmp/uat/owned'), 'utf8'), session.session);
  assert.equal(process.env.VERITY_AI_ENABLED, 'false'); assert.equal(process.env.VERITY_BACKGROUND_JOBS_ENABLED, 'false');
  const db = require(path.join(ROOT, 'tests/harness/database-guard.cjs')).requireIntegrationDatabase({ module: 'verity', env: process.env });
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: db }) });
  const rollback = new Error('expected-pagination-rollback');
  let evidence: Record<string, unknown> = {};
  try {
    const identity = await prisma.$queryRaw<Array<{ database: string; owner: string }>>`select current_database() as database, current_user as owner`;
    assert.equal(identity[0].database, 'verity_news_integration_test'); assert.equal(identity[0].owner, 'verity_integration');
    const snapshot = async () => createHash('sha256').update(JSON.stringify(await prisma.article.findMany({ orderBy: { id: 'asc' } }))).digest('hex');
    const before = await snapshot();
    try {
      await prisma.$transaction(async tx => {
        const run = randomUUID(), category = 'pagination-' + run, city = 'Ciudad-' + run, province = 'Provincia-' + run;
        const users: string[] = [randomUUID(), randomUUID()];
        const rows = Array.from({ length: 146 }, (_, index) => ({
          id: randomUUID(), title: `Prueba temporal ${city} ${index < 30 ? province : ''} ${index}`,
          url: `https://pagination.example.invalid/${run}/${index}`,
          source: index < 95 ? 'Pagination A' : index < 125 ? 'Pagination B' : index < 145 ? 'Pagination C' : 'Pagination D',
          publishedAt: new Date(index < 95 ? '2026-12-09T10:00:00Z' : index < 125 ? '2026-12-08T10:00:00Z' : '2026-11-01T10:00:00Z'),
          category: index === 0 ? null : index === 1 ? category.toUpperCase() : category,
        }));
        await tx.article.createMany({ data: rows });
        await tx.articleCategory.createMany({ data: rows.flatMap((row, index) => [
          { articleId: row.id, category: 'local' },
          ...(index === 1 ? [] : [{ articleId: row.id, category }]),
        ]) });
        await tx.user.createMany({ data: users.map(id => ({ id, email: `${id}@example.invalid`, name: 'Pagination fixture' })) });
        await tx.favorite.createMany({ data: [
          ...rows.slice(0, 31).map(row => ({ userId: users[0], articleId: row.id, createdAt: new Date('2026-12-09T12:00:00Z') })),
          ...rows.slice(-2).map(row => ({ userId: users[1], articleId: row.id, createdAt: new Date('2026-12-09T12:00:00Z') })),
        ] });
        const repository = new PrismaNewsArticleRepository(tx as unknown as PrismaClient);
        const app = express();
        // Test-only identity stub; Firebase authorization is not evaluated here.
        app.use((req, _res, next) => { if (users.includes(req.get('x-fixture-user') || '')) Object.assign(req, { user: { uid: req.get('x-fixture-user') } }); next(); });
        const controller = new NewsController(repository, new ToggleFavoriteUseCase(repository));
        app.get('/api/news', controller.getNews.bind(controller));
        async function readPages(query: Record<string, string>, size: number, user?: string) {
          const ids: string[] = []; let total = 1;
          for (let offset = 0; offset < total; offset += size) {
            let call = request(app).get('/api/news').query({ ...query, limit: size, offset });
            if (user) call = call.set('x-fixture-user', user);
            const response = await call.expect(200);
            total = response.body.pagination.total;
            assert.equal(response.body.data.length, Math.min(size, total - offset));
            assert.equal(response.body.pagination.hasMore, offset + response.body.data.length < total);
            ids.push(...response.body.data.map((item: { id: string }) => item.id));
          }
          assert.equal(ids.length, total); assert.equal(new Set(ids).size, total);
          return ids;
        }
        const sorted = rows.slice().sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime() || (a.id < b.id ? -1 : 1));
        const groups = new Map<string, typeof rows>();
        for (const row of sorted) groups.set(row.source, [...(groups.get(row.source) || []), row]);
        const expected: string[] = [];
        for (let round = 0; round < 95; round++) for (const group of groups.values()) if (group[round]) expected.push(group[round].id);
        for (const size of [7, 20, 37, 100]) assert.deepEqual(await readPages({ category }, size), expected);
        const firstSources = expected.slice(0, 4).map(id => rows.find(row => row.id === id)!.source);
        assert.equal(new Set(firstSources).size, 4);
        const middle = await request(app).get('/api/news').query({ category, limit: 17, offset: 13 }).expect(200);
        assert.deepEqual(middle.body.data.map((row: { id: string }) => row.id), expected.slice(13, 30));
        const end = await request(app).get('/api/news').query({ category, limit: 20, offset: 200 }).expect(200);
        assert.equal(end.body.data.length, 0); assert.equal(end.body.pagination.total, 146); assert.equal(end.body.pagination.hasMore, false);
        const predicates = [category, category.toUpperCase(), 'ciencia-tecnologia', 'not-found-' + run, "x%' OR TRUE --", '%', '_', '\\%', undefined];
        for (const filter of predicates) {
          const matching = await tx.article.findMany({ where: articleCategoryWhere(filter), select: { id: true } });
          const count = await repository.countFiltered({ category: filter });
          const found: string[] = [];
          for (let offset = 0; offset < count; offset += 100) found.push(...(await repository.findAll({ category: filter, limit: 100, offset })).map(article => article.id));
          assert.equal(count, matching.length); assert.equal(found.length, count);
          assert.deepEqual(found.slice().sort(), matching.map(row => row.id).sort());
        }
        assert.deepEqual(await readPages({ category: 'local', location: city }, 20, users[0]), expected);
        const provinceIds = await readPages({ category: 'local', location: `No-city-${run},${province}` }, 20, users[0]);
        assert.equal(provinceIds.length, 30); assert.equal(new Set(provinceIds).size, 30);
        const fallback = await readPages({ category: 'local', location: 'No-city-' + run }, 20, users[0]);
        assert.ok(fallback.length >= 146);
        const favoritesA = await readPages({ favorite: 'true' }, 7, users[0]);
        assert.deepEqual(favoritesA, rows.slice(0, 31).map(row => row.id).sort());
        const favoritesB = await readPages({ favorite: 'true' }, 7, users[1]);
        assert.deepEqual(favoritesB, rows.slice(-2).map(row => row.id).sort());
        assert.ok(favoritesB.every(id => !favoritesA.includes(id)));
        evidence = { fixtureArticles: 146, sourceSizes: [95, 30, 20, 1], pageSizes: [7, 20, 37, 100], sameSequence: true, distinctPages: true, completeCoverage: true, fourSourcesInitially: true, categoryPredicateCases: predicates.length, localCityTotal: 146, localProvinceTotal: 30, localFallbackTotal: fallback.length, favoriteCounts: [31, 2], favoriteIdentityIsolation: true };
        throw rollback;
      }, { timeout: 120000 });
    } catch (error) { if (error !== rollback) throw error; }
    assert.equal(await snapshot(), before);
    const result = { status: 'passed', ...evidence, originalArticlesUnchanged: true, rollback: 'completed', paidAiCalls: 0, externalRssCalls: 0, limitation: 'fixed corpus; concurrent inserts/deletes between offset requests require a separate snapshot/cursor design' };
    fs.writeFileSync(path.join(ROOT, 'tmp/real-sources/phase2-pagination-validation.json'), JSON.stringify(result, null, 2));
    console.log('PAGINATION_VALIDATION ' + JSON.stringify(result));
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error('Pagination validation failed: ' + String(error?.message || error).replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '<db-url>').slice(0, 250)); process.exitCode = 1; });
