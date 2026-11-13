/** Optional paid-vector replay only. Default CI skips; this file never dispatches model requests. */
import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import guard from '../../../tests/harness/database-guard.cjs';
import { DEFAULT_DESCRIPTOR, ParallelEmbeddingIndex, descriptorId, sourceHash, type ArticleSnapshot, type SpaceDescriptor } from '../../src/infrastructure/rag/parallel-embedding-index';
import { ParallelEmbeddingBackfillService } from '../../src/application/services/parallel-embedding-backfill.service';
import type { EmbeddingChunk, ParallelEmbeddingIndexPort } from '../../src/domain/services/parallel-embedding-index.interface';
const ROOT=path.resolve(__dirname,'../../..');
const approved=process.env.VERITY_QUALIFICATION_REPLAY_V2;
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
function requireCondition(value:unknown,message:string):asserts value { if(!value)throw Error(message); }
function safeArtifact(directory:string,name:'plan'|'ledger'|'result',maximum:number):unknown {
 const file=path.join(directory,name+'.json'),before=fs.lstatSync(file);
 requireCondition(before.isFile()&&!before.isSymbolicLink()&&before.size>0&&before.size<=maximum,'Unsafe replay artifact');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
 try{const opened=fs.fstatSync(fd);requireCondition(opened.isFile()&&opened.ino===before.ino&&opened.dev===before.dev&&opened.size===before.size,'Replay artifact changed during open');const raw=fs.readFileSync(fd,'utf8');requireCondition(Buffer.byteLength(raw,'utf8')<=maximum,'Replay artifact exceeds bound');return JSON.parse(raw);}finally{fs.closeSync(fd);}
}
interface Task {key:string;kind:'document'|'query';text:string;namespace:string;requestHash:string;body:unknown;articleId?:string;queryId?:string;}
interface SavedVector {key:string;namespace:string;requestHash:string;vector:number[];}
interface Materialized {namespace:string;descriptor:SpaceDescriptor;articles:Array<ArticleSnapshot&{split:string}>;chunks:Array<EmbeddingChunk&{key:string;articleId:string;sourceHash:string}>;queries:Array<{id:string;text:string;articleId:string;split:string}>;labels:Array<{queryId:string;answerable:boolean}>;}
interface ContextCase {queryId:string;articleId:string;hits:Array<{id:string;articleId:string;chunkIndex:number;score:number}>;articleIds:string[];}
interface ReplayContext {materialize():Materialized;buildRequests(input:Materialized):Task[];buildContexts(input:Materialized,vectors:SavedVector[],options:{split:string;mode:string}):{cases:ContextCase[]};}

it.skipIf(!approved)('replays only the approved successful fresh qualification vectors through real SQL without repeating AI',async()=>{
 requireCondition(typeof approved==='string'&&/^[a-f0-9]{64}$/.test(approved),'Explicit qualification plan hash required');
 const parts=['tmp','phase3','rag-qualification-v2',approved];let directory=ROOT;
 for(const part of parts){directory=path.join(directory,part);const stat=fs.lstatSync(directory);requireCondition(stat.isDirectory()&&!stat.isSymbolicLink(),'Unsafe replay directory');}
 const plan=safeArtifact(directory,'plan',2*1024*1024) as Record<string,unknown>;
 const ledger=safeArtifact(directory,'ledger',16*1024*1024) as {version:string;planHash:string;vectors:SavedVector[];attempts:Array<{kind:string;requestHash:string;reservationMicrosEUR:number;status:string;httpStatus:number}>};
 const result=safeArtifact(directory,'result',2*1024*1024) as {planHash:string;status:string;validationScored:boolean;productionCut:boolean;previousHeldoutReused:boolean};
 const {planHash,...body}=plan;
 requireCondition(planHash===approved&&sha(JSON.stringify(body))===approved&&ledger.planHash===approved&&result.planHash===approved,'Replay plan hashes do not match');
 requireCondition(plan.version==='rag-qualification/v2'&&ledger.version==='rag-qualification-ledger/v2'&&result.status==='passed_limited_synthetic'&&result.validationScored===true&&result.productionCut===false&&result.previousHeldoutReused===false,'Only a completed limited synthetic qualification can be replayed');
 const load=createRequire(__filename);
 const protocol=load(path.join(ROOT,'tools/embedding-eval/qualification-run-v2.cjs')) as {plan():{planHash:string};assertCurrent(value:unknown):void};
 requireCondition(protocol.plan().planHash===approved,'Current source manifest differs from the reviewed plan');protocol.assertCurrent(plan);
 const context=load(path.join(ROOT,'tools/embedding-eval/qualification-context-v2.cjs')) as ReplayContext;
 const m=context.materialize(),tasks=context.buildRequests(m);
 requireCondition(m.articles.length===32&&m.chunks.length===64&&m.queries.length===96&&tasks.length===160,'Qualified fixture inventory mismatch');
 requireCondition(ledger.attempts.length>=tasks.length&&tasks.every((task,i)=>{const a=ledger.attempts[i];return a.kind==='embedding-'+task.kind&&a.requestHash===task.requestHash&&a.reservationMicrosEUR===385&&a.status==='response_received'&&a.httpStatus===200;}),'Paid request ledger differs from saved embedding provenance');
 requireCondition(m.namespace===descriptorId(DEFAULT_DESCRIPTOR)&&descriptorId(m.descriptor)===m.namespace,'Qualification namespace differs from current recipe');
 // buildContexts validates every saved key, namespace, request hash, dimension and L2 norm.
 const reference=new Map<string,ContextCase>();
 for(const split of ['calibration','validation'])for(const mode of ['article-chat','global-search'])for(const row of context.buildContexts(m,ledger.vectors,{split,mode}).cases)reference.set(mode+':'+row.queryId,row);
 requireCondition(reference.size===192,'Qualified retrieval reference is incomplete');
 const byKey=new Map(ledger.vectors.map(row=>[row.key,row]));
 const documents=tasks.filter(task=>task.kind==='document');
 requireCondition(documents.length===64&&new Set(documents.map(task=>task.text)).size===64,'Ambiguous saved document lookup');
 const byText=new Map(documents.map(task=>[task.text,task]));
 for(const task of tasks){const row=byKey.get(task.key);requireCondition(row&&row.requestHash===task.requestHash&&task.requestHash===sha(JSON.stringify(task.body)),'Saved wire request provenance mismatch');}
 const url=guard.requireIntegrationDatabase({module:'verity',env:process.env});
 const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:url})});
 const owned:string[]=[];let spaceExisted=true,registeredOwnSpace=false;
 const marker='qualification-replay:'+approved;
 const fixtureUrl=(id:string)=>'https://qualification-replay.invalid/'+approved+'/'+id;
 try{
  const identity=await prisma.$queryRawUnsafe<Array<{db:string;owner:string}>>('SELECT current_database() db,current_user owner');requireCondition(identity[0]?.db==='verity_news_integration_test'&&identity[0]?.owner==='verity_integration','Disposable database identity mismatch');
  requireCondition(new Set(m.articles.map(article=>article.id)).size===32&&m.articles.every(article=>/^87000000-0000-4000-8000-\d{12}$/.test(article.id)),'Unexpected fixture identities');
  const existing=await prisma.article.count({where:{id:{in:m.articles.map(article=>article.id)}}});requireCondition(existing===0,'Replay refuses existing fixture identities');
  const spaces=await prisma.$queryRawUnsafe<Array<{id:string}>>('SELECT id FROM rag_embedding_spaces WHERE id=$1',m.namespace);spaceExisted=spaces.length>0;
  const jobs=await prisma.$queryRawUnsafe<Array<{count:bigint}>>('SELECT count(*) count FROM rag_embedding_jobs WHERE space_id=$1',m.namespace);requireCondition(Number(jobs[0].count)===0,'Replay namespace already has owned or foreign work');
  for(const article of m.articles){await prisma.article.create({data:{id:article.id,title:article.title,content:article.content,description:article.description,analysisBlocked:article.analysisBlocked,accessStatus:'PUBLIC',language:article.language,source:article.source,publishedAt:new Date(article.publishedAt),topicId:null,url:fixtureUrl(article.id),author:marker}});owned.push(article.id);}
  const index=new ParallelEmbeddingIndex(prisma,DEFAULT_DESCRIPTOR),allowed=new Set(owned);
  const scoped:ParallelEmbeddingIndexPort={id:index.id,planBatch:async options=>{requireCondition(Number.isInteger(options.limit)&&options.limit>=1&&options.limit<=100,'Invalid replay page limit');const selected=[...allowed].sort().filter(id=>options.afterArticleId===undefined||id>options.afterArticleId).slice(0,options.limit+1);const items=[];for(const articleId of selected.slice(0,options.limit)){const page=await index.planBatch({limit:1,scope:{articleId}});requireCondition(page.items.length===1&&page.items[0].articleId===articleId,'Replay fixture disappeared');items.push(page.items[0]);}return{items,nextCursor:selected.length>options.limit?items[items.length-1].articleId:null};},claim:async item=>{requireCondition(allowed.has(item.articleId),'Replay refuses foreign claim');const claim=await index.claim(item);if(claim)registeredOwnSpace=true;return claim;},complete:(claim,vectors)=>index.complete(claim,vectors),markUncertain:claim=>index.markUncertain(claim),hasReady:()=>index.hasReady(),isCurrent:(id,hash)=>index.isCurrent(id,hash),query:(vector,options)=>index.query(vector,options)};
  const requested:string[]=[];
  const provider={async embed(kind:'document'|'query',text:string){requireCondition(kind==='document','Backfill cannot request a query embedding');
   // The reviewed real gateway trims only at the embedding wire boundary; no fuzzy matching.
   const task=byText.get(text.trim());requireCondition(task&&task.kind===kind,'No exact paid document request matches this chunk');const saved=byKey.get(task.key);requireCondition(saved&&saved.namespace===m.namespace&&saved.requestHash===task.requestHash,'Paid vector provenance mismatch');requested.push(task.key);return [...saved.vector];}};
  const backfill=new ParallelEmbeddingBackfillService(scoped,provider),preview=await backfill.preview({limit:100});
  expect(preview.items).toHaveLength(32);expect(requested).toEqual([]);
  for(const item of preview.items){const source=m.articles.find(article=>article.id===item.articleId)!;expect(item.sourceHash).toBe(sourceHash(source));expect(item.chunks).toEqual(m.chunks.filter(chunk=>chunk.articleId===item.articleId).map(({index,text,inputHash})=>({index,text,inputHash})));}
  expect(await backfill.run({limit:100,maxCalls:64})).toMatchObject({calls:64,completed:32,stale:0,paused:false});expect(new Set(requested).size).toBe(64);
  expect(await new ParallelEmbeddingBackfillService(scoped,provider).run({limit:100,maxCalls:1})).toMatchObject({calls:0,completed:0,skipped:32,paused:false});expect(requested).toHaveLength(64);
  let positives=0,hits=0,reciprocal=0;
  for(const query of m.queries){const saved=byKey.get('query:'+query.id);requireCondition(saved,'Missing paid query vector');
   const chat=await index.query(saved.vector,{limit:3,articleId:query.articleId}),expectedChat=reference.get('article-chat:'+query.id)!;
   expect(chat).toHaveLength(2);expect(chat.map(hit=>hit.id)).toEqual(expectedChat.hits.map(hit=>hit.id));expect(chat.every(hit=>hit.articleId===query.articleId)).toBe(true);
   for(let i=0;i<chat.length;i++){expect(Math.abs(chat[i].score-expectedChat.hits[i].score)).toBeLessThanOrEqual(1e-5);expect(chat[i].text).toBe(m.chunks.find(chunk=>chunk.articleId===chat[i].articleId&&chunk.index===expectedChat.hits[i].chunkIndex)!.text);}
   const global=await index.query(saved.vector,{limit:3,uniqueArticles:true}),expectedGlobal=reference.get('global-search:'+query.id)!;
   expect(global.map(hit=>hit.id)).toEqual(expectedGlobal.hits.map(hit=>hit.id));expect(new Set(global.map(hit=>hit.articleId)).size).toBe(3);
   for(let i=0;i<global.length;i++)expect(Math.abs(global[i].score-expectedGlobal.hits[i].score)).toBeLessThanOrEqual(1e-5);
   if(query.split==='validation'&&m.labels.find(label=>label.queryId===query.id)?.answerable){positives++;const rank=global.findIndex(hit=>hit.articleId===query.articleId);if(rank>=0){hits++;reciprocal+=1/(rank+1);}}
  }
  expect(positives).toBe(32);expect(hits/positives).toBeGreaterThanOrEqual(0.90);expect(reciprocal/positives).toBeGreaterThanOrEqual(0.85);
  const legacy=await prisma.$queryRawUnsafe<Array<{id:string}>>('SELECT id FROM articles WHERE id=ANY($1::text[]) AND embedding IS NOT NULL',owned);expect(legacy).toEqual([]);expect(requested).toHaveLength(64);
 }finally{
  for(const id of owned)await prisma.article.deleteMany({where:{id,url:fixtureUrl(id),author:marker}});
  if(!spaceExisted&&registeredOwnSpace)await prisma.$executeRawUnsafe('DELETE FROM rag_embedding_spaces WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM rag_embedding_jobs WHERE space_id=$1)',m.namespace);
  await prisma.$disconnect();
 }
},120000);
