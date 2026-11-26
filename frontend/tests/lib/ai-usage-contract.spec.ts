// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validAiUsageData } from '@/lib/server/ai-usage-contract';
import { formatRunIdentifier } from '@/lib/ai-usage';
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

const redactedError = () => ({ id: 'run-fixture', module: 'verity', operationKey: 'article_analysis', status: 'FAILED', provider: 'gemini', model: 'gemini-2.5-flash', requestId: null, correlationId: null, errorCode: null, errorMessage: null, createdAt: '2026-11-14T10:00:00.000Z' });
const redactedRun = () => ({ ...redactedError(), status: 'COMPLETED', endpoint: null, userId: null, entityType: 'article', entityId: null, promptVersionId: null, completedAt: '2026-11-14T10:00:01.000Z', promptTokens: 100, completionTokens: 50, totalTokens: 150, latencyMs: 1000, estimatedCostMicrosEur: '340', promptVersion: null, metadataJson: null });
describe('explicitly redacted administrative identifiers', () => {
 it('accepts nonempty runs and overview errors with explicit null identifiers', () => {
  expect(validAiUsageData('runs', { total: 1, runs: [redactedRun()] })).toBe(true);
  expect(validAiUsageData('overview', { ...overview(), recentErrors: [redactedError()] })).toBe(true);
 });
 it.each(['requestId', 'correlationId'] as const)('retains nullable-string compatibility for %s without inventing identifiers', field => {
  expect(validAiUsageData('runs', { total: 1, runs: [{ ...redactedRun(), [field]: 'legacy-public-id' }] })).toBe(true);
 });
 it.each(['requestId', 'correlationId'] as const)('rejects missing, undefined or incorrectly typed %s in both endpoints', field => {
  for (const value of [undefined, 42, {}, [], true]) {
   expect(validAiUsageData('runs', { total: 1, runs: [{ ...redactedRun(), [field]: value }] })).toBe(false);
   expect(validAiUsageData('overview', { ...overview(), recentErrors: [{ ...redactedError(), [field]: value }] })).toBe(false);
  }
  const run = redactedRun() as Record<string, unknown>, error = redactedError() as Record<string, unknown>;
  delete run[field]; delete error[field];
  expect(validAiUsageData('runs', { total: 1, runs: [run] })).toBe(false);
  expect(validAiUsageData('overview', { ...overview(), recentErrors: [error] })).toBe(false);
 });
 it('still rejects malformed status, metrics and other required fields with redacted identifiers', () => {
  expect(validAiUsageData('runs', { total: 1, runs: [{ ...redactedRun(), status: 'UNKNOWN' }] })).toBe(false);
  expect(validAiUsageData('runs', { total: 1, runs: [{ ...redactedRun(), totalTokens: -1 }] })).toBe(false);
  expect(validAiUsageData('overview', { ...overview(), recentErrors: [{ ...redactedError(), errorCode: undefined }] })).toBe(false);
 });
 it('formats absent identifiers without fabricating a request or exposing a replacement private value', () => {
  expect(formatRunIdentifier({ requestId: null, correlationId: null })).toBe('Sin identificador');
  expect(formatRunIdentifier({ requestId: 'public-request', correlationId: null })).toBe('public-request');
  expect(formatRunIdentifier({ requestId: null, correlationId: 'public-correlation' })).toBe('public-correlation');
 });
});
