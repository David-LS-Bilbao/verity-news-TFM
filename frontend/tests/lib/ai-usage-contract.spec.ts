// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validAiUsageData } from '@/lib/server/ai-usage-contract';
const overview = () => ({filters:{from:null,to:null},totals:{runs:0,promptTokens:0,completionTokens:0,totalTokens:0,
 estimatedCostMicrosEur:'0',avgLatencyMs:null,tokenizedRuns:0,costedRuns:0,latencyRuns:0},
 byStatus:[],byModule:[],byOperation:[],byProviderModel:[],recentErrors:[]});
describe('runtime source contracts for administrative aggregation',()=>{
 it('accepts unknown metric nulls without coercing them',()=>{expect(validAiUsageData('overview',overview())).toBe(true);});
 it.each([undefined,null,{},[],{totals:{}},{...overview(),byStatus:[{status:'unexpected',runs:1}]},
  {...overview(),totals:{...overview().totals,totalTokens:-1}},
  {...overview(),totals:{...overview().totals,estimatedCostMicrosEur:'not-money'}},
  {...overview(),byModule:[{}]}])('rejects malformed overview data without throwing: %j',value=>{
  expect(validAiUsageData('overview',value)).toBe(false);
 });
 it('validates the endpoint-specific collections rather than trusting a total alone',()=>{
  expect(validAiUsageData('runs',{total:0,runs:[]})).toBe(true);
  expect(validAiUsageData('prompts',{total:0,promptVersions:[]})).toBe(true);
  expect(validAiUsageData('prompts',{total:1,promptVersions:[{}]})).toBe(false);
  expect(validAiUsageData('compare',{filters:{from:null,to:null},byModule:[],byOperation:[],byProvider:[],byModel:[]})).toBe(true);
  expect(validAiUsageData('compare',{filters:{from:null,to:null},byModule:[{module:'verity'}],byOperation:[],byProvider:[],byModel:[]})).toBe(false);
 });
});
