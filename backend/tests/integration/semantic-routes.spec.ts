/** HTTP + real disposable DB. Synthetic providers and suite-owned Firebase identities only. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import guard from '../../../tests/harness/database-guard.cjs';
const identity = vi.hoisted(() => ({ tokens:new Map<string,string>(), accounts:new Map<string,{uid:string;email:string;displayName:string;disabled:boolean}>(), verify:vi.fn(), get:vi.fn() }));
vi.mock('../../src/infrastructure/external/firebase.admin',()=>({firebaseAuth:{
 verifyIdToken:identity.verify,getUser:identity.get,
}}));
import { getPrismaClient } from '../../src/infrastructure/persistence/prisma.client';
import { createServer } from '../../src/infrastructure/http/server';
import { PrismaNewsArticleRepository } from '../../src/infrastructure/persistence/prisma-news-article.repository';
import { DEFAULT_DESCRIPTOR, ParallelEmbeddingIndex } from '../../src/infrastructure/rag/parallel-embedding-index';
import { ParallelSemanticContextAdapter } from '../../src/infrastructure/rag/parallel-semantic-context.adapter';
import { SemanticEvidenceService, DisabledSemanticRetrieval } from '../../src/application/services/semantic-evidence.service';
import { AnswerFromEvidenceUseCase } from '../../src/application/use-cases/answer-from-evidence.usecase';
import { SearchNewsUseCase } from '../../src/application/use-cases/search-news.usecase';
import { ChatArticleUseCase } from '../../src/application/use-cases/chat-article.usecase';
import { ChatGeneralUseCase } from '../../src/application/use-cases/chat-general.usecase';
import { SearchController } from '../../src/infrastructure/http/controllers/search.controller';
import { ChatController } from '../../src/infrastructure/http/controllers/chat.controller';
import { QuotaService } from '../../src/domain/services/quota.service';
import { Sha256EvidenceFingerprinter } from '../../src/infrastructure/security/sha256-evidence-fingerprinter';
import { EVIDENCE_ANSWER_VERSION, EVIDENCE_SUPPORT_VERSION, type EvidenceProposalRequest, type EvidenceSupportRequest, type IEvidenceAnswerProvider, type IAnswerSupportVerifier } from '../../src/domain/services/evidence-answer.interface';
import type { ISemanticRetrieval, IRagEmbeddingProvider } from '../../src/domain/services/semantic-retrieval.interface';

guard.requireIntegrationDatabase({module:'verity',env:process.env});
const prisma=getPrismaClient();
const quote='El presupuesto aprobado es de 42 millones de euros.';
const otherQuote='El presupuesto ajeno es de 999 millones de euros.';
const unit=()=>[1,...Array(767).fill(0)];
const lessSimilar=()=>[0.8,0.6,...Array(766).fill(0)];
const ownedUsers:string[]=[],ownedArticles:string[]=[],ownedSpaces:string[]=[];
const legacy={generateEmbedding:vi.fn(),generateChatResponse:vi.fn(),generateGroundedResponse:vi.fn()};
const legacyVector={query:vi.fn(),queryItems:vi.fn(),isAvailable:vi.fn()};
let index:ParallelEmbeddingIndex,target:{id:string;title:string;url:string},other:{id:string},premium:{id:string;token:string},free:{id:string;token:string},exhausted:{id:string;token:string};
let embed:Mock<IRagEmbeddingProvider['embed']>,propose:Mock<IEvidenceAnswerProvider['propose']>,verify:Mock<IAnswerSupportVerifier['verify']>,semantic:SemanticEvidenceService;
function app(service:ISemanticRetrieval=semantic){
 const repo=new PrismaNewsArticleRepository(prisma);
 return createServer({searchController:new SearchController(new SearchNewsUseCase(repo,legacy as any,legacyVector as any,service),repo),
  chatController:new ChatController(new ChatArticleUseCase(repo,legacy as any,legacyVector as any,service),new ChatGeneralUseCase(legacy as any),new QuotaService())});
}
function chat(server:ReturnType<typeof app>,token?:string){let operation=request(server).post('/api/chat/article').set('x-request-id',randomUUID());if(token)operation=operation.set('Authorization','Bearer '+token);return operation.send({articleId:target.id,messages:[{role:'user',content:'Cual es el presupuesto aprobado?'}]});}
async function user(plan:'FREE'|'PREMIUM',count=0){const id=randomUUID(),token='suite-token-'+randomUUID();ownedUsers.push(id);identity.tokens.set(token,id);identity.accounts.set(id,{uid:id,email:id+'@example.invalid',displayName:'Synthetic route reader',disabled:false});await prisma.user.create({data:{id,email:id+'@example.invalid',name:'Synthetic route reader',subscriptionPlan:plan,usageStats:{chatMessages:count,articlesAnalyzed:0,searchesPerformed:0}}});return{id,token};}
async function article(title:string,content:string){const id=randomUUID();ownedArticles.push(id);return prisma.article.create({data:{id,title,content,description:'Synthetic context',url:'https://fixture.example.invalid/'+id,source:'Synthetic integration source',publishedAt:new Date('2026-11-01'),language:'es',accessStatus:'PUBLIC',summary:'EDITORIAL_PRIVATE',biasScore:0,analysis:JSON.stringify({summary:'EDITORIAL_PRIVATE',internal_reasoning:'INTERNAL_PRIVATE',biasScore:0}),internalReasoning:'INTERNAL_PRIVATE',analyzedAt:new Date()}});}
async function ledger(uid:string){const row=await prisma.user.findUniqueOrThrow({where:{id:uid}});return row.usageStats as {chatMessages:number;_quota?:{reservations:Record<string,{resource:string;state:string}>}};}
function noLegacy(){for(const mock of Object.values(legacy))expect(mock).not.toHaveBeenCalled();for(const mock of Object.values(legacyVector))expect(mock).not.toHaveBeenCalled();}
beforeAll(async()=>{const rows=await prisma.$queryRawUnsafe<Array<{db:string;owner:string}>>('SELECT current_database() db,current_user owner');expect(rows[0]).toEqual({db:'verity_news_integration_test',owner:'verity_integration'});});
beforeEach(async()=>{
 identity.tokens.clear();identity.accounts.clear();identity.verify.mockReset();identity.get.mockReset();
 identity.verify.mockImplementation(async(token:string,revoked:boolean)=>{expect(revoked).toBe(true);const uid=identity.tokens.get(token);if(!uid)throw Object.assign(Error('Synthetic invalid token'),{code:'auth/invalid-id-token'});return{uid};});
 identity.get.mockImplementation(async(uid:string)=>{const account=identity.accounts.get(uid);if(!account)throw Object.assign(Error('Synthetic missing account'),{code:'auth/user-not-found'});return account;});
 for(const mock of [...Object.values(legacy),...Object.values(legacyVector)])mock.mockReset().mockRejectedValue(Error('Retired legacy path must never execute'));
 index=new ParallelEmbeddingIndex(prisma,{...DEFAULT_DESCRIPTOR,queryRecipe:'semantic-http-integration/'+randomUUID()});ownedSpaces.push(index.id);
 target=await article('Presupuesto propio',quote+' El documento describe la decision y su contexto.');other=await article('Noticia ajena',otherQuote+' Esta noticia no pertenece a la pregunta.');
 for(const source of [target,other]){const item=(await index.planBatch({limit:1,scope:{articleId:source.id}})).items[0],claim=(await index.claim(item))!;expect(await index.complete(claim,claim.chunks.map(()=>source.id===target.id?lessSimilar():unit()))).toBe('READY');}
 premium=await user('PREMIUM');free=await user('FREE');exhausted=await user('PREMIUM',200);
 embed=vi.fn<IRagEmbeddingProvider['embed']>(async()=>unit());
 propose=vi.fn<IEvidenceAnswerProvider['propose']>(async(input:EvidenceProposalRequest)=>{const source=input.sources.find(value=>value.text.includes(quote));if(!source)return{version:EVIDENCE_ANSWER_VERSION,decision:'abstain',reason:'insufficient_evidence'};const start=source.text.indexOf(quote);return{version:EVIDENCE_ANSWER_VERSION,decision:'answer',answerEvidenceIndex:0,evidence:[{sourceId:source.id,sourceHash:source.sourceHash,start,end:start+quote.length}]};});
 verify=vi.fn<IAnswerSupportVerifier['verify']>(async(input:EvidenceSupportRequest)=>({version:EVIDENCE_SUPPORT_VERSION,decision:'supported',requestDigest:input.requestDigest}));
 semantic=new SemanticEvidenceService(new ParallelSemanticContextAdapter(index),{embed},new AnswerFromEvidenceUseCase({propose},{verify},new Sha256EvidenceFingerprinter()));
});
afterEach(async()=>{
 // Delete only identifiers registered before their fixture writes; all linked chunks/jobs cascade.
 for(const id of ownedArticles.splice(0))await prisma.article.deleteMany({where:{id}});
 for(const id of ownedUsers.splice(0))await prisma.user.deleteMany({where:{id}});
 for(const id of ownedSpaces.splice(0))await prisma.$executeRawUnsafe('DELETE FROM rag_embedding_spaces WHERE id=$1',id);
 identity.tokens.clear();identity.accounts.clear();
});
afterAll(async()=>{await prisma.$disconnect();});
describe('semantic HTTP routes with real isolated persistence and synthetic evidence decisions',()=>{
 it('requires a session for semantic search and returns masked results without internal reasoning',async()=>{
  const server=app();expect((await request(server).get('/api/search').query({q:'presupuesto',limit:2})).status).toBe(401);
  const response=await request(server).get('/api/search').query({q:'presupuesto',limit:2}).set('Authorization','Bearer '+premium.token);expect(response.status).toBe(200);expect(response.headers['cache-control']).toContain('no-store');
  expect(response.body.data.results).toHaveLength(2);for(const result of response.body.data.results){expect(result.summary).toBeNull();expect(result.analysis).toBeNull();expect(result.biasScore).toBeNull();expect(result.isFavorite).toBe(false);expect(result.hasAnalysis).toBe(true);}
  expect(JSON.stringify(response.body)).not.toMatch(/EDITORIAL_PRIVATE|INTERNAL_PRIVATE|internalReasoning/);expect(propose).not.toHaveBeenCalled();noLegacy();
 });
 it('applies the same per-user search unlock policy as article detail',async()=>{
  await prisma.favorite.create({data:{userId:premium.id,articleId:target.id,unlockedAnalysis:true}});
  const response=await request(app()).get('/api/search').query({q:'presupuesto',limit:2}).set('Authorization','Bearer '+premium.token);expect(response.status).toBe(200);
  const own=response.body.data.results.find((value:{id:string})=>value.id===target.id),foreign=response.body.data.results.find((value:{id:string})=>value.id===other.id);
  expect(own.summary).toBe('EDITORIAL_PRIVATE');expect(foreign.analysis).toBeNull();expect(JSON.stringify(response.body)).not.toContain('INTERNAL_PRIVATE');expect(identity.get).toHaveBeenCalledWith(premium.id);await vi.waitFor(async()=>{const user=await prisma.user.findUniqueOrThrow({where:{id:premium.id}});expect((user.usageStats as {searchesPerformed:number}).searchesPerformed).toBe(1);});noLegacy();
 });
 it('answers only exact target-article evidence with attribution despite a higher-scoring foreign chunk',async()=>{
  const response=await chat(app(),premium.token);expect(response.status).toBe(200);expect(response.body.data.response).toBe(quote+'\n\nFuente: '+target.title+' ('+target.url+')');
  const sources=propose.mock.calls[0][0].sources as EvidenceProposalRequest['sources'];expect(sources.every(source=>source.text.includes(quote)&&!source.text.includes(otherQuote))).toBe(true);expect(sources.map(source=>source.id)).toEqual(['s1']);expect(verify).toHaveBeenCalledOnce();
  const stats=await ledger(premium.id);expect(stats.chatMessages).toBe(1);expect(Object.values(stats._quota!.reservations)[0].state).toBe('committed');noLegacy();
 });
 it('abstains as low_context without invoking a legacy or general-knowledge fallback',async()=>{
  verify.mockImplementation(async(input:EvidenceSupportRequest)=>({version:EVIDENCE_SUPPORT_VERSION,decision:'not_supported',requestDigest:input.requestDigest}));
  const response=await chat(app(),premium.token);expect(response.status).toBe(200);expect(response.body.meta.low_context).toBe(true);expect(response.body.data.response).not.toContain(quote);expect(propose).toHaveBeenCalledOnce();expect(verify).toHaveBeenCalledOnce();
  const stats=await ledger(premium.id);expect(stats.chatMessages).toBe(1);expect(Object.values(stats._quota!.reservations)[0].state).toBe('committed');noLegacy();
 });
 it('retains a pending reservation on an unavailable evidence provider',async()=>{
  propose.mockRejectedValue(Error('Synthetic uncertain provider outcome'));
  const response=await chat(app(),premium.token);expect(response.status).toBe(503);expect(response.body.success).toBe(false);expect(JSON.stringify(response.body)).not.toContain('Synthetic uncertain');
  const stats=await ledger(premium.id);expect(stats.chatMessages).toBe(1);expect(Object.values(stats._quota!.reservations)[0].state).toBe('reserved');noLegacy();
 });
 it('does not pay for a query when this article has no current prepared index',async()=>{
  await prisma.article.update({where:{id:target.id},data:{content:'Changed before retrieval'}});
  const response=await chat(app(),premium.token);expect(response.status).toBe(503);expect(response.body.meta?.low_context).not.toBe(true);
  expect(embed).not.toHaveBeenCalled();expect(propose).not.toHaveBeenCalled();expect(verify).not.toHaveBeenCalled();noLegacy();
 });
 it('does no model work for invalid identity, feature denial or exhausted monthly quota',async()=>{
  const server=app();expect((await chat(server)).status).toBe(401);expect((await chat(server,'unregistered-token')).status).toBe(401);expect((await chat(server,free.token)).status).toBe(403);expect((await chat(server,exhausted.token)).status).toBe(429);
  const invalidSearch=await request(server).get('/api/search').query({q:'presupuesto'}).set('Authorization','Bearer unregistered-token');expect(invalidSearch.status).toBe(401);
  expect(embed).not.toHaveBeenCalled();expect(propose).not.toHaveBeenCalled();expect(verify).not.toHaveBeenCalled();expect((await ledger(free.id)).chatMessages).toBe(0);expect((await ledger(exhausted.id)).chatMessages).toBe(200);noLegacy();
 });
 it('rejects an otherwise supported answer if its source changes during verification',async()=>{
  verify.mockImplementation(async(input:EvidenceSupportRequest)=>{await prisma.article.update({where:{id:target.id},data:{content:'Updated article without the earlier statement'}});return{version:EVIDENCE_SUPPORT_VERSION,decision:'supported',requestDigest:input.requestDigest};});
  const response=await chat(app(),premium.token);expect(response.status).toBe(503);expect(JSON.stringify(response.body)).not.toContain(quote);expect(await index.query(unit(),{limit:3,articleId:target.id})).toEqual([]);
  const stats=await ledger(premium.id);expect(Object.values(stats._quota!.reservations)[0].state).toBe('reserved');noLegacy();
 });
 it('returns disabled status without calling the retired model and releases unstarted usage',async()=>{
  const server=app(new DisabledSemanticRetrieval());expect((await request(server).get('/api/search').query({q:'presupuesto'}).set('Authorization','Bearer '+premium.token)).status).toBe(503);expect((await chat(server,premium.token)).status).toBe(503);
  expect((await ledger(premium.id)).chatMessages).toBe(0);expect(embed).not.toHaveBeenCalled();expect(propose).not.toHaveBeenCalled();expect(verify).not.toHaveBeenCalled();noLegacy();
 });
});
