import { describe, expect, it, vi } from 'vitest';
import { SearchNewsUseCase } from '../../src/application/use-cases/search-news.usecase';
import { ChatArticleUseCase } from '../../src/application/use-cases/chat-article.usecase';
import { EntityNotFoundError, LowRelevanceError } from '../../src/domain/errors/domain.error';
import { AiDisabledError, ExternalAPIError } from '../../src/domain/errors/infrastructure.error';
function setup(){
 const a={id:'a',title:'Original title',url:'https://fixture.example.invalid/a'},b={id:'b',title:'Other title',url:'https://fixture.example.invalid/b'};
 const repository={findById:vi.fn().mockResolvedValue(a),findByIds:vi.fn().mockResolvedValue([a,b,{id:'unrequested'}])};
 const semantic={searchIds:vi.fn().mockResolvedValue(['b','missing','a']),answerArticle:vi.fn().mockResolvedValue('Verified exact source quote')};
 const legacy={generateEmbedding:vi.fn(),generateChatResponse:vi.fn(),generateGroundedResponse:vi.fn()};
 const vector={querySimilar:vi.fn(),querySimilarWithDocuments:vi.fn(),query:vi.fn(),isAvailable:vi.fn()};
 for(const mock of [...Object.values(legacy),...Object.values(vector)])mock.mockRejectedValue(Error('Legacy path forbidden'));
 const search=new SearchNewsUseCase(repository as any,legacy as any,vector as any,semantic);
 const chat=new ChatArticleUseCase(repository as any,legacy as any,vector as any,semantic);
 const noLegacy=()=>{for(const mock of [...Object.values(legacy),...Object.values(vector)])expect(mock).not.toHaveBeenCalled();};
 return{a,b,repository,semantic,search,chat,noLegacy};
}
describe('public use cases bind the configured semantic service',()=>{
 it('preserves approved semantic order, drops missing hydration rows and excludes unrequested rows',async()=>{
  const x=setup(),context={requestId:'own-request',userId:'reader'};
  const result=await x.search.execute({query:'public question',limit:3,observabilityContext:context});
  expect(x.semantic.searchIds).toHaveBeenCalledWith('public question',3,context);expect(x.repository.findByIds).toHaveBeenCalledWith(['b','missing','a']);expect(result.results).toEqual([x.b,x.a]);expect(result.totalFound).toBe(2);x.noLegacy();
 });
 it('uses the default bounded search limit in the configured semantic path',async()=>{const x=setup();x.semantic.searchIds.mockResolvedValue([]);expect(await x.search.execute({query:'valid query'})).toMatchObject({results:[],totalFound:0});expect(x.semantic.searchIds).toHaveBeenCalledWith('valid query',10,undefined);x.noLegacy();});
 it.each([new ExternalAPIError('RAG','Synthetic unavailable',503),new AiDisabledError('RAG')])('propagates semantic search failure without attempting legacy recovery %s',async failure=>{
  const x=setup();x.semantic.searchIds.mockRejectedValue(failure);await expect(x.search.execute({query:'valid query'})).rejects.toBe(failure);expect(x.repository.findByIds).not.toHaveBeenCalled();x.noLegacy();
 });
 it('passes only the requested article identity and final user question, not unrestricted conversation history',async()=>{
  const x=setup(),context={requestId:'own-request',userId:'reader'};
  const result=await x.chat.execute({articleId:'a',messages:[{role:'assistant',content:'HISTORY_SENTINEL'},{role:'user',content:'Final question'}],observabilityContext:context});
  expect(x.repository.findById).toHaveBeenCalledWith('a');expect(x.semantic.answerArticle).toHaveBeenCalledWith({articleId:'a',title:x.a.title,url:x.a.url,question:'Final question',context});expect(JSON.stringify(x.semantic.answerArticle.mock.calls)).not.toContain('HISTORY_SENTINEL');expect(result).toEqual({articleId:'a',articleTitle:x.a.title,response:'Verified exact source quote'});x.noLegacy();
 });
 it('does not perform semantic or legacy generation for a missing article',async()=>{const x=setup();x.repository.findById.mockResolvedValue(null);await expect(x.chat.execute({articleId:'missing',messages:[{role:'user',content:'Question'}]})).rejects.toBeInstanceOf(EntityNotFoundError);expect(x.semantic.answerArticle).not.toHaveBeenCalled();x.noLegacy();});
 it.each([new LowRelevanceError('No supported fact'),new ExternalAPIError('RAG','Synthetic unavailable',503),new AiDisabledError('RAG')])('propagates article abstention/disabled/unavailable without general-knowledge fallback %s',async failure=>{
  const x=setup();x.semantic.answerArticle.mockRejectedValue(failure);await expect(x.chat.execute({articleId:'a',messages:[{role:'user',content:'Question'}]})).rejects.toBe(failure);expect(x.semantic.answerArticle).toHaveBeenCalledOnce();x.noLegacy();
 });
});
