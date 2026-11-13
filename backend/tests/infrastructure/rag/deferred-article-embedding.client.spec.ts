import { describe, expect, it, vi } from 'vitest';
import type { IGeminiClient } from '../../../src/domain/services/gemini-client.interface';
import { DeferredArticleEmbeddingClient } from '../../../src/infrastructure/rag/deferred-article-embedding.client';
import { AiDisabledError } from '../../../src/domain/errors/infrastructure.error';
const context = { requestId: 'fixture-request', correlationId: 'fixture-correlation', metadata: { fixture: true } };
const history = [{ role: 'user' as const, content: 'Pregunta ficticia' }];
const analysis = { title: 'Titulo', content: 'Contenido ficticio', source: 'Fuente', language: 'es', observability: context };
const cases = [
 { method: 'analyzeArticle', args: [analysis], value: { summary: 'Resultado editorial ficticio', formatError: false } },
 { method: 'chatWithContext', args: [{ systemContext: 'Contexto', messages: history, observability: context }], value: { message: 'Respuesta ficticia' } },
 { method: 'generateChatResponse', args: ['Contexto', 'Pregunta', context], value: 'Respuesta de contexto' },
 { method: 'generateGeneralResponse', args: ['Sistema', history, context], value: 'Respuesta general' },
 { method: 'discoverRssUrl', args: ['Medio ficticio', context], value: 'https://example.test/rss' },
 { method: 'isAvailable', args: [], value: false },
] as const;
function fixture() {
 const client = { analyzeArticle: vi.fn(), chatWithContext: vi.fn(), generateChatResponse: vi.fn(), generateGeneralResponse: vi.fn(), discoverRssUrl: vi.fn(), isAvailable: vi.fn(), generateEmbedding: vi.fn() };
 return { client, wrapped: new DeferredArticleEmbeddingClient(client as unknown as IGeminiClient) };
}
describe('deferred editorial embedding boundary', () => {
 it.each(cases)('delegates $method exactly once preserving argument identity, receiver and result promise', ({ method, args, value }) => {
  const { client, wrapped } = fixture(), result = Promise.resolve(value); client[method].mockReturnValue(result);
  const call = wrapped[method] as (...args: unknown[]) => unknown;
  expect(call.apply(wrapped, [...args])).toBe(result); expect(client[method]).toHaveBeenCalledOnce(); expect(client[method].mock.contexts[0]).toBe(client);
  expect(client[method].mock.calls[0]).toHaveLength(args.length); args.forEach((arg, index) => expect(client[method].mock.calls[0][index]).toBe(arg));
  expect(client.generateEmbedding).not.toHaveBeenCalled();
 });
 it.each(cases)('propagates $method rejection unchanged without retry or an embedding fallback', async ({ method, args }) => {
  const { client, wrapped } = fixture(), error = new Error('Fixture upstream refusal'), result = Promise.reject(error); client[method].mockReturnValue(result);
  const call = wrapped[method] as (...args: unknown[]) => Promise<unknown>; const returned = call.apply(wrapped, [...args]);
  expect(returned).toBe(result); await expect(returned).rejects.toBe(error); expect(client[method]).toHaveBeenCalledOnce(); expect(client.generateEmbedding).not.toHaveBeenCalled();
 });
 it('keeps a legitimate null RSS discovery result instead of fabricating a URL or indexing it', async () => {
  const { client, wrapped } = fixture(); client.discoverRssUrl.mockResolvedValue(null); expect(await wrapped.discoverRssUrl('Unknown medium', context)).toBeNull(); expect(client.generateEmbedding).not.toHaveBeenCalled();
 });
 it('never even accesses the legacy embedding method regardless of supplied text/context', async () => {
  let accesses = 0; const client = {} as IGeminiClient; Object.defineProperty(client, 'generateEmbedding', { get() { accesses++; throw new Error('Retired model must remain unread'); } });
  const wrapped: IGeminiClient = new DeferredArticleEmbeddingClient(client);
  for (const text of ['', 'Texto ficticio', 'x'.repeat(10000)]) await expect(wrapped.generateEmbedding(text, context)).rejects.toMatchObject({ name: 'AiDisabledError', code: 'AI_DISABLED', statusCode: 503, service: 'ParallelIndexBackfill' });
  expect(accesses).toBe(0); await expect(wrapped.generateEmbedding('fixture')).rejects.toBeInstanceOf(AiDisabledError); expect(accesses).toBe(0);
 });
});
