/** Real disposable persistence and production RAG boundaries; HTTP and budget are synthetic. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import guard from '../../../tests/harness/database-guard.cjs';
import { getPrismaClient } from '../../src/infrastructure/persistence/prisma.client';
import { AIObservabilityService } from '../../src/infrastructure/observability/ai-observability.service';
import { TokenAndCostService } from '../../src/infrastructure/observability/token-and-cost.service';
import { PromptRegistryService } from '../../src/infrastructure/observability/prompt-registry.service';
import { RagObservability } from '../../src/infrastructure/rag/rag-observability';
import { BudgetedRagGateway } from '../../src/infrastructure/rag/budgeted-rag.gateway';
import { LocalTestBudgetAdapter } from '../../src/infrastructure/rag/local-test-budget.adapter';
import { DEFAULT_DESCRIPTOR, ParallelEmbeddingIndex } from '../../src/infrastructure/rag/parallel-embedding-index';
import { ParallelSemanticContextAdapter } from '../../src/infrastructure/rag/parallel-semantic-context.adapter';
import { SemanticEvidenceService } from '../../src/application/services/semantic-evidence.service';
import { AnswerFromEvidenceUseCase } from '../../src/application/use-cases/answer-from-evidence.usecase';
import { GeminiSentenceEvidenceAdapter, SENTENCE_EVIDENCE_PROMPTS } from '../../src/infrastructure/external/gemini-sentence-evidence.adapter';
import { EVIDENCE_PROMPTS } from '../../src/infrastructure/external/gemini-evidence.adapter';
import { Sha256EvidenceFingerprinter } from '../../src/infrastructure/security/sha256-evidence-fingerprinter';

const databaseUrl=guard.requireIntegrationDatabase({module:'verity',env:process.env});
const prisma=getPrismaClient(),quote='El presupuesto aprobado es de 42 millones de euros.';
const vector=()=>[1,...Array(767).fill(0)];
const ownedRequests:string[]=[],ownedArticles:string[]=[],ownedSpaces:string[]=[],ownedPrompts=new Set<string>();
let article:{id:string;title:string;url:string},index:ParallelEmbeddingIndex;
beforeAll(async()=>{
 const rows=await prisma.$queryRawUnsafe<Array<{db:string;owner:string}>>('SELECT current_database() db,current_user owner');
 expect(rows[0]).toEqual({db:'verity_news_integration_test',owner:'verity_integration'});
});
beforeEach(async()=>{
 const id=randomUUID();ownedArticles.push(id);
 article=await prisma.article.create({data:{id,title:'Documento sintÃ©tico Observer',content:quote,url:'https://fixture.example.invalid/'+id,source:'Synthetic observer fixture',publishedAt:new Date('2026-11-01'),language:'es',accessStatus:'PUBLIC'}});
 index=new ParallelEmbeddingIndex(prisma,{...DEFAULT_DESCRIPTOR,queryRecipe:'observer-integration/'+randomUUID()});ownedSpaces.push(index.id);
 const item=(await index.planBatch({limit:1,scope:{articleId:id}})).items[0],claim=await index.claim(item);expect(claim).not.toBeNull();
 expect(await index.complete(claim!,claim!.chunks.map(()=>vector()))).toBe('READY');
});
afterEach(async()=>{
 vi.restoreAllMocks();
 await prisma.aiOperationRun.deleteMany({where:{requestId:{in:ownedRequests.splice(0)}}});
 for(const id of ownedArticles.splice(0))await prisma.article.deleteMany({where:{id}});
 for(const id of ownedSpaces.splice(0))await prisma.$executeRawUnsafe('DELETE FROM rag_embedding_spaces WHERE id=$1',id);
});
afterAll(async()=>{
 // Only rows first created by this suite, and never rows still referenced elsewhere.
 await prisma.aiPromptVersion.deleteMany({where:{id:{in:[...ownedPrompts]},runs:{none:{}}}});
 await prisma.$disconnect();
});
async function fixture(options:{unknownEmbedding?:boolean;brokenProposal?:boolean}={}){
 const context={requestId:randomUUID(),correlationId:randomUUID(),userId:'synthetic-user-'+randomUUID(),endpoint:'/api/chat/article',entityType:'article',entityId:article.id,metadata:{question:'PRIVATE_METADATA_SENTINEL'},promptTemplate:'PRIVATE_TEMPLATE_SENTINEL'};
 ownedRequests.push(context.requestId);
 const registry=new PromptRegistryService(prisma),prompts={registerPromptVersion:async(input:Parameters<PromptRegistryService['registerPromptVersion']>[0])=>{
  const hash=createHash('sha256').update(input.template).digest('hex'),existing=await prisma.aiPromptVersion.findUnique({where:{templateHash:hash}});
  const registered=await registry.registerPromptVersion(input);if(!existing)ownedPrompts.add(registered.id);return registered;
 }};
 const observer=new RagObservability(new AIObservabilityService(prisma),new TokenAndCostService(prisma),prompts);
 const reservations:Array<{attemptId:string;requestHash:string;reservationMicrosEUR:number}>=[];
 const dispatch=vi.fn(async(input:typeof reservations[number],callback:()=>Promise<Response>)=>{expect(reservations.some(row=>row.attemptId===input.attemptId)).toBe(false);reservations.push(input);return callback();});
 const load=vi.fn(()=>({AUTHORIZATION_ID:'verity-v2-tests-2026-11-13-eur4',CAP_MICROS_EUR:4000000,openBudget:()=>({inspect:()=>({authorizationId:'verity-v2-tests-2026-11-13-eur4',capMicrosEUR:4000000}),dispatch})}));
 const budget=new LocalTestBudgetAdapter({VERITY_LOCAL_AI_TEST_BUDGET:'verity-v2-tests-2026-11-13-eur4',FIREBASE_PROJECT_ID:'verity-news-staging-768c7',INTEGRATION_DATABASE_DISPOSABLE:'1',VERITY_TEST_DATABASE_URL:databaseUrl,DATABASE_URL:databaseUrl},load);
 let httpCalls=0;
 const fetchImpl=vi.fn(async(url:string|URL|Request,init?:RequestInit)=>{
  httpCalls+=1;expect(reservations).toHaveLength(httpCalls);expect(init?.method).toBe('POST');expect(init?.redirect).toBe('error');
  const body=JSON.parse(init!.body as string);let response:unknown;
  if(String(url).endsWith('/gemini-embedding-001:embedContent')){expect(body.taskType).toBe('RETRIEVAL_QUERY');expect(reservations.at(-1)!.reservationMicrosEUR).toBe(385);response={embedding:{values:vector()},...(options.unknownEmbedding?{}:{usageMetadata:{promptTokenCount:100,totalTokenCount:100}})};}
  else{
   expect(String(url)).toMatch(/\/gemini-2\.5-flash-lite:generateContent$/);expect(reservations.at(-1)!.reservationMicrosEUR).toBe(1537);expect(body.generationConfig.maxOutputTokens).toBe(1024);
   const input=JSON.parse(body.contents[0].parts[0].text),proposal=body.systemInstruction.parts[0].text===SENTENCE_EVIDENCE_PROMPTS.proposal;
   if(!proposal)expect(body.systemInstruction.parts[0].text).toBe(EVIDENCE_PROMPTS.verification);
   const source=input.sources[0],passage=proposal?source.passages.find((item:{text:string})=>item.text===quote):undefined;
   const text=proposal?(options.brokenProposal?'PRIVATE_BROKEN_JSON':JSON.stringify({decision:'answer',sourceId:source.id,startPassageId:passage.id,endPassageId:passage.id})):JSON.stringify({decision:'supported'});
   response={candidates:[{finishReason:'STOP',content:{parts:[{text}]}}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:20,totalTokenCount:120}};
  }
  return new Response(JSON.stringify(response),{headers:{'content-type':'application/json'}});
 });
 const gateway=new BudgetedRagGateway({apiKey:'synthetic-offline-key',budget,fetchImpl:fetchImpl as typeof fetch,observability:observer}),adapter=new GeminiSentenceEvidenceAdapter(gateway);
 const service=new SemanticEvidenceService(new ParallelSemanticContextAdapter(index),gateway,new AnswerFromEvidenceUseCase(adapter,adapter,new Sha256EvidenceFingerprinter()),observer);
 const answer=()=>service.answerArticle({...article,articleId:article.id,question:'Â¿CuÃ¡l es el presupuesto aprobado?',context});
 return {context,answer,fetchImpl,reservations,dispatch,load};
}
async function runs(requestId:string){return prisma.aiOperationRun.findMany({where:{requestId},include:{promptVersion:true},orderBy:{createdAt:'asc'}});}
function privacy(rows:Awaited<ReturnType<typeof runs>>){
 const serialized=JSON.stringify(rows,(_key,value)=>typeof value==='bigint'?String(value):value);
 for(const text of [quote,'Â¿CuÃ¡l es el presupuesto aprobado?','PRIVATE_METADATA_SENTINEL','PRIVATE_TEMPLATE_SENTINEL','PRIVATE_BROKEN_JSON',SENTENCE_EVIDENCE_PROMPTS.proposal,EVIDENCE_PROMPTS.verification])expect(serialized).not.toContain(text);
 for(const row of rows){expect(row.debugPayloadJson).toBeNull();expect(row.metadataJson).toMatchObject({usageKnown:row.totalTokens!==null});}
}
describe('RAG Observer integration on disposable persistence',()=>{
 it('persists three attributed runs, strict usage and both prompt-version links without user text',async()=>{
  const f=await fixture();await expect(f.answer()).resolves.toBe(quote+'\n\nFuente: '+article.title+' ('+article.url+')');
  expect(f.fetchImpl).toHaveBeenCalledTimes(3);expect(f.dispatch).toHaveBeenCalledTimes(3);
  const rows=await runs(f.context.requestId);expect(rows).toHaveLength(3);
  expect(rows.map(row=>row.operationKey).sort()).toEqual(['rag.embedding.query','rag.evidence.proposal','rag.evidence.verification']);
  for(const row of rows){expect(row).toMatchObject({userId:f.context.userId,requestId:f.context.requestId,correlationId:f.context.correlationId,entityId:article.id,status:'COMPLETED',promptTokens:100});if(row.operationKey==='rag.embedding.query'){expect(row).toMatchObject({model:'gemini-embedding-001',completionTokens:0,totalTokens:100,promptVersionId:null});}else expect(row).toMatchObject({model:'gemini-2.5-flash-lite',completionTokens:20,totalTokens:120});}
  const proposal=rows.find(row=>row.operationKey==='rag.evidence.proposal')!,verification=rows.find(row=>row.operationKey==='rag.evidence.verification')!;
  expect(proposal.promptVersion).toMatchObject({version:SENTENCE_EVIDENCE_PROMPTS.version,templateHash:createHash('sha256').update(SENTENCE_EVIDENCE_PROMPTS.proposal).digest('hex')});
  expect(verification.promptVersion).toMatchObject({version:EVIDENCE_PROMPTS.version,templateHash:createHash('sha256').update(EVIDENCE_PROMPTS.verification).digest('hex')});privacy(rows);
 });
 it('persists unknown embedding usage and cost as null while retaining its full reservation',async()=>{
  const f=await fixture({unknownEmbedding:true});await expect(f.answer()).resolves.toContain(quote);const rows=await runs(f.context.requestId),embedding=rows.find(row=>row.operationKey==='rag.embedding.query');
  expect(embedding).toMatchObject({promptTokens:null,completionTokens:null,totalTokens:null,estimatedCostMicrosEur:null,status:'COMPLETED'});expect(f.reservations.map(row=>row.reservationMicrosEUR)).toEqual([385,1537,1537]);expect(f.fetchImpl).toHaveBeenCalledTimes(3);privacy(rows);
 });
 it.each(['start','complete'] as const)('Observer DB failure at %s never alters the domain answer or duplicates HTTP',async stage=>{
  const f=await fixture();if(stage==='start')vi.spyOn(prisma.aiOperationRun,'create').mockRejectedValueOnce(new Error('Synthetic observer persistence unavailable'));else vi.spyOn(prisma.aiOperationRun,'update').mockRejectedValueOnce(new Error('Synthetic observer persistence unavailable'));
  await expect(f.answer()).resolves.toBe(quote+'\n\nFuente: '+article.title+' ('+article.url+')');expect(f.fetchImpl).toHaveBeenCalledTimes(3);expect(f.dispatch).toHaveBeenCalledTimes(3);
  const rows=await runs(f.context.requestId);expect(rows).toHaveLength(stage==='start'?2:3);expect(rows.filter(row=>row.status==='COMPLETED')).toHaveLength(2);
 });
 it('retains paid proposal usage after malformed JSON and never invokes verification or retries',async()=>{
  const f=await fixture({brokenProposal:true});await expect(f.answer()).rejects.toThrow();expect(f.fetchImpl).toHaveBeenCalledTimes(2);expect(f.dispatch).toHaveBeenCalledTimes(2);
  const rows=await runs(f.context.requestId);expect(rows).toHaveLength(2);expect(rows.find(row=>row.operationKey==='rag.evidence.proposal')).toMatchObject({status:'FAILED',promptTokens:100,completionTokens:20,totalTokens:120,errorCode:'RAG_REQUEST_FAILED',errorMessage:'RAG request failed'});expect(rows.some(row=>row.operationKey==='rag.evidence.verification')).toBe(false);privacy(rows);
 });
});
