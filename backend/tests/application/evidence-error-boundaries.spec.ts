import { describe, expect, it, vi } from 'vitest';
import { AnswerFromEvidenceUseCase } from '../../src/application/use-cases/answer-from-evidence.usecase';
import { Sha256EvidenceFingerprinter } from '../../src/infrastructure/security/sha256-evidence-fingerprinter';
import { EVIDENCE_ANSWER_VERSION, EVIDENCE_SUPPORT_VERSION, type IEvidenceAnswerProvider, type IAnswerSupportVerifier } from '../../src/domain/services/evidence-answer.interface';
const text='El museo dispone de cuarenta plazas por turno.';
const sha256=new Sha256EvidenceFingerprinter();
const input=()=>({question:'Cuantas plazas hay por turno?',sources:[{id:'own-source',text,sourceHash:sha256.fingerprint(text)}]});
function setup(){
 const propose=vi.fn<IEvidenceAnswerProvider['propose']>(async request=>({version:EVIDENCE_ANSWER_VERSION,decision:'answer',answerEvidenceIndex:0,evidence:[{sourceId:request.sources[0].id,sourceHash:request.sources[0].sourceHash,start:0,end:text.length}]}));
 const verify=vi.fn<IAnswerSupportVerifier['verify']>(async request=>({version:EVIDENCE_SUPPORT_VERSION,decision:'supported',requestDigest:request.requestDigest}));
 return{propose,verify};
}
function invalidPrototype(){return new Proxy({}, {getPrototypeOf(){throw new TypeError('Synthetic hostile boundary object');}});}
describe('evidence public execution fails closed when dependency objects cannot be inspected',()=>{
 it('rejects an uninspectable proposal without invoking verification or returning evidence',async()=>{
  const dependencies=setup();dependencies.propose.mockResolvedValue(invalidPrototype());
  const useCase=new AnswerFromEvidenceUseCase({propose:dependencies.propose},{verify:dependencies.verify},sha256);
  const result=await useCase.execute(input());
  expect(result).toEqual({version:EVIDENCE_ANSWER_VERSION,decision:'unavailable',reason:'invalid_proposal'});
  expect(dependencies.propose).toHaveBeenCalledOnce();expect(dependencies.verify).not.toHaveBeenCalled();
  expect(result).not.toHaveProperty('answer');expect(result).not.toHaveProperty('citations');
 });
 it('does not verify or answer if request-digest generation fails after validating the source hash',async()=>{
  const dependencies=setup();
  const fingerprint=vi.fn((value:string):string=>{if(value===text)return sha256.fingerprint(value);throw new TypeError('Synthetic request-digest failure');});
  const useCase=new AnswerFromEvidenceUseCase({propose:dependencies.propose},{verify:dependencies.verify},{fingerprint});
  const result=await useCase.execute(input());
  expect(result).toEqual({version:EVIDENCE_ANSWER_VERSION,decision:'unavailable',reason:'fingerprint_unavailable'});
  expect(fingerprint).toHaveBeenCalledTimes(2);expect(fingerprint.mock.calls[0][0]).toBe(text);
  const digestInput=JSON.parse(fingerprint.mock.calls[1][0]);expect(digestInput.originBinding).toEqual([{id:'own-source',sourceHash:sha256.fingerprint(text)}]);
  expect(dependencies.propose).toHaveBeenCalledOnce();expect(dependencies.verify).not.toHaveBeenCalled();expect(result).not.toHaveProperty('answer');
 });
 it('rejects an uninspectable verifier result even after a valid bound evidence proposal',async()=>{
  const dependencies=setup();dependencies.verify.mockResolvedValue(invalidPrototype());
  const useCase=new AnswerFromEvidenceUseCase({propose:dependencies.propose},{verify:dependencies.verify},sha256);
  const result=await useCase.execute(input());
  expect(result).toEqual({version:EVIDENCE_ANSWER_VERSION,decision:'unavailable',reason:'invalid_verification'});
  expect(dependencies.propose).toHaveBeenCalledOnce();expect(dependencies.verify).toHaveBeenCalledOnce();
  expect(dependencies.verify.mock.calls[0][0].requestDigest).toMatch(/^[a-f0-9]{64}$/);expect(result).not.toHaveProperty('answer');expect(result).not.toHaveProperty('citations');
 });
});
