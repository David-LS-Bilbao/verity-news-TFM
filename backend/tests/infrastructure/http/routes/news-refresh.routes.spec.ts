import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
vi.mock('../../../../src/infrastructure/http/middleware/auth.middleware', () => ({ authenticate: vi.fn(), optionalAuthenticate: vi.fn() }));
import { createNewsRoutes } from '../../../../src/infrastructure/http/routes/news.routes';
import { NewsRefreshController } from '../../../../src/infrastructure/http/controllers/news-refresh.controller';
import type { NewsController } from '../../../../src/infrastructure/http/controllers/news.controller';
function application() {
  const execute=vi.fn().mockResolvedValue({ category:'general',status:'cached',newArticles:0,checkedAt:null,retryAfterSeconds:300 });
  const news={getNews:vi.fn(),getNewsById:vi.fn(),search:vi.fn(),toggleFavorite:vi.fn()} as unknown as NewsController;
  const app=express();app.use(express.json());app.use('/api/news',createNewsRoutes(news,new NewsRefreshController({execute})));
  return { app,execute };
}
describe('Public, bounded RSS freshness route',()=>{
  it('accepts a reader check without a session and refuses URLs and forced/global input',async()=>{
    const {app,execute}=application();await request(app).post('/api/news/refresh').send({category:'general'}).expect(200);expect(execute).toHaveBeenCalledOnce();
    await request(app).post('/api/news/refresh').send({category:'general',force:true}).expect(400);
    await request(app).post('/api/news/refresh').send({category:'all'}).expect(400);expect(execute).toHaveBeenCalledOnce();
  });
  it('bounds repeated browser checks per IP before more work can be scheduled',async()=>{
    const {app,execute}=application();for(let i=0;i<30;i++)await request(app).post('/api/news/refresh').send({category:'general'}).expect(200);
    const result=await request(app).post('/api/news/refresh').send({category:'general'}).expect(429);expect(result.headers['retry-after']).toBeDefined();expect(execute).toHaveBeenCalledTimes(30);
  });
});
