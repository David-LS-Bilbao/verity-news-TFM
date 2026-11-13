import { describe, expect, it, vi } from 'vitest';
import { PrismaArticleRepository } from '../../src/infrastructure/database/PrismaArticleRepository';
import { AnalyzeFeedBiasUseCase } from '../../src/application/use-cases/bias-analysis/AnalyzeFeedBiasUseCase';
import { ClassifyPoliticalFeedUseCase } from '../../src/application/use-cases/classification/ClassifyPoliticalFeedUseCase';
function dataset(work:'classification'|'bias') {
 const rows=Array.from({length:501},(_,index)=>({id:index===500?'old-pending':'completed-'+index,feedId:'feed',title:'Synthetic',publishedAt:new Date(2000000000000-index*1000),isPolitical:true,classificationStatus:work==='classification'&&index===500?'PENDING':'COMPLETED',classifiedAt:work==='classification'&&index===500?null:new Date('2020-01-01'),biasAnalysis:work==='bias'&&index===500?null:{status:'COMPLETED',analyzedAt:new Date('2020-01-01')}}));
 const findMany=vi.fn(async({where,take,orderBy}:any)=>rows.filter(row=>{
  if(where.classificationStatus?.not==='COMPLETED'&&row.classificationStatus==='COMPLETED')return false;
  if(where.OR&&row.biasAnalysis?.status==='COMPLETED')return false;
  if(where.isPolitical!==undefined&&row.isPolitical!==where.isPolitical)return false;
  return true;
 }).sort((a,b)=>{
  if(!Array.isArray(orderBy))return b.publishedAt.getTime()-a.publishedAt.getTime();
  const time=(row:any)=>{const value=work==='classification'?row.classifiedAt:row.biasAnalysis?.analyzedAt;return value?value.getTime():-Infinity;};
  const av=time(a),bv=time(b);return av===bv?a.id.localeCompare(b.id):av<bv?-1:1;
 }).slice(0,take));
 return{repository:new PrismaArticleRepository({article:{findMany}} as any),findMany,rows};
}
describe('bounded MBA batches select pending work before take',()=>{
 it('classification reaches an older pending article beyond 500 completed ones',async()=>{
  const x=dataset('classification'),execute=vi.fn(async(id:string)=>{const row=x.rows.find(r=>r.id===id)!;row.classificationStatus='COMPLETED';return row;});
  const result=await new ClassifyPoliticalFeedUseCase(x.repository,{execute} as any).execute('feed');
  expect(execute).toHaveBeenCalledTimes(1);expect(execute).toHaveBeenCalledWith('old-pending');expect(result.totalProcessed).toBe(1);
  expect(x.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({feedId:'feed',classificationStatus:{not:'COMPLETED'}}),take:500}));
  await new ClassifyPoliticalFeedUseCase(x.repository,{execute} as any).execute('feed');expect(execute).toHaveBeenCalledTimes(1);
 });
 it('bias analysis reaches old pending work without repeatedly visiting 500 completed analyses',async()=>{
  const x=dataset('bias'),execute=vi.fn(async(id:string)=>{x.rows.find(row=>row.id===id)!.biasAnalysis={status:'COMPLETED',analyzedAt:new Date()};return {analysis:{status:'COMPLETED'},reusedExisting:id!=='old-pending'};});
  const result=await new AnalyzeFeedBiasUseCase(x.repository,{execute} as any).execute('feed');
  expect(execute).toHaveBeenCalledTimes(1);expect(execute.mock.calls[0][0]).toBe('old-pending');expect(result.analyzedNow).toBe(1);
  expect(x.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({feedId:'feed',isPolitical:true,OR:expect.any(Array)}),take:500}));
  await new AnalyzeFeedBiasUseCase(x.repository,{execute} as any).execute('feed');expect(execute).toHaveBeenCalledTimes(1);
 });
 it.each(['classification','bias'] as const)('prioritizes never-attempted work and rotates failed retries without exceeding 500: %s',async(work)=>{
  const x=dataset(work);for(const row of x.rows){row.classificationStatus='FAILED';row.biasAnalysis={status:'FAILED',analyzedAt:new Date('2020-01-01')};}
  const fresh=x.rows.find(row=>row.id==='old-pending')!;fresh.classifiedAt=null;fresh.biasAnalysis=null;
  const ids:string[]=[];
  const execute=vi.fn(async(id:string)=>{ids.push(id);const row=x.rows.find(item=>item.id===id)!;row.classifiedAt=new Date('2026-01-01');row.biasAnalysis={status:'FAILED',analyzedAt:new Date('2026-01-01')};return work==='classification'?{...row,classificationStatus:'FAILED',isPolitical:null}:{analysis:{status:'FAILED'},reusedExisting:false};});
  const useCase=work==='classification'?new ClassifyPoliticalFeedUseCase(x.repository,{execute} as any):new AnalyzeFeedBiasUseCase(x.repository,{execute} as any);
  await useCase.execute('feed');expect(ids).toHaveLength(500);expect(ids[0]).toBe('old-pending');
  const remaining=x.rows.find(row=>!ids.includes(row.id))!.id;
  await useCase.execute('feed');expect(ids).toHaveLength(1000);expect(ids[500]).toBe(remaining);
 });
 it('ordinary reader calls keep their original unfiltered selection',async()=>{
  const x=dataset('classification');await x.repository.findByFeedId('feed',50,false);
  expect(x.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{feedId:'feed',isPolitical:false},take:50}));
 });
});
