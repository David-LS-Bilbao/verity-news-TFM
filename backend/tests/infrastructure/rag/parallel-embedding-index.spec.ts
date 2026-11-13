import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DESCRIPTOR, ParallelEmbeddingIndex, descriptorId, eligible, resolveInput, sourceHash, vectorLiteral, type ArticleSnapshot } from '../../../src/infrastructure/rag/parallel-embedding-index';
const article = (extra: Partial<ArticleSnapshot> = {}): ArticleSnapshot => ({ id:'a',title:'Fixture',content:'Texto real con contexto.',description:null,analysisBlocked:false,accessStatus:'PUBLIC',language:'es',source:'Fixture',publishedAt:new Date('2026-11-01'),topicId:null,...extra });
const vector = () => [1,...Array(767).fill(0)];
function fake(rows: (sql: string, values: unknown[]) => unknown = () => []) {
 const sql = { $queryRawUnsafe:vi.fn(async (query:string,...values:unknown[]) => rows(query,values)), $executeRawUnsafe:vi.fn(async()=>1) };
 const prisma = { ...sql, $transaction:vi.fn(async (action: (tx:typeof sql)=>unknown)=>action(sql)) };
 return { prisma, sql, store:new ParallelEmbeddingIndex(prisma as any) };
}
describe('parallel embedding snapshot contracts',()=>{
 it('hashes a complete immutable descriptor and rejects a foreign source profile',()=>{
  expect(descriptorId({...DEFAULT_DESCRIPTOR})).toBe(descriptorId(DEFAULT_DESCRIPTOR));
  expect(descriptorId({...DEFAULT_DESCRIPTOR,queryRecipe:'different/v1'})).not.toBe(descriptorId(DEFAULT_DESCRIPTOR));
  expect(()=>descriptorId({...DEFAULT_DESCRIPTOR,sourceProfileId:'other'} as any)).toThrow();
  expect(()=>descriptorId({...DEFAULT_DESCRIPTOR,dimension:1536} as any)).toThrow();
 });
 it('bounds UTF8 including title and never splits codepoints or includes generated analysis',()=>{
  const result=resolveInput({...article({title:'\u00f1'.repeat(180),content:('\ud83d\ude80 texto\n\n').repeat(200)}),summary:'PRIVATE SUMMARY',internalReasoning:'PRIVATE REASONING'} as any);
  expect(result.chunks.length).toBeGreaterThan(1);
  for(const chunk of result.chunks){expect(Buffer.byteLength(chunk.text,'utf8')).toBeLessThanOrEqual(1000);expect(Buffer.from(chunk.text,'utf8').toString('utf8')).toBe(chunk.text);expect(chunk.text).not.toContain('PRIVATE');expect(chunk.inputHash).toMatch(/^[a-f0-9]{64}$/);}
  expect(result.chunks[0].text.split('\n')[0]).toHaveLength(100);
 });
 it('rejects rather than truncates sources exceeding 64 chunks',()=>{const result=resolveInput(article({content:'x'.repeat(1000*65)}));expect(result.unsupported).toBe(true);expect(result.chunks).toEqual([]);});
 it('hashes current source only and falls back from empty content to description',()=>{
  const original=article(),initial=sourceHash(original);
  for(const change of [{title:'changed'},{content:'changed'},{language:'en'},{analysisBlocked:true},{accessStatus:'RESTRICTED'}])expect(sourceHash({...original,...change})).not.toBe(initial);
  expect(sourceHash({...original,summary:'AI',updatedAt:new Date()} as any)).toBe(initial);
  expect(resolveInput(article({content:'',description:'Body fallback'})).chunks[0].text).toContain('Body fallback');
 });
 it.each([{analysisBlocked:true},{accessStatus:'PAYWALLED'},{accessStatus:'RESTRICTED'},{content:'   ',description:'ignored'},{content:null,description:null}])('does not plan inaccessible or empty source %j',change=>{expect(eligible(article(change))).toBe(false);expect(resolveInput(article(change)).chunks).toEqual([]);});
 it.each([[...Array(768).fill(0)], [NaN,...Array(767).fill(0)], [Infinity,...Array(767).fill(0)], [1e99,...Array(767).fill(0)], [1,2]])('rejects invalid vectors before SQL',async value=>{expect(()=>vectorLiteral(value)).toThrow();const x=fake();await expect(x.store.query(value,{limit:1})).rejects.toThrow();expect(x.prisma.$queryRawUnsafe).not.toHaveBeenCalled();expect(x.prisma.$transaction).not.toHaveBeenCalled();});
});
describe('parallel index SQL and state transitions',()=>{
 it('has inert constructor and parameterized bounded cursor preview',async()=>{
  const x=fake(()=>[article({id:'a',content:'x'.repeat(65000)}),article({id:'b'}),article({id:'c'})]);
  expect(x.sql.$executeRawUnsafe).not.toHaveBeenCalled();const result=await x.store.planBatch({limit:2,afterArticleId:'unsafe;DROP',scope:{language:'es'}});
  expect(result.items.map(item=>item.articleId)).toEqual(['a','b']);expect(result.items[0].status).toBe('UNSUPPORTED');expect(result.nextCursor).toBe('b');
  const [sql,...params]=x.prisma.$queryRawUnsafe.mock.calls[0];expect(sql).not.toContain('DROP');expect(params).toContain('unsafe;DROP');expect(params.at(-1)).toBe(3);expect(x.sql.$executeRawUnsafe).not.toHaveBeenCalled();
 });
 it('filters freshness and scope before article ranking and topK',async()=>{
  const x=fake();await x.store.query(vector(),{limit:5,articleId:'a',language:'es',topicId:'t',minDate:new Date('2026-01-01'),uniqueArticles:true});
  const [sql,...params]=x.prisma.$queryRawUnsafe.mock.calls[0];expect(sql).toContain('AS MATERIALIZED');expect(sql).toContain('verity_rag_source_hash');expect(sql.indexOf('a.language=')).toBeLessThan(sql.indexOf('row_number()'));expect(sql).toContain('WHERE article_rank=1');expect(sql).toContain('article_id,chunk_index LIMIT');expect(params).toContain('es');
 });
 it.each(['IN_FLIGHT','UNCERTAIN','READY'])('does not reclaim a %s snapshot',async state=>{
  const source=article(),resolved=resolveInput(source);const x=fake(sql=>sql.includes('SELECT descriptor')?[{descriptor:DEFAULT_DESCRIPTOR}]:sql.includes('FROM articles')?[source]:[{state,source_hash:resolved.sourceHash}]);
  expect(await x.store.claim({articleId:'a',...resolved,status:state})).toBeNull();expect(x.sql.$executeRawUnsafe.mock.calls.some(([sql])=>sql.includes('INSERT INTO rag_embedding_jobs'))).toBe(false);
 });
 it('claims the locked DB snapshot without trusting caller chunks',async()=>{
  const source=article(),resolved=resolveInput(source);const x=fake(sql=>sql.includes('SELECT descriptor')?[{descriptor:DEFAULT_DESCRIPTOR}]:sql.includes('FROM articles')?[source]:[]);
  const claim=await x.store.claim({articleId:'a',...resolved,chunks:[{index:0,text:'forged',inputHash:'bad'}],status:'NEW'});
  expect(claim?.chunks).toEqual(resolved.chunks);expect(x.sql.$executeRawUnsafe.mock.calls.some(([sql])=>sql.includes("'IN_FLIGHT'"))).toBe(true);
 });
 it('marks changed in-flight source stale without publishing vectors',async()=>{
  const resolved=resolveInput(article()),claim={articleId:'a',...resolved,spaceId:descriptorId(DEFAULT_DESCRIPTOR),claimId:'00000000-0000-4000-8000-000000000001',status:'IN_FLIGHT'};
  const x=fake(sql=>sql.includes('FROM articles')?[article({content:'New body'})]:[{claim_id:claim.claimId,source_hash:resolved.sourceHash,state:'IN_FLIGHT'}]);
  expect(await x.store.complete(claim,[vector()])).toBe('STALE');expect(x.sql.$executeRawUnsafe.mock.calls.some(([sql])=>sql.includes('INSERT INTO rag_embedding_chunks'))).toBe(false);
 });
 it('validates completion vectors before transaction',async()=>{
  const x=fake();await expect(x.store.complete({articleId:'a',sourceHash:'x',spaceId:x.store.id,claimId:'x',status:'IN_FLIGHT',chunks:[{index:0,text:'x',inputHash:'x'}]},[Array(768).fill(0)])).rejects.toThrow();expect(x.prisma.$transaction).not.toHaveBeenCalled();
 });
 it('checks readiness and current hash without registering a namespace',async()=>{const x=fake(sql=>sql.includes('AS ready')?[{ready:true}]:[{current:true}]);expect(await x.store.hasReady()).toBe(true);expect(await x.store.isCurrent('a','a'.repeat(64))).toBe(true);expect(x.sql.$executeRawUnsafe).not.toHaveBeenCalled();});
});
