import { describe, expect, it, vi } from 'vitest';
import { DisabledGeminiClient } from '../../../src/infrastructure/external/disabled-gemini.client';
import { DisabledJinaClient } from '../../../src/infrastructure/external/disabled-jina.client';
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
  it('disables the content reader without a production credential or external request', async () => {
    const network = vi.fn(); vi.stubGlobal('fetch', network);
    try {
      const reader = new DisabledJinaClient();
      expect(await reader.isAvailable()).toBe(false);
      await expect(reader.scrapeUrl('https://example.invalid/fixture')).rejects.toMatchObject({ statusCode: 503, service: 'JinaReader', code: 'AI_DISABLED' });
      expect(network).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

});
