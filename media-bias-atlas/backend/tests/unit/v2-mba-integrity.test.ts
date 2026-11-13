import { describe, expect, it, vi } from 'vitest';
import { AnalyzeArticleBiasUseCase } from '../../src/application/use-cases/bias-analysis/AnalyzeArticleBiasUseCase';
import { ArticleBiasJsonParser } from '../../src/application/parsers/ArticleBiasJsonParser';
import { BiasAnalysisStatus } from '../../src/domain/entities/ArticleBiasAnalysis';

function fixture(rawText = '{"ideologyLabel":"CENTER","confidence":0.8,"summary":"Synthetic summary","reasoningShort":"Synthetic reason"}') {
 const article = { id:'article-v2', feedId:'feed-v2', title:'Synthetic title', url:'https://example.invalid/a', publishedAt:new Date('2026-01-01T00:00:00Z'), isPolitical:true };
 let stored: any = null; const statuses: string[] = [];
 const repository = { findByArticleId:vi.fn(async()=>stored), upsertByArticleId:vi.fn(async(data:any)=>{statuses.push(data.status);stored={id:'analysis-v2',createdAt:new Date(),updatedAt:new Date(),...data};return stored;}) };
 const provider = {providerName:'fixture',modelName:'fixture-model',getPromptDescriptors:()=>({relatedPrompts:[]}),analyzeArticle:vi.fn(async()=>({provider:'fixture',model:'fixture-model',rawText}))};
 const telemetry = {startRun:vi.fn(async()=>'run-v2'),completeRun:vi.fn(),failRun:vi.fn()};
 const useCase = new AnalyzeArticleBiasUseCase({findById:async()=>article} as any,repository as any,provider as any,new ArticleBiasJsonParser(),telemetry as any);
 return {useCase,repository,provider,telemetry,statuses};
}
describe('MBA domain result survives observability failure',()=>{
 it.each([false,true])('preserves COMPLETED and reuses it when completeRun rejects, failRun rejects=%s',async(failRunRejects)=>{
  const x=fixture();x.telemetry.completeRun.mockRejectedValue(Error('private telemetry detail'));
  if(failRunRejects)x.telemetry.failRun.mockRejectedValue(Error('private failure detail'));
  const first=await x.useCase.execute('article-v2');
  expect(first.analysis.status).toBe(BiasAnalysisStatus.COMPLETED);
  expect(first.analysis.summary).toBe('Synthetic summary');
  expect(x.statuses).toEqual(['PENDING','COMPLETED']);
  expect(x.telemetry.failRun).not.toHaveBeenCalled();
  const second=await x.useCase.execute('article-v2');
  expect(second.reusedExisting).toBe(true);expect(second.invokedAI).toBe(false);expect(x.provider.analyzeArticle).toHaveBeenCalledTimes(1);
 });
 it('retains a real invalid-response failure even when failRun is unavailable',async()=>{
  const x=fixture('{"invalid":true}');x.telemetry.failRun.mockRejectedValue(Error('private telemetry detail'));
  const result=await x.useCase.execute('article-v2');
  expect(result.analysis.status).toBe(BiasAnalysisStatus.FAILED);
  expect(result.analysis.errorMessage).toContain('Respuesta IA invalida');
  expect(x.provider.analyzeArticle).toHaveBeenCalledTimes(1);expect(x.statuses).toEqual(['PENDING','FAILED']);
 });
 it('retains provider failure when recording failure telemetry also fails',async()=>{
  const x=fixture();x.provider.analyzeArticle.mockRejectedValue(Error('provider unavailable'));x.telemetry.failRun.mockRejectedValue(Error('telemetry unavailable'));
  const result=await x.useCase.execute('article-v2');
  expect(result.analysis.status).toBe(BiasAnalysisStatus.FAILED);expect(result.analysis.errorMessage).toContain('provider unavailable');
  expect(x.provider.analyzeArticle).toHaveBeenCalledTimes(1);expect(x.statuses).toEqual(['PENDING','FAILED']);
 });
});
