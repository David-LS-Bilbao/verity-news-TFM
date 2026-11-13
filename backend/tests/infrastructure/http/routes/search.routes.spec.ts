import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { SearchController } from '../../../../src/infrastructure/http/controllers/search.controller';
import { createSearchRoutes } from '../../../../src/infrastructure/http/routes/search.routes';
import { NewsArticle } from '../../../../src/domain/entities/news-article.entity';
const mocks=vi.hoisted(()=>({verify:vi.fn(),getUser:vi.fn(),upsert:vi.fn()}));
vi.mock('../../../../src/infrastructure/external/firebase.admin',()=>({firebaseAuth:{verifyIdToken:mocks.verify,getUser:mocks.getUser}}));
vi.mock('../../../../src/infrastructure/persistence/prisma.client',()=>({getPrismaClient:()=>({user:{upsert:mocks.upsert}})}));
vi.mock('../../../../src/infrastructure/monitoring/user-stats-tracker',()=>({UserStatsTracker:{incrementSearches:vi.fn().mockResolvedValue(undefined)}}));
describe('semantic search HTTP identity and public DTO',()=>{
 const execute=vi.fn();let app:ReturnType<typeof express>;
 beforeEach(()=>{
  vi.clearAllMocks();mocks.verify.mockReset();mocks.getUser.mockReset();mocks.upsert.mockReset();
  const article=NewsArticle.reconstitute({id:'article-1',title:'public title',description:null,content:'body',url:'https://fixture.invalid/news',urlToImage:null,source:'fixture',author:null,publishedAt:new Date('2026-01-01T00:00:00Z'),category:null,topicId:null,language:'es',embedding:null,summary:'unlocked summary',biasScore:.2,analysis:JSON.stringify({summary:'unlocked summary',internal_reasoning:'never public'}),analyzedAt:new Date(),internalReasoning:'never public',isFavorite:false,fetchedAt:new Date(),updatedAt:new Date()});
  execute.mockResolvedValue({query:'test',results:[article],totalFound:1});
  const rights={getUserUnlockedArticleIds:vi.fn(async(uid:string)=>new Set(uid==='owner'?['article-1']:[])),getUserFavoriteArticleIds:vi.fn(async()=>new Set<string>())};
  const controller=new SearchController({execute} as never,rights);
  app=express();app.use('/api/search',createSearchRoutes(controller));
 });
 it('allows absent identity but never returns analysis or reasoning',async()=>{
  const response=await request(app).get('/api/search?q=test');expect(response.status).toBe(200);
  expect(response.body.data.results[0]).toMatchObject({analysis:null,summary:null,biasScore:null,hasAnalysis:true});
  expect(JSON.stringify(response.body)).not.toContain('never public');expect(mocks.verify).not.toHaveBeenCalled();expect(mocks.upsert).not.toHaveBeenCalled();
 });
 it.each(['auth/id-token-revoked','auth/user-disabled'])('denies supplied %s before use case or persistence',async code=>{
  mocks.verify.mockRejectedValue(Object.assign(Error('provider sensitive detail'),{code}));
  const response=await request(app).get('/api/search?q=test').set('Authorization','Bearer signed');
  expect(response.status).toBe(401);expect(execute).not.toHaveBeenCalled();expect(mocks.upsert).not.toHaveBeenCalled();
  expect(JSON.stringify(response.body)).not.toContain('sensitive');
 });
 it('fails closed on identity outage',async()=>{
  mocks.verify.mockRejectedValue(Object.assign(Error('provider sensitive detail'),{code:'app/network-error'}));
  const response=await request(app).get('/api/search?q=test').set('Authorization','Bearer signed');
  expect(response.status).toBe(503);expect(execute).not.toHaveBeenCalled();
 });
 it('returns only the owners unlocked useful analysis after fresh identity verification',async()=>{
  mocks.verify.mockResolvedValue({uid:'owner',email:'owner@example.invalid'});
  mocks.getUser.mockResolvedValue({uid:'owner',email:'owner@example.invalid',disabled:false});
  mocks.upsert.mockResolvedValue({id:'owner',email:'owner@example.invalid',name:null,picture:null,subscriptionPlan:'FREE',preferences:{},usageStats:{},createdAt:new Date()});
  const response=await request(app).get('/api/search?q=test').set('Authorization','Bearer signed');
  expect(response.status).toBe(200);expect(response.body.data.results[0].analysis).toEqual({summary:'unlocked summary'});
  expect(mocks.verify).toHaveBeenCalledWith('signed',true);expect(mocks.getUser).toHaveBeenCalledWith('owner');
  expect(response.headers['cache-control']).toContain('no-store');expect(JSON.stringify(response.body)).not.toContain('never public');
 });
});
