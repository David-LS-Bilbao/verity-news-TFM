/** Real guarded DB/checkpoints; synthetic unit vectors only, never provider/retrieval quality. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import guard from '../../../tests/harness/database-guard.cjs';
import { ParallelEmbeddingBackfillService } from '../../src/application/services/parallel-embedding-backfill.service';
import { DEFAULT_DESCRIPTOR, ParallelEmbeddingIndex } from '../../src/infrastructure/rag/parallel-embedding-index';
import type { ParallelEmbeddingIndexPort } from '../../src/domain/services/parallel-embedding-index.interface';
const url=guard.requireIntegrationDatabase({module:'verity',env:process.env});
const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:url})});
const vector=()=>[1,...Array(767).fill(0)];
const ownedArticles:string[]=[],ownedSpaces:string[]=[];
let prefix:string,language:string,index:ParallelEmbeddingIndex;
function scopedIndex():ParallelEmbeddingIndexPort {
 // Every plan and claim remains real SQL, scoped to this test's own synthetic cohort.
 return{id:index.id,planBatch:options=>index.planBatch({...options,scope:{language}}),claim:item=>{expect(ownedArticles).toContain(item.articleId);return index.claim(item);},complete:(claim,vectors)=>index.complete(claim,vectors),markUncertain:claim=>index.markUncertain(claim),hasReady:()=>index.hasReady(),isCurrent:(id,hash)=>index.isCurrent(id,hash),query:(query,options)=>index.query(query,{...options,language})};
}
async function article(suffix:string,content='Stored readable fixture body.'){const id=prefix+suffix;ownedArticles.push(id);return prisma.article.create({data:{id,title:'Local fixture '+suffix,content,url:'https://fixture.example.invalid/'+id,source:'Synthetic backfill fixture',publishedAt:new Date('2026-11-01'),language,accessStatus:'PUBLIC'}});}
function provider(){return{embed:vi.fn(async(kind:'document'|'query',text:string)=>{expect(kind).toBe('document');expect(text).toContain('Local fixture ');return vector();})};}
async function state(articleId:string){const rows=await prisma.$queryRawUnsafe<Array<{state:string;source_hash:string}>>('SELECT state,source_hash FROM rag_embedding_jobs WHERE space_id=$1 AND article_id=$2',index.id,articleId);return rows[0];}
async function counts(){const rows=await prisma.$queryRawUnsafe<Array<{spaces:bigint;jobs:bigint;chunks:bigint}>>('SELECT (SELECT count(*) FROM rag_embedding_spaces WHERE id=$1) spaces,(SELECT count(*) FROM rag_embedding_jobs WHERE space_id=$1) jobs,(SELECT count(*) FROM rag_embedding_chunks WHERE space_id=$1) chunks',index.id);return Object.fromEntries(Object.entries(rows[0]).map(([key,value])=>[key,Number(value)]));}
async function ready(articleId:string){const item=(await index.planBatch({limit:1,scope:{articleId,language}})).items[0],claim=(await index.claim(item))!;expect(claim).not.toBeNull();expect(await index.complete(claim,claim.chunks.map(vector))).toBe('READY');return claim;}
beforeAll(async()=>{const rows=await prisma.$queryRawUnsafe<Array<{db:string;owner:string}>>('SELECT current_database() db,current_user owner');expect(rows[0]).toEqual({db:'verity_news_integration_test',owner:'verity_integration'});});
beforeEach(()=>{prefix='backfill-'+randomUUID()+'-';language='fixture-'+randomUUID();index=new ParallelEmbeddingIndex(prisma,{...DEFAULT_DESCRIPTOR,queryRecipe:'backfill-integration/'+randomUUID()});ownedSpaces.push(index.id);});
afterEach(async()=>{for(const id of ownedArticles.splice(0))await prisma.article.deleteMany({where:{id}});for(const id of ownedSpaces.splice(0))await prisma.$executeRawUnsafe('DELETE FROM rag_embedding_spaces WHERE id=$1',id);});
afterAll(async()=>{await prisma.$disconnect();});
describe('durable backfill against a new guarded database',()=>{
 it('previews a bounded current snapshot without writes, namespace registration or provider calls',async()=>{
  const a=await article('a'),b=await article('b');const external=provider(),service=new ParallelEmbeddingBackfillService(scopedIndex(),external);
  const before=await counts(),preview=await service.preview({limit:1});expect(preview.items.map(item=>item.articleId)).toEqual([a.id]);expect(preview.nextCursor).toBe(a.id);expect(preview.items[0].chunks[0].text).toContain('Stored readable');expect(await counts()).toEqual(before);expect(before).toEqual({spaces:0,jobs:0,chunks:0});expect(external.embed).not.toHaveBeenCalled();
  expect((await service.preview({limit:1,afterArticleId:preview.nextCursor!})).items.map(item=>item.articleId)).toEqual([b.id]);
 });
 it('commits before advancing the cursor and resumes without replaying READY work after restart',async()=>{
  const a=await article('a'),b=await article('b'),external=provider();
  const first=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:2,maxCalls:1});expect(first).toMatchObject({calls:1,completed:1,paused:true,nextCursor:a.id});expect((await state(a.id)).state).toBe('READY');expect(await state(b.id)).toBeUndefined();
  const second=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:2,maxCalls:1,afterArticleId:first.nextCursor!});expect(second).toMatchObject({calls:1,completed:1,paused:false,nextCursor:null});expect((await state(b.id)).state).toBe('READY');
  const lostCursor=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:2,maxCalls:1});expect(lostCursor).toMatchObject({calls:0,completed:0,skipped:2,paused:false});expect(external.embed).toHaveBeenCalledTimes(2);
 });
 it('skips a READY multi-chunk article before charging the remaining call bound',async()=>{
  const a=await article('a','Source paragraph with full context. '.repeat(100)),b=await article('b');const claim=await ready(a.id);expect(claim.chunks.length).toBeGreaterThan(1);const external=provider();
  const result=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:2,maxCalls:1});expect(result).toMatchObject({calls:1,completed:1,skipped:1,paused:false,nextCursor:null});expect(external.embed).toHaveBeenCalledOnce();expect((await state(b.id)).state).toBe('READY');
 });
 it('retains uncertain transport outcome across a fresh service instance without provider replay',async()=>{
  const a=await article('a'),external=provider();external.embed.mockRejectedValueOnce(Error('Synthetic uncertain transport outcome'));
  await expect(new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:1,maxCalls:1})).rejects.toThrow('uncertain outcome');expect((await state(a.id)).state).toBe('UNCERTAIN');expect(await counts()).toMatchObject({jobs:1,chunks:0});
  const resumed=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:1,maxCalls:1});expect(resumed).toMatchObject({calls:0,completed:0,skipped:1,paused:false});expect(external.embed).toHaveBeenCalledOnce();
 });
 it('does not replay a durable IN_FLIGHT claim left by a crashed process',async()=>{
  const a=await article('a','Multi-chunk crash fixture source. '.repeat(100)),b=await article('b');const item=(await index.planBatch({limit:1,scope:{articleId:a.id}})).items[0];expect((await index.claim(item))!.chunks.length).toBeGreaterThan(1);
  const external=provider(),result=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:2,maxCalls:1});expect(result).toMatchObject({calls:1,completed:1,skipped:1,paused:false});expect((await state(a.id)).state).toBe('IN_FLIGHT');expect((await state(b.id)).state).toBe('READY');expect(external.embed).toHaveBeenCalledOnce();
 });
 it('never publishes source changed during embedding and leaves legacy vectors untouched',async()=>{
  const a=await article('a');await prisma.$executeRawUnsafe('UPDATE articles SET embedding=$1::vector WHERE id=$2','['+vector().join(',')+']',a.id);const before=await prisma.$queryRawUnsafe('SELECT embedding::text FROM articles WHERE id=$1',a.id);
  const external=provider();external.embed.mockImplementationOnce(async()=>{await prisma.article.update({where:{id:a.id},data:{content:'Changed source during provider call'}});return vector();});
  const first=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:1,maxCalls:1});expect(first).toMatchObject({calls:1,completed:0,stale:1,paused:false});const old=(await state(a.id)).source_hash;expect((await state(a.id)).state).toBe('STALE');expect(await index.query(vector(),{articleId:a.id,limit:1})).toEqual([]);expect(await counts()).toMatchObject({chunks:0});
  const second=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:1,maxCalls:1});expect(second).toMatchObject({calls:1,completed:1});expect((await state(a.id)).source_hash).not.toBe(old);expect(await prisma.$queryRawUnsafe('SELECT embedding::text FROM articles WHERE id=$1',a.id)).toEqual(before);expect(external.embed).toHaveBeenCalledTimes(2);
 });
 it('advances past oversized sources without a claim or call and completes the next bounded article',async()=>{
  const a=await article('a','x'.repeat(65000)),b=await article('b'),external=provider();const preview=await new ParallelEmbeddingBackfillService(scopedIndex(),external).preview({limit:2});expect(preview.items[0].status).toBe('UNSUPPORTED');
  const result=await new ParallelEmbeddingBackfillService(scopedIndex(),external).run({limit:2,maxCalls:1});expect(result).toMatchObject({calls:1,completed:1,skipped:1,paused:false});expect(await state(a.id)).toBeUndefined();expect((await state(b.id)).state).toBe('READY');expect(external.embed).toHaveBeenCalledOnce();
 });
});
