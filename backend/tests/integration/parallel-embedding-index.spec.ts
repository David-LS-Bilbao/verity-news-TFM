import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import guard from '../../../tests/harness/database-guard.cjs';
import { DEFAULT_DESCRIPTOR, ParallelEmbeddingIndex, sourceHash } from '../../src/infrastructure/rag/parallel-embedding-index';
const url = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const ownedArticles: string[] = [], ownedSpaces: string[] = [];
const vector = () => [1,...Array(767).fill(0)];
function store() { const value = new ParallelEmbeddingIndex(prisma,{...DEFAULT_DESCRIPTOR,queryRecipe:'isolated-integration/'+randomUUID()});ownedSpaces.push(value.id);return value; }
async function fixture(extra: Record<string,unknown> = {}) { const id='parallel-fixture-'+randomUUID();ownedArticles.push(id);return prisma.article.create({data:{id,title:'Synthetic article',content:'Stored readable body with local context.',url:'https://fixture.example.invalid/'+id,source:'Synthetic fixture',publishedAt:new Date('2026-11-01'),language:'es',accessStatus:'PUBLIC',...extra} as any}); }
async function index(index:ParallelEmbeddingIndex,id:string) { const item=(await index.planBatch({limit:1,scope:{articleId:id}})).items[0];const claim=await index.claim(item);expect(claim).not.toBeNull();expect(await index.complete(claim!,claim!.chunks.map(vector))).toBe('READY');return claim!; }
beforeAll(async()=>{const rows=await prisma.$queryRawUnsafe<Array<{db:string;owner:string}>>('SELECT current_database() db,current_user owner');expect(rows[0]).toEqual({db:'verity_news_integration_test',owner:'verity_integration'});});
afterEach(async()=>{for(const id of ownedArticles.splice(0))await prisma.article.deleteMany({where:{id}});for(const id of ownedSpaces.splice(0))await prisma.$executeRawUnsafe('DELETE FROM rag_embedding_spaces WHERE id=$1',id);});
afterAll(async()=>{await prisma.$disconnect();});
describe('real disposable parallel embedding index (synthetic vectors, no retrieval quality claim)',()=>{
 it('isolates namespaces, filters before topK and excludes a stale current source',async()=>{
  const one=store(),two=store();const a=await fixture(),b=await fixture({language:'en',publishedAt:new Date('2025-01-01')});
  await index(one,a.id);await index(one,b.id);expect(await one.hasReady()).toBe(true);expect(await two.query(vector(),{limit:10})).toEqual([]);expect(await two.hasReady()).toBe(false);
  expect((await one.query(vector(),{limit:1,language:'es',minDate:new Date('2026-01-01')})).map(hit=>hit.articleId)).toEqual([a.id]);
  expect(await one.query(vector(),{limit:1,articleId:a.id,language:'en'})).toEqual([]);expect(await one.query(vector(),{limit:1,topicId:'unrelated-topic'})).toEqual([]);
  const old=sourceHash(a);expect(await one.isCurrent(a.id,old)).toBe(true);await prisma.article.update({where:{id:a.id},data:{content:'Changed source body'}});
  expect(await one.isCurrent(a.id,old)).toBe(false);expect(await one.query(vector(),{limit:1,articleId:a.id})).toEqual([]);
 });
 it('has one winner in a concurrent claim and never resumes uncertain provider work',async()=>{
  const one=store(),a=await fixture();const item=(await one.planBatch({limit:1,scope:{articleId:a.id}})).items[0];
  const claims=await Promise.all([one.claim(item),one.claim(item)]);expect(claims.filter(Boolean)).toHaveLength(1);
  const claim=claims.find(Boolean)!;await one.markUncertain(claim);expect(await one.claim(item)).toBeNull();
  await prisma.article.update({where:{id:a.id},data:{content:'A newer article body'}});const changed=(await one.planBatch({limit:1,scope:{articleId:a.id}})).items[0];expect(changed.status).toBe('UNCERTAIN');expect(await one.claim(changed)).toBeNull();expect(await one.hasReady()).toBe(false);
 });
 it('revalidates source while in flight and resumes only under its new hash',async()=>{
  const one=store(),a=await fixture();const item=(await one.planBatch({limit:1,scope:{articleId:a.id}})).items[0],claim=(await one.claim(item))!;
  await prisma.article.update({where:{id:a.id},data:{description:'Changed description',content:'Changed text'}});
  expect(await one.complete(claim,claim.chunks.map(vector))).toBe('STALE');expect(await one.query(vector(),{limit:5,articleId:a.id})).toEqual([]);
  const fresh=(await one.planBatch({limit:1,scope:{articleId:a.id}})).items[0];expect(fresh.sourceHash).not.toBe(item.sourceHash);const resumed=(await one.claim(fresh))!;expect(resumed).not.toBeNull();expect(await one.complete(resumed,resumed.chunks.map(vector))).toBe('READY');expect(await one.claim(fresh)).toBeNull();
 });
 it('keeps legacy vectors untouched and refuses a mutated completion atomically',async()=>{
  const one=store(),a=await fixture();await prisma.$executeRawUnsafe('UPDATE articles SET embedding=$1::vector WHERE id=$2','['+vector().join(',')+']',a.id);
  const before=await prisma.$queryRawUnsafe<Array<{embedding:string}>>('SELECT embedding::text FROM articles WHERE id=$1',a.id);
  const item=(await one.planBatch({limit:1,scope:{articleId:a.id}})).items[0],claim=(await one.claim(item))!;
  const forged={...claim,chunks:claim.chunks.map(chunk=>({...chunk,text:'forged body'}))};await expect(one.complete(forged,forged.chunks.map(vector))).rejects.toThrow('snapshot mismatch');
  expect(await one.hasReady()).toBe(false);expect(await one.complete(claim,claim.chunks.map(vector))).toBe('READY');
  expect(await prisma.$queryRawUnsafe('SELECT embedding::text FROM articles WHERE id=$1',a.id)).toEqual(before);
 });
 it('rolls back a partially inserted chunk batch while retaining the durable claim',async()=>{
  const one=store(),a=await fixture({content:'Readable source paragraph. '.repeat(100)});
  const item=(await one.planBatch({limit:1,scope:{articleId:a.id}})).items[0],claim=(await one.claim(item))!;
  expect(claim.chunks.length).toBeGreaterThan(1);
  const name='fixture_rag_'+randomUUID().replace(/-/g,'');
  if(!/^[a-z0-9_]+$/.test(name)||!/^[a-f0-9]{64}$/.test(one.id))throw Error('Invalid fixture identifier');
  try{
   await prisma.$executeRawUnsafe(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.space_id='${one.id}' AND NEW.chunk_index=1 THEN RAISE EXCEPTION 'synthetic chunk persistence failure'; END IF; RETURN NEW; END $$`);
   await prisma.$executeRawUnsafe(`CREATE TRIGGER ${name} BEFORE INSERT ON rag_embedding_chunks FOR EACH ROW EXECUTE FUNCTION ${name}()`);
   await expect(one.complete(claim,claim.chunks.map(vector))).rejects.toThrow();
   const chunks=await prisma.$queryRawUnsafe<Array<{count:bigint}>>('SELECT count(*) count FROM rag_embedding_chunks WHERE space_id=$1 AND article_id=$2',one.id,a.id);expect(Number(chunks[0].count)).toBe(0);
   const jobs=await prisma.$queryRawUnsafe<Array<{state:string}>>('SELECT state FROM rag_embedding_jobs WHERE space_id=$1 AND article_id=$2',one.id,a.id);expect(jobs[0].state).toBe('IN_FLIGHT');expect(await one.hasReady()).toBe(false);
  }finally{await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${name} ON rag_embedding_chunks`);await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${name}()`);}
  expect(await one.complete(claim,claim.chunks.map(vector))).toBe('READY');
 });
 it('deduplicates articles before topK with deterministic chunk ordering',async()=>{
  const one=store(),a=await fixture({content:'Paragraph with real source text. '.repeat(120)}),b=await fixture();await index(one,a.id);await index(one,b.id);
  const results=await one.query(vector(),{limit:2,uniqueArticles:true});expect(new Set(results.map(row=>row.articleId)).size).toBe(2);
  const all=await one.query(vector(),{limit:3,articleId:a.id});expect(all).toHaveLength(3);expect(all.map(row=>Number(row.id.split(':').at(-1)))).toEqual([0,1,2]);
 });
 it('paginates past oversized sources and matches SQL/JS hashes for CRLF and unicode',async()=>{
  const one=store(),a=await fixture({content:'x'.repeat(65000)}),b=await fixture({content:'First paragraph\r\n\r\nUnicode \u00f1 \ud83d\ude80'});
  const first=await one.planBatch({limit:1,scope:{articleId:a.id}});expect(first.items[0].status).toBe('UNSUPPORTED');expect(first.items[0].chunks).toEqual([]);expect(await one.claim(first.items[0])).toBeNull();
  await index(one,b.id);expect((await one.query(vector(),{limit:1,articleId:b.id}))[0].articleId).toBe(b.id);
  const all=await one.planBatch({limit:100});const ids=all.items.map(row=>row.articleId);expect(ids).toContain(a.id);expect(ids).toContain(b.id);
  const sql=await prisma.$queryRawUnsafe<Array<{hash:string}>>('SELECT verity_rag_source_hash(title,content,description,analysis_blocked,access_status::text,language) hash FROM articles WHERE id=$1',b.id);expect(sql[0].hash).toBe(sourceHash(b));
 });
 it('excludes newly restricted ready data without invoking any provider',async()=>{
  const one=store(),a=await fixture();await index(one,a.id);await prisma.article.update({where:{id:a.id},data:{analysisBlocked:true,accessStatus:'RESTRICTED'}});expect(await one.query(vector(),{limit:3,articleId:a.id})).toEqual([]);expect(await one.hasReady()).toBe(false);
 });
});
