import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { SemanticEvidenceService, DisabledSemanticRetrieval } from '../../src/application/services/semantic-evidence.service';
import { AnswerFromEvidenceUseCase } from '../../src/application/use-cases/answer-from-evidence.usecase';
const text='El museo dispone de cuarenta plazas por turno.';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function setup() {
 const hit={id:'chunk-1',articleId:'article-a',text,sourceHash:'fresh',score:0.9};
 const store={ready:vi.fn().mockResolvedValue(true),retrieve:vi.fn().mockResolvedValue([hit]),current:vi.fn().mockResolvedValue(true)};
 const embeddings={embed:vi.fn().mockResolvedValue([1])};
 const propose=vi.fn().mockImplementation(async r=>({version:'evidence-answer/v1',decision:'answer',answerEvidenceIndex:0,evidence:[{sourceId:r.sources[0].id,sourceHash:r.sources[0].sourceHash,start:0,end:text.length}]}));
 const verify=vi.fn().mockImplementation(async r=>({version:'evidence-support/v1',decision:'supported',requestDigest:r.requestDigest}));
 const answers=new AnswerFromEvidenceUseCase({propose},{verify},{fingerprint:hash});
 return {store,embeddings,propose,verify,service:new SemanticEvidenceService(store,embeddings,answers)};
}
const request={articleId:'article-a',title:'Museo',url:'https://example.invalid/museo',question:'Cuantas plazas hay?'};
describe('parallel semantic retrieval composes with strict evidence',()=>{
 it('does not pay for a query before a namespace contains readable fresh data',async()=>{const x=setup();x.store.ready.mockResolvedValue(false);await expect(x.service.searchIds('museo',10)).rejects.toMatchObject({statusCode:503});expect(x.embeddings.embed).not.toHaveBeenCalled();});
 it.each(['', 'a','x'.repeat(1001)])('bounds query bytes before provider work',async query=>{const x=setup();await expect(x.service.searchIds(query,10)).rejects.toThrow();expect(x.embeddings.embed).not.toHaveBeenCalled();});
 it.each([0,51,1.5])('rejects limit %s before querying',async limit=>{const x=setup();await expect(x.service.searchIds('museo',limit)).rejects.toThrow();expect(x.embeddings.embed).not.toHaveBeenCalled();});
 it('requests unique articles before topK and excludes data changed after retrieval',async()=>{const x=setup();x.store.current.mockResolvedValue(false);expect(await x.service.searchIds('museo',2)).toEqual([]);expect(x.store.retrieve).toHaveBeenCalledWith([1],{limit:2,uniqueArticles:true});});
 it('answers only from literal verified evidence and attributes the original article',async()=>{const x=setup();expect(await x.service.answerArticle(request)).toBe(text+'\n\nFuente: Museo (https://example.invalid/museo)');expect(x.store.retrieve).toHaveBeenCalledWith([1],{limit:3,articleId:'article-a'});expect(x.propose).toHaveBeenCalledOnce();expect(x.verify).toHaveBeenCalledOnce();});
 it('does not generate for absent context or cross-article results',async()=>{const x=setup();x.store.retrieve.mockResolvedValue([]);await expect(x.service.answerArticle(request)).rejects.toMatchObject({statusCode:503});expect(x.propose).not.toHaveBeenCalled();x.store.retrieve.mockResolvedValue([{id:'bad',articleId:'other',text,sourceHash:'f',score:1}]);await expect(x.service.answerArticle(request)).rejects.toMatchObject({statusCode:503});expect(x.propose).not.toHaveBeenCalled();});
 it('a negative verifier abstains without an unrestricted generation fallback',async()=>{const x=setup();x.verify.mockImplementation(async r=>({version:'evidence-support/v1',decision:'not_supported',requestDigest:r.requestDigest}));await expect(x.service.answerArticle(request)).rejects.toMatchObject({errorCode:'LOW_RELEVANCE'});expect(x.propose).toHaveBeenCalledOnce();});
 it('unknown provider state and late content changes fail closed',async()=>{const x=setup();x.propose.mockRejectedValue(Error('unknown provider state'));await expect(x.service.answerArticle(request)).rejects.toMatchObject({statusCode:503});const y=setup();y.store.current.mockResolvedValue(false);await expect(y.service.answerArticle(request)).rejects.toMatchObject({statusCode:503});});
 it('does not turn an unsafe source URI into an attributed link',async()=>{const x=setup();expect(await x.service.answerArticle({...request,url:'javascript:alert(1)'})).toBe(text+'\n\nFuente: Museo');});
 it('default disabled mode is explicit rather than a fabricated search or answer',async()=>{const x=new DisabledSemanticRetrieval();await expect(x.searchIds()).rejects.toMatchObject({code:'AI_DISABLED'});await expect(x.answerArticle()).rejects.toMatchObject({statusCode:503});});
});
