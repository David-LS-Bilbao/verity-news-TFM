import { describe, it, expect, vi } from 'vitest';
import { ParallelEmbeddingBackfillService } from '../../src/application/services/parallel-embedding-backfill.service';
const item = { articleId:'a',sourceHash:'hash',chunks:[{index:0,text:'fixture',inputHash:'chunk'}],status:'NEW' };
const claim = {...item,spaceId:'space',claimId:'claim'};
function setup() {
 const index={id:'space',planBatch:vi.fn().mockResolvedValue({items:[item],nextCursor:null}),claim:vi.fn().mockResolvedValue(claim),complete:vi.fn().mockResolvedValue('READY'),markUncertain:vi.fn().mockResolvedValue(undefined),isCurrent:vi.fn(),query:vi.fn(),hasReady:vi.fn()};
 const provider={embed:vi.fn().mockResolvedValue([1])};return {index,provider,service:new ParallelEmbeddingBackfillService(index,provider)};
}
describe('durable bounded embedding backfill',()=>{
 it('preview has no claims or provider work',async()=>{const x=setup();await x.service.preview({limit:2});expect(x.index.claim).not.toHaveBeenCalled();expect(x.provider.embed).not.toHaveBeenCalled();});
 it('commits completed work before advancing the cursor',async()=>{const x=setup();expect(await x.service.run({limit:1,maxCalls:1})).toMatchObject({calls:1,completed:1,paused:false});expect(x.index.complete).toHaveBeenCalledWith(claim,[[1]]);});
 it('a persisted READY or unknown claim is not reissued after restart',async()=>{const x=setup();x.index.claim.mockResolvedValue(null);expect(await x.service.run({limit:1,maxCalls:1})).toMatchObject({calls:0,skipped:1});expect(x.provider.embed).not.toHaveBeenCalled();});
 it.each(['READY','UNCERTAIN','IN_FLIGHT','UNSUPPORTED'])('advances past %s work even when its chunks exceed the call bound',async status=>{const x=setup();x.index.planBatch.mockResolvedValue({items:[{...item,status,chunks:[...item.chunks,...item.chunks]}, {...item,articleId:'b'}],nextCursor:null});expect(await x.service.run({limit:2,maxCalls:1})).toMatchObject({calls:1,skipped:1,completed:1,paused:false});expect(x.index.claim).toHaveBeenCalledTimes(1);});
 it('never claims an article whose whole chunk set exceeds the remaining call limit',async()=>{const x=setup();x.index.planBatch.mockResolvedValue({items:[{...item,chunks:[...item.chunks,...item.chunks]}],nextCursor:null});expect(await x.service.run({limit:1,maxCalls:1})).toMatchObject({calls:0,paused:true,nextCursor:null});expect(x.index.claim).not.toHaveBeenCalled();});
 it('unknown provider/commit outcomes retain a durable uncertain claim and stop',async()=>{const x=setup();x.provider.embed.mockRejectedValue(Error('transport uncertain'));await expect(x.service.run({limit:1,maxCalls:1})).rejects.toThrow('uncertain outcome');expect(x.index.markUncertain).toHaveBeenCalledWith(claim);expect(x.index.complete).not.toHaveBeenCalled();expect(x.provider.embed).toHaveBeenCalledTimes(1);});
 it('refuses a claimed chunk set larger than its reviewed plan before provider dispatch',async()=>{const x=setup();const expanded={...claim,chunks:[...item.chunks,...item.chunks]};x.index.claim.mockResolvedValue(expanded);await expect(x.service.run({limit:1,maxCalls:1})).rejects.toThrow('uncertain outcome');expect(x.provider.embed).not.toHaveBeenCalled();expect(x.index.markUncertain).toHaveBeenCalledWith(expanded);});
 it('stops before a second paid dispatch when a collaborator mutates its in-flight chunks',async()=>{const x=setup();const mutable={...claim,chunks:[...item.chunks]};x.index.claim.mockResolvedValue(mutable);x.provider.embed.mockImplementation(async()=>{mutable.chunks.push(item.chunks[0]);return [1];});await expect(x.service.run({limit:1,maxCalls:1})).rejects.toThrow('uncertain outcome');expect(x.provider.embed).toHaveBeenCalledTimes(1);expect(x.index.complete).not.toHaveBeenCalled();});
 it('content changed during embedding is stale and never reported ready',async()=>{const x=setup();x.index.complete.mockResolvedValue('STALE');expect(await x.service.run({limit:1,maxCalls:1})).toMatchObject({stale:1,completed:0});});
 it.each([0,-1,1.5,129])('rejects invalid call budget %s before database access',async maxCalls=>{const x=setup();await expect(x.service.run({limit:1,maxCalls})).rejects.toThrow();expect(x.index.planBatch).not.toHaveBeenCalled();});
 it('snapshots the approved call bound across asynchronous provider code',async()=>{
  const x=setup(),options={limit:2,maxCalls:1};
  x.index.planBatch.mockResolvedValue({items:[item,{...item,articleId:'b'}],nextCursor:null});
  x.provider.embed.mockImplementation(async()=>{options.maxCalls=128;return [1];});
  expect(await x.service.run(options)).toMatchObject({calls:1,paused:true,nextCursor:'a'});
  expect(x.provider.embed).toHaveBeenCalledTimes(1);
 });

});
