import { beforeEach, describe, expect, it, vi } from 'vitest';
const f=vi.hoisted(()=>({findAnalysis:vi.fn(),findArticles:vi.fn()}));
vi.mock('@prisma/client',()=>({PrismaClient:class{}}));
vi.mock('../../src/infrastructure/database/prismaClient',()=>({prisma:{}}));
vi.mock('../../src/infrastructure/database/PrismaArticleRepository',()=>({PrismaArticleRepository:class{findByFeedId=f.findArticles;}}));
vi.mock('../../src/infrastructure/database/PrismaArticleBiasAnalysisRepository',()=>({PrismaArticleBiasAnalysisRepository:class{findByArticleId=f.findAnalysis;}}));
vi.mock('../../src/infrastructure/ai/createArticleBiasAIProvider',()=>({createArticleBiasAIProvider:()=>({})}));
vi.mock('../../src/infrastructure/observability',()=>({aiObservabilityService:undefined,promptRegistryService:undefined,tokenAndCostService:undefined}));
import { ArticleController } from '../../src/infrastructure/http/controllers/ArticleController';
import { BiasAnalysisController } from '../../src/infrastructure/http/controllers/BiasAnalysisController';
const now=new Date('2026-01-01T00:00:00Z');
const analysis={id:'analysis',articleId:'article',status:'FAILED',provider:'fixture',model:'fixture-model',ideologyLabel:null,confidence:null,summary:null,reasoningShort:null,rawJson:'SENSITIVE_PROVIDER_BODY',errorMessage:'SENSITIVE_PROVIDER_ERROR',analyzedAt:now,createdAt:now,updatedAt:now,unexpectedPrivateField:'SENSITIVE_EXTRA'};
const article={id:'article',feedId:'feed',title:'Synthetic title',url:'https://example.invalid/a',publishedAt:now,createdAt:now,updatedAt:now,isPolitical:true,classificationStatus:'COMPLETED',classificationReason:'heuristic',classifiedAt:now,biasAnalysis:analysis,unexpectedPrivateField:'SENSITIVE_ARTICLE_EXTRA'};
const response=()=>({json:vi.fn(),status:vi.fn().mockReturnThis()});
beforeEach(()=>{vi.clearAllMocks();f.findAnalysis.mockResolvedValue(analysis);f.findArticles.mockResolvedValue([article]);});
describe('public MBA read DTOs',()=>{
 it('article bias read exposes status, provenance and dates without raw provider diagnostics',async()=>{
  const res=response(),next=vi.fn();await BiasAnalysisController.getArticleBiasAnalysis({params:{articleId:'article'}} as any,res as any,next);
  expect(next).not.toHaveBeenCalled();const body=res.json.mock.calls[0][0];expect(body).toMatchObject({articleId:'article',status:'FAILED',provider:'fixture',model:'fixture-model',analyzedAt:now});
  expect(JSON.stringify(body)).not.toContain('SENSITIVE_');expect(body).not.toHaveProperty('rawJson');
 });
 it('feed articles applies explicit DTOs to both article and nested analysis',async()=>{
  const res=response(),next=vi.fn();await ArticleController.listByFeed({params:{feedId:'feed'},query:{}} as any,res as any,next);
  expect(next).not.toHaveBeenCalled();const body=res.json.mock.calls[0][0];expect(body).toHaveLength(1);expect(body[0]).toMatchObject({id:'article',title:'Synthetic title',isPolitical:true,biasAnalysis:{status:'FAILED',analyzedAt:now}});
  expect(JSON.stringify(body)).not.toContain('SENSITIVE_');
 });
 it('keeps missing analysis as404 without querying a provider',async()=>{
  f.findAnalysis.mockResolvedValue(null);const res=response();await BiasAnalysisController.getArticleBiasAnalysis({params:{articleId:'article'}} as any,res as any,vi.fn());expect(res.status).toHaveBeenCalledWith(404);
 });
});
