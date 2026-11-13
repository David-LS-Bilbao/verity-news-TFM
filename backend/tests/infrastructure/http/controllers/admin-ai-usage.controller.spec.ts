import { describe, expect, it, vi } from 'vitest';
import { AdminAiUsageController } from '../../../../src/infrastructure/http/controllers/admin-ai-usage.controller';

const sensitive = {
  userId: 'private-person@example.test', errorMessage: 'Authorization Bearer fixture-secret',
  endpoint: '/chat?prompt=private-message', entityId: 'private-person@example.test',
  metadataJson: { prompt: 'PRIVATE PROMPT', apiKey: 'fixture-secret', email: 'private-person@example.test' },
  debugPayloadJson: { response: 'PRIVATE RESPONSE' },
};
const safe = { id: 'run-fixture', module: 'verity', operationKey: 'analysis', status: 'FAILED',
  provider: 'fixture', model: 'fixture-model', requestId: 'req-fixture', correlationId: 'correlation-fixture',
  totalTokens: null, estimatedCostMicrosEur: null, errorCode: 'PROVIDER_FAILURE', createdAt: new Date('2026-01-01') };
function response() {
  const json = vi.fn();
  return { json, status: vi.fn().mockReturnValue({ json }) };
}
function expectRedacted(value: unknown) {
  const serialized = JSON.stringify(value);
  for (const text of ['private-person', 'fixture-secret', 'PRIVATE PROMPT', 'PRIVATE RESPONSE', 'private-message']) {
    expect(serialized).not.toContain(text);
  }
}

describe('Administrative observability response privacy', () => {
  it('projects runs and nested prompt references without identities, text, metadata, URLs or future debug fields', async () => {
    const row = { ...safe, ...sensitive, promptVersion: { id: 'prompt-fixture', version: 'v1', ...sensitive } };
    const service = { listRuns: vi.fn().mockResolvedValue({ page: 1, pageSize: 20, total: 1, runs: [row], ...sensitive }) };
    const controller = new AdminAiUsageController(service as any); const res = response();
    await controller.getRuns({ query: {} } as any, res as any);
    const body = res.json.mock.calls[0][0]; expectRedacted(body);
    expect(body.data.runs[0]).toMatchObject({ id: 'run-fixture', userId: null, metadataJson: null, errorMessage: null, totalTokens: null, estimatedCostMicrosEur: null });
    expect(row.metadataJson.prompt).toBe('PRIVATE PROMPT'); // Storage remains unchanged.
  });
  it('redacts recent errors in overview', async () => {
    const service = { getOverview: vi.fn().mockResolvedValue({ filters: {}, totals: { runs: 1 }, byStatus: [], byModule: [], byOperation: [], byProviderModel: [], recentErrors: [{ ...safe, ...sensitive }], ...sensitive }) };
    const controller = new AdminAiUsageController(service as any); const res = response();
    await controller.getOverview({ query: {} } as any, res as any);
    const body = res.json.mock.calls[0][0]; expectRedacted(body);
    expect(body.data.recentErrors[0]).toMatchObject({ id: 'run-fixture', errorCode: null, errorMessage: null });
  });
  it('exposes version metadata without arbitrary prompt payloads', async () => {
    const service = { listPromptVersions: vi.fn().mockResolvedValue({ page: 1, pageSize: 20, total: 1, promptVersions: [{ id: 'prompt-fixture', version: 'v1', templateHash: 'hash-fixture', ...sensitive }], ...sensitive }) };
    const controller = new AdminAiUsageController(service as any); const res = response();
    await controller.getPrompts({ query: {} } as any, res as any);
    const body = res.json.mock.calls[0][0]; expectRedacted(body);
    expect(body.data.promptVersions[0]).toMatchObject({ id: 'prompt-fixture', version: 'v1', templateHash: 'hash-fixture' });
  });
});
