import { describe, expect, it, vi } from 'vitest';
import { ParallelSemanticContextAdapter } from '../../../src/infrastructure/rag/parallel-semantic-context.adapter';
import type { EmbeddingPlanItem, ParallelEmbeddingIndexPort } from '../../../src/domain/services/parallel-embedding-index.interface';
const hash='a'.repeat(64);
const item=(changes:Partial<EmbeddingPlanItem>={}):EmbeddingPlanItem=>({articleId:'target',sourceHash:hash,status:'READY',chunks:[{index:0,text:'Title\nCurrent body',inputHash:'b'.repeat(64)}],...changes});
function setup(value:EmbeddingPlanItem|undefined=item()){
 const index={id:'namespace',hasReady:vi.fn().mockResolvedValue(true),planBatch:vi.fn().mockResolvedValue({items:value?[value]:[],nextCursor:null}),isCurrent:vi.fn().mockResolvedValue(true),query:vi.fn().mockResolvedValue([]),claim:vi.fn(),complete:vi.fn(),markUncertain:vi.fn()};
 return{index,adapter:new ParallelSemanticContextAdapter(index as ParallelEmbeddingIndexPort)};
}
describe('parallel context adapter readiness and projection',()=>{
 it('delegates global availability without planning, embedding or writing',async()=>{
  const {index,adapter}=setup();expect(await adapter.ready()).toBe(true);expect(index.hasReady).toHaveBeenCalledOnce();expect(index.planBatch).not.toHaveBeenCalled();expect(index.query).not.toHaveBeenCalled();expect(index.claim).not.toHaveBeenCalled();
  index.hasReady.mockResolvedValue(false);expect(await adapter.ready()).toBe(false);
 });
 it.each([['absent',undefined],['foreign',item({articleId:'other'})],['new',item({status:'NEW'})],['in flight',item({status:'IN_FLIGHT'})],['uncertain',item({status:'UNCERTAIN'})],['stale',item({status:'STALE'})],['oversized',item({status:'UNSUPPORTED',chunks:[]})],['ready without chunks',item({chunks:[]})]] as const)('rejects %s target without consulting freshness or global readiness',async(_label,value)=>{
  const {index,adapter}=setup();index.planBatch.mockResolvedValue({items:value?[value]:[],nextCursor:null});
  expect(await adapter.ready('target')).toBe(false);expect(index.planBatch).toHaveBeenCalledWith({limit:1,scope:{articleId:'target'}});expect(index.isCurrent).not.toHaveBeenCalled();expect(index.hasReady).not.toHaveBeenCalled();expect(index.claim).not.toHaveBeenCalled();
 });
 it('requires a current source hash even after a ready target snapshot was read',async()=>{
  const {index,adapter}=setup();expect(await adapter.ready('target')).toBe(true);expect(index.isCurrent).toHaveBeenCalledWith('target',hash);
  index.isCurrent.mockResolvedValue(false);expect(await adapter.ready('target')).toBe(false);expect(index.hasReady).not.toHaveBeenCalled();
 });
 it('propagates a storage failure rather than fabricating readiness',async()=>{
  const {index,adapter}=setup();const failure=Error('Synthetic DB failure');index.planBatch.mockRejectedValue(failure);await expect(adapter.ready('target')).rejects.toBe(failure);expect(index.isCurrent).not.toHaveBeenCalled();
 });
 it('preserves article/topK/dedup scope while exposing only evidence fields',async()=>{
  const {index,adapter}=setup();const vector=[1,0],options={limit:3,articleId:'target',uniqueArticles:true};
  const hit={id:'chunk',articleId:'target',text:'Exact source snapshot',sourceHash:hash,score:0.75,inputHash:'private-extra',metadata:{title:'metadata',internalReasoning:'private'}};
  index.query.mockResolvedValue([hit]);expect(await adapter.retrieve(vector,options)).toEqual([{id:hit.id,articleId:hit.articleId,text:hit.text,sourceHash:hit.sourceHash,score:hit.score}]);expect(index.query).toHaveBeenCalledWith(vector,options);expect(index.query.mock.calls[0][0]).toBe(vector);expect(index.claim).not.toHaveBeenCalled();
 });
 it('delegates post-verification freshness with the original article hash',async()=>{
  const {index,adapter}=setup();expect(await adapter.current('target',hash)).toBe(true);expect(index.isCurrent).toHaveBeenCalledWith('target',hash);index.isCurrent.mockResolvedValue(false);expect(await adapter.current('target',hash)).toBe(false);
 });
});
