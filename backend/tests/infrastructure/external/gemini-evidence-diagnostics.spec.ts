import { describe, expect, it, vi } from 'vitest';
import { GeminiEvidenceAdapter, type EvidenceRejectionDiagnostic, type IEvidenceGenerationTransport } from '../../../src/infrastructure/external/gemini-evidence.adapter';
import { EVIDENCE_ANSWER_VERSION, EVIDENCE_SUPPORT_VERSION, type EvidenceProposalRequest, type EvidenceSupportRequest } from '../../../src/domain/services/evidence-answer.interface';
const text='La decision publica cuesta cuarenta euros.';
const request=(content=text):EvidenceProposalRequest=>({version:EVIDENCE_ANSWER_VERSION,question:'PRIVATE QUESTION',sources:[{id:'PRIVATE_ID',text:content,sourceHash:'a'.repeat(64)}]});
const answer=(quote='cuarenta euros')=>({decision:'answer',answerEvidenceIndex:0,evidence:[{sourceId:'PRIVATE_ID',quote}]});
const support=():EvidenceSupportRequest=>({version:EVIDENCE_SUPPORT_VERSION,proposalVersion:EVIDENCE_ANSWER_VERSION,question:'PRIVATE QUESTION',requestDigest:'b'.repeat(64),sources:request().sources,evidence:[{sourceId:'PRIVATE_ID',sourceHash:'a'.repeat(64),start:0,end:2}],answerEvidenceIndex:0});
function setup(wire:unknown,callback?:(event:EvidenceRejectionDiagnostic)=>void){const events:EvidenceRejectionDiagnostic[]=[];const generate=vi.fn<IEvidenceGenerationTransport['generate']>().mockResolvedValue(wire);const adapter=new GeminiEvidenceAdapter({generate},event=>{events.push(event);callback?.(event);});return{adapter,generate,events};}
describe('enumerated evidence rejection diagnostics',()=>{
 it.each([
  ['shape',{...answer(),unexpected:'PRIVATE EXTRA'},text],
  ['decision',{...answer(),decision:'invented'},text],
  ['decision',{decision:'abstain',reason:'PRIVATE INVALID'},text],
  ['index',{...answer(),answerEvidenceIndex:2},text],
  ['source',{...answer(),evidence:[{sourceId:'PRIVATE FOREIGN',quote:'cuarenta euros'}]},text],
  ['quote_absent',answer('cuarenta plazas'),text],
  ['quote_ambiguous',answer('aa'),'aaa'],
  ['duplicate',{...answer(),evidence:[answer().evidence[0],answer().evidence[0]]},text],
  ['length',answer('x'.repeat(1001)),'x'.repeat(1001)],
  ['length',{...answer(),evidence:[]},text],
  ['length',answer('   '),text],
 ] as const)('reports only proposal/%s for a rejected response',async(reason,wire,content)=>{
  const x=setup(wire);await expect(x.adapter.propose(request(content))).rejects.toThrow('Invalid evidence model response');expect(x.events).toEqual([{stage:'proposal',reason}]);expect(Object.isFrozen(x.events[0])).toBe(true);expect(x.generate).toHaveBeenCalledOnce();expect(JSON.stringify(x.events)).not.toMatch(/PRIVATE|cuarenta|aaaaaa/);
 });
 it.each([{decision:'maybe'},{decision:'supported',answer:'PRIVATE EXTRA'},null])('reports malformed verifier output without exposing the wire value %j',async wire=>{
  const x=setup(wire);await expect(x.adapter.verify(support())).rejects.toThrow('Invalid evidence model response');expect(x.events).toEqual([{stage:'verification',reason:'verifier'}]);expect(x.generate).toHaveBeenCalledOnce();
 });
 it('reports rejected verifier source and index before invoking transport',async()=>{
  const x=setup({decision:'supported'});const valid=support();const missing={...valid,evidence:[{...valid.evidence[0],sourceId:'PRIVATE FOREIGN'}]};await expect(x.adapter.verify(missing)).rejects.toThrow();expect(x.events).toEqual([{stage:'verification',reason:'source'}]);expect(x.generate).not.toHaveBeenCalled();
  const y=setup({decision:'supported'});await expect(y.adapter.verify({...support(),answerEvidenceIndex:2})).rejects.toThrow();expect(y.events).toEqual([{stage:'verification',reason:'index'}]);expect(y.generate).not.toHaveBeenCalled();
 });
 it('keeps rejection behavior identical when the observer itself throws',async()=>{
  const x=setup(answer('absent'),()=>{throw Error('PRIVATE CALLBACK FAILURE');});await expect(x.adapter.propose(request())).rejects.toThrow('Invalid evidence model response');expect(x.events).toEqual([{stage:'proposal',reason:'quote_absent'}]);expect(x.generate).toHaveBeenCalledOnce();
 });
 it('does not report successful proposal, abstention or supported verification as rejections',async()=>{
  const x=setup(answer());await expect(x.adapter.propose(request())).resolves.toMatchObject({decision:'answer'});expect(x.events).toEqual([]);
  const y=setup({decision:'abstain',reason:'insufficient_evidence'});await expect(y.adapter.propose(request())).resolves.toMatchObject({decision:'abstain'});expect(y.events).toEqual([]);
  const z=setup({decision:'supported'});await expect(z.adapter.verify(support())).resolves.toMatchObject({decision:'supported'});expect(z.events).toEqual([]);
 });
 it.each([
  ['accent','El precio es cuarenta euros.','El pr\u00e9cio es cuarenta euros.'],
  ['punctuation','cuarenta euros!','cuarenta euros.'],
  ['whitespace','cuarenta euros','cuarenta  euros'],
  ['unicode-normalization','caf\u00e9','cafe\u0301'],
 ] as const)('preserves literal matching fragility for %s rather than repairing a quote',async(_kind,quote,source)=>{
  const x=setup(answer(quote));await expect(x.adapter.propose(request(source))).rejects.toThrow('Invalid evidence model response');expect(x.events).toEqual([{stage:'proposal',reason:'quote_absent'}]);expect(x.generate).toHaveBeenCalledOnce();
 });
 it('reports an uninspectable model object using enumerated shape only',async()=>{
  const wire=new Proxy({}, {getPrototypeOf(){throw Error('PRIVATE HOSTILE OBJECT');}}),x=setup(wire);await expect(x.adapter.propose(request())).rejects.toThrow();expect(x.events).toEqual([{stage:'proposal',reason:'shape'}]);
 });
});


describe('diagnostic boundaries for rejected evidence entry types and arrays',()=>{
 it.each(['prototype','ownKeys'] as const)('reports shape when the evidence array cannot be inspected at %s',async boundary=>{
  const entries=[answer().evidence[0]];
  const evidence=new Proxy(entries,boundary==='prototype'?{getPrototypeOf(){throw new TypeError('PRIVATE ARRAY INSPECTION');}}:{ownKeys(){throw new TypeError('PRIVATE ARRAY KEYS');}});
  const x=setup({...answer(),evidence});await expect(x.adapter.propose(request())).rejects.toThrow();
  expect(x.events).toEqual([{stage:'proposal',reason:'shape'}]);expect(x.generate).toHaveBeenCalledOnce();expect(JSON.stringify(x.events)).not.toContain('PRIVATE');
 });
 it('reports source for a non-string source ID without attempting quote conversion',async()=>{
  const x=setup({...answer(),evidence:[{sourceId:42,quote:'cuarenta euros'}]});await expect(x.adapter.propose(request())).rejects.toThrow('Invalid evidence model response');
  expect(x.events).toEqual([{stage:'proposal',reason:'source'}]);expect(x.generate).toHaveBeenCalledOnce();
 });
 it('reports shape for a non-string quote without coercing it into source text',async()=>{
  const x=setup({...answer(),evidence:[{sourceId:'PRIVATE_ID',quote:42}]});await expect(x.adapter.propose(request())).rejects.toThrow('Invalid evidence model response');
  expect(x.events).toEqual([{stage:'proposal',reason:'shape'}]);expect(x.generate).toHaveBeenCalledOnce();
 });
});
