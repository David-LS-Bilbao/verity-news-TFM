import { describe, expect, it, vi } from 'vitest';
import { DisabledGeminiClient } from '../../../src/infrastructure/external/disabled-gemini.client';
import type { IGeminiClient } from '../../../src/domain/services/gemini-client.interface';
describe('explicit disabled AI operating mode', () => {
  it('is unavailable without probing a provider and every capability fails closed', async () => {
    const network = vi.fn(); vi.stubGlobal('fetch', network);
    try {
      const client: IGeminiClient = new DisabledGeminiClient();
      expect(await client.isAvailable()).toBe(false);
      const calls = [() => client.generateEmbedding('fixture'), () => client.generateChatResponse('context','question'),
        () => client.generateGeneralResponse('system', []), () => client.discoverRssUrl('fixture'),
        () => client.analyzeArticle({ title:'fixture',content:'fixture',source:'fixture',language:'es' }),
        () => client.chatWithContext({systemContext:'fixture',messages:[]}),
        () => new DisabledGeminiClient().discoverLocalSources()];
      for(const call of calls) await expect(call()).rejects.toMatchObject({ statusCode:503, service:'Gemini' });
      expect(network).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
