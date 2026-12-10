import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import guard from '../../../tests/harness/database-guard.cjs';
import { PrismaNewsArticleRepository } from '../../src/infrastructure/persistence/prisma-news-article.repository';
import { NewsArticle } from '../../src/domain/entities/news-article.entity';
const url = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
afterAll(async () => { await prisma.$disconnect(); });

describe('RSS metadata preserves independent article state on disposable PostgreSQL', () => {
  it('keeps extracted content, paywall, analysis, ID and favorite while adding feed membership', async () => {
    const id = randomUUID(), userId = 'rss-state-' + randomUUID(), articleUrl = 'https://example.invalid/' + id;
    try {
      await prisma.user.create({ data: { id: userId, email: userId + '@example.invalid' } });
      await prisma.article.create({ data: { id, title: 'Initial title', url: articleUrl, source: 'Initial source',
        publishedAt: new Date(), content: 'Extracted body', description: 'Existing extract', category: 'ciencia',
        accessStatus: 'PAYWALLED', accessReason: 'Publisher paywall', analysisBlocked: true,
        analysis: '{"summary":"Previous analysis"}', summary: 'Previous summary' } });
      await prisma.favorite.create({ data: { userId, articleId: id, unlockedAnalysis: true } });
      const repository = new PrismaNewsArticleRepository(prisma);
      const original = (await prisma.article.findUniqueOrThrow({ where: { id } }));
      const incoming = NewsArticle.reconstitute({ ...original, id: randomUUID(), url: articleUrl,
        title: 'Fresh feed title', source: 'Fresh source', category: 'tecnologia', content: null,
        description: null, accessStatus: 'UNKNOWN', accessReason: null, analysisBlocked: false,
        analysis: null, summary: null, biasScore: null, internalReasoning: null, analyzedAt: null,
        embedding: null, isFavorite: false });
      await repository.saveMany([incoming]);
      const saved = await prisma.article.findUniqueOrThrow({ where: { url: articleUrl } });
      expect(saved).toMatchObject({ id, title: 'Fresh feed title', source: 'Fresh source',
        content: 'Extracted body', description: 'Existing extract', accessStatus: 'PAYWALLED',
        accessReason: 'Publisher paywall', analysisBlocked: true,
        analysis: '{"summary":"Previous analysis"}', summary: 'Previous summary' });
      expect(await prisma.favorite.findUnique({ where: { userId_articleId: { userId, articleId: id } } }))
        .toMatchObject({ unlockedAnalysis: true });
      expect(await prisma.articleCategory.findUnique({ where: { articleId_category: { articleId: id, category: 'tecnologia' } } })).not.toBeNull();
      const confirmed = NewsArticle.reconstitute({ ...incoming.toJSON(), id, content: 'Explicitly confirmed content',
        accessStatus: 'PUBLIC', accessReason: null, analysisBlocked: false, internalReasoning: null, embedding: null });
      await repository.save(confirmed);
      expect(await prisma.article.findUniqueOrThrow({ where: { id } })).toMatchObject({ content: 'Explicitly confirmed content', accessStatus: 'PUBLIC', analysisBlocked: false });
    } finally {
      await prisma.favorite.deleteMany({ where: { userId } });
      await prisma.article.deleteMany({ where: { id } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });
});
