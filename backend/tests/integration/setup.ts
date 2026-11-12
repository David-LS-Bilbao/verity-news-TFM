import { vi } from 'vitest';
import guard from '../../../tests/harness/database-guard.cjs';

// Runs before importing test modules that create Prisma clients.
process.env.DATABASE_URL = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });

// The DB and HTTP layers remain real. Every outbound provider is fail-closed.
vi.mock('../../src/infrastructure/http/middleware/auto-ingest.middleware', () => ({
  createAutoIngestMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../../src/application/use-cases/ingest-news.usecase', () => ({
  IngestNewsUseCase: class {
    execute = vi.fn(async () => ({ success: true, totalFetched: 0, newArticles: 0, duplicates: 0, errors: 0, source: 'integration-fixture', timestamp: new Date('2026-01-01T00:00:00Z') }));
    ingestAll = vi.fn(async () => ({ processed: 0, errors: 0, results: {} }));
  },
}));
vi.mock('../../src/infrastructure/external/gemini.client', () => {
  const blocked = async () => { throw new Error('IA externa no permitida en integración local'); };
  return { GeminiClient: class {
    analyzeArticle = vi.fn(blocked);
    generateEmbedding = vi.fn(blocked);
    generateChatResponse = vi.fn(blocked);
    generateGroundedResponse = vi.fn(blocked);
    discoverLocalSources = vi.fn(blocked);
    isAvailable = vi.fn(async () => false);
  } };
});
vi.mock('../../src/infrastructure/external/jina-reader.client', () => ({
  JinaReaderClient: class {
    scrapeUrl = vi.fn(async () => { throw new Error('Scraping externo no permitido'); });
    isAvailable = vi.fn(async () => false);
  },
}));
vi.mock('../../src/infrastructure/external/metadata-extractor', () => ({
  MetadataExtractor: class {
    extractMetadata = vi.fn(async () => { throw new Error('Metadata externa no permitida'); });
  },
}));
vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('fetch externo no permitido en integración local'); }));
