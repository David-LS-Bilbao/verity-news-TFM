import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { NewsArticle } from '../../../../src/domain/entities/news-article.entity';
import { NewsController } from '../../../../src/infrastructure/http/controllers/news.controller';
import { createNewsRoutes } from '../../../../src/infrastructure/http/routes/news.routes';
import { createSourcesRoutes } from '../../../../src/infrastructure/http/routes/sources.routes';
import { createChatRoutes } from '../../../../src/infrastructure/http/routes/chat.routes';
import { createUserRoutes } from '../../../../src/infrastructure/http/routes/user.routes';
import { createAnalyzeRoutes } from '../../../../src/infrastructure/http/routes/analyze.routes';

const identity = vi.hoisted(() => ({ verify: vi.fn(), account: vi.fn(), upsert: vi.fn() }));
vi.mock('../../../../src/infrastructure/external/firebase.admin', () => ({ firebaseAuth: {
  verifyIdToken: identity.verify, getUser: identity.account,
} }));
vi.mock('../../../../src/infrastructure/persistence/prisma.client', () => ({
  getPrismaClient: () => ({ user: { upsert: identity.upsert } }),
}));

function article(accessStatus: 'PUBLIC' | 'PAYWALLED' | 'RESTRICTED' = 'PUBLIC') {
  return NewsArticle.reconstitute({
    id: 'article-1', title: 'Public news title', description: 'Public preview', content: 'Stored article body',
    url: 'https://fixture.example.invalid/article', urlToImage: null, source: 'Public source', author: null,
    publishedAt: new Date('2026-11-14T10:00:00Z'), category: 'espana', topicId: null, language: 'es',
    embedding: null, summary: 'Private AI summary', biasScore: 0.5,
    analysis: JSON.stringify({ summary: 'Private AI summary', internal_reasoning: 'Private reasoning' }),
    analyzedAt: new Date('2026-11-14T10:01:00Z'), internalReasoning: 'Private reasoning',
    accessStatus, isFavorite: false, fetchedAt: new Date(), updatedAt: new Date(),
  });
}

function newsApp(accessStatus: 'PUBLIC' | 'PAYWALLED' | 'RESTRICTED' = 'PUBLIC') {
  const repository = {
    findAll: vi.fn().mockResolvedValue([article(accessStatus)]), count: vi.fn().mockResolvedValue(1),
    countFiltered: vi.fn().mockResolvedValue(1), findById: vi.fn().mockResolvedValue(article(accessStatus)),
    searchArticles: vi.fn().mockResolvedValue([article(accessStatus)]),
    getUserUnlockedArticleIds: vi.fn().mockResolvedValue(new Set<string>()), getUserFavoriteArticleIds: vi.fn().mockResolvedValue(new Set<string>()),
  };
  const toggle = { execute: vi.fn() }, app = express();
  app.use(express.json());
  app.use('/api/news', createNewsRoutes(new NewsController(repository as never, toggle as never)));
  return { app, repository, toggle };
}

function sourcesApp() {
  const handler = () => vi.fn((_req, res) => { res.json({ success: true }); });
  const controller = { discover: handler(), discoverLocal: handler(), getCacheStats: handler(), clearCache: handler() };
  const app = express(); app.use(express.json()); app.use('/api/sources', createSourcesRoutes(controller as never));
  return { app, controller };
}

function signedReader(admin = false) {
  identity.verify.mockResolvedValue({ uid: 'reader', email: 'reader@example.invalid', admin, adminCapabilities: admin ? ['sources.write'] : [] });
  identity.account.mockResolvedValue({ uid: 'reader', email: 'reader@example.invalid', disabled: false, customClaims: { admin, adminCapabilities: admin ? ['sources.write'] : [] } });
  identity.upsert.mockResolvedValue({ id: 'reader', email: 'reader@example.invalid', name: null, picture: null,
    subscriptionPlan: 'FREE', createdAt: new Date(), preferences: {}, usageStats: {} });
}

beforeEach(() => { vi.clearAllMocks(); identity.verify.mockReset(); identity.account.mockReset(); identity.upsert.mockReset(); });

describe('Guest public news boundary', () => {
  it.each(['/api/news', '/api/news?category=espana', '/api/news/article-1', '/api/news/search?q=title'])(
    'returns public metadata at %s without verifying or persisting an identity', async url => {
      const { app, repository } = newsApp(); const response = await request(app).get(url);
      expect(response.status).toBe(200);
      const data = Array.isArray(response.body.data) ? response.body.data[0] : response.body.data;
      expect(data).toMatchObject({ title: 'Public news title', source: 'Public source',
        description: 'Public preview', content: null, url: 'https://fixture.example.invalid/article',
        analysis: null, summary: null, biasScore: null, hasAnalysis: true, isFavorite: false });
      expect(JSON.stringify(response.body)).not.toMatch(/Private AI|Private reasoning|Stored article body/);
      expect(identity.verify).not.toHaveBeenCalled(); expect(identity.upsert).not.toHaveBeenCalled();
      expect(repository.getUserUnlockedArticleIds).not.toHaveBeenCalled();
    },
  );
  it('keeps the public body available to a signed-in reader without unlocking its AI analysis', async () => {
    signedReader(); const { app } = newsApp();
    const response = await request(app).get('/api/news/article-1').set('Authorization', 'Bearer signed');
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ content: 'Stored article body', analysis: null, summary: null });
  });
  it.each(['PAYWALLED', 'RESTRICTED'] as const)('does not serve a stored %s body through any public news read', async status => {
    const { app } = newsApp(status);
    for (const url of ['/api/news', '/api/news/article-1', '/api/news/search?q=title']) {
      const response = await request(app).get(url); expect(response.status).toBe(200);
      const data = Array.isArray(response.body.data) ? response.body.data[0] : response.body.data;
      expect(data).toMatchObject({ title: 'Public news title', content: null, accessStatus: status });
      expect(JSON.stringify(response.body)).not.toContain('Stored article body');
    }
  });
  it.each(['/api/news?favorite=true', '/api/news?category=local'])(
    'requires a session for personalized reads at %s before consulting the repository', async url => {
      const { app, repository } = newsApp(); const response = await request(app).get(url);
      expect(response.status).toBe(401); expect(repository.findAll).not.toHaveBeenCalled();
      expect(identity.upsert).not.toHaveBeenCalled();
    },
  );
  it('rejects a guest favorite change before the write use case', async () => {
    const { app, toggle } = newsApp(); const response = await request(app).patch('/api/news/article-1/favorite');
    expect(response.status).toBe(401); expect(toggle.execute).not.toHaveBeenCalled();
  });
});

describe('Guest cannot trigger source AI or cache maintenance', () => {
  it.each(['/discover', '/discover-local', '/clear-cache'])('rejects POST %s before its handler', async route => {
    const { app, controller } = sourcesApp(); const response = await request(app).post('/api/sources' + route).send({ query: 'test', location: 'Madrid' });
    expect(response.status).toBe(401);
    for (const handler of Object.values(controller)) expect(handler).not.toHaveBeenCalled();
    expect(identity.upsert).not.toHaveBeenCalled();
  });
  it('rejects guest cache inspection', async () => {
    const { app, controller } = sourcesApp(); const response = await request(app).get('/api/sources/cache-stats');
    expect(response.status).toBe(401); expect(controller.getCacheStats).not.toHaveBeenCalled();
  });
  it.each(['/discover', '/discover-local'])('keeps authenticated FREE discovery at %s available', async route => {
    signedReader(); const { app, controller } = sourcesApp();
    const response = await request(app).post('/api/sources' + route).set('Authorization', 'Bearer signed').send({ query: 'test', location: 'Madrid' });
    expect(response.status).toBe(200); expect(route === '/discover' ? controller.discover : controller.discoverLocal).toHaveBeenCalledOnce();
    expect(identity.verify).toHaveBeenCalledWith('signed', true);
  });
  it('denies a reader both cache maintenance and inspection', async () => {
    signedReader(); const { app, controller } = sourcesApp();
    expect((await request(app).post('/api/sources/clear-cache').set('Authorization', 'Bearer signed')).status).toBe(403);
    expect((await request(app).get('/api/sources/cache-stats').set('Authorization', 'Bearer signed')).status).toBe(403);
    expect(controller.clearCache).not.toHaveBeenCalled(); expect(controller.getCacheStats).not.toHaveBeenCalled();
    expect(identity.upsert).not.toHaveBeenCalled();
  });
  it('allows verified administrators cache maintenance and inspection', async () => {
    signedReader(true); const { app, controller } = sourcesApp();
    expect((await request(app).post('/api/sources/clear-cache').set('Authorization', 'Bearer signed')).status).toBe(200);
    expect((await request(app).get('/api/sources/cache-stats').set('Authorization', 'Bearer signed')).status).toBe(200);
    expect(controller.clearCache).toHaveBeenCalledOnce(); expect(controller.getCacheStats).toHaveBeenCalledOnce();
  });
});

describe('Guest protected personal and AI routes', () => {
  it('rejects chats, analysis and profile operations before calling their controllers', async () => {
    const handler = vi.fn(), app = express(); app.use(express.json());
    app.use('/api/chat', createChatRoutes({ chatWithArticle: handler, chatGeneral: handler } as never));
    app.use('/api/analyze', createAnalyzeRoutes({ analyzeArticle: handler, analyzeBatch: handler, getStats: handler } as never));
    app.use('/api/user', createUserRoutes({ getProfile: handler, updateProfile: handler, getTokenUsage: handler } as never));
    for (const path of ['/api/chat/article', '/api/chat/general', '/api/analyze/article']) {
      expect((await request(app).post(path).send({ articleId: 'article-1', message: 'test' })).status).toBe(401);
    }
    expect((await request(app).get('/api/user/me')).status).toBe(401);
    expect((await request(app).patch('/api/user/me').send({ name: 'test' })).status).toBe(401);
    expect((await request(app).get('/api/user/token-usage')).status).toBe(401);
    expect(handler).not.toHaveBeenCalled(); expect(identity.verify).not.toHaveBeenCalled(); expect(identity.upsert).not.toHaveBeenCalled();
  });
});

vi.mock('../../../../src/infrastructure/admin/admin-access.effective',()=>({readAdminAccessOverride:vi.fn(async()=>null)}));
