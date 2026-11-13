import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { AdminAiUsageController } from '../../src/infrastructure/http/controllers/AdminAiUsageController';
it('returns only dashboard fields through the actual controller, excluding stored payloads and identities', async () => {
  const service = { listRuns: vi.fn().mockResolvedValue({ page: 1, pageSize: 20, total: 1, runs: [{
    id: 'run-id', module: 'MBA', status: 'FAILED', totalTokens: 12,
    userId: 'private@example.invalid', metadataJson: { token: 'SECRET' },
    errorMessage: 'PROMPT_CONTENT', debugPayloadJson: { response: 'PRIVATE_RESPONSE' },
    endpoint: '/path?secret=PRIVATE_QUERY', requestId: 'private@example.invalid',
    promptVersion: { id: 'prompt-id', promptKey: 'bias', version: 'v1', templateHash: 'hash', template: 'RAW_PROMPT' },
  }] }) };
  const controller = new AdminAiUsageController(service as any);
  const app = express(); app.get('/runs', (req, res, next) => { void controller.getRuns(req, res).catch(next); });
  const res = await request(app).get('/runs');
  expect(res.status).toBe(200);
  expect(res.body.data.runs[0]).toMatchObject({ id: 'run-id', totalTokens: 12, metadataJson: null, userId: null, errorMessage: null });
  const serialized = JSON.stringify(res.body);
  for (const value of ['private@', 'SECRET', 'PROMPT_CONTENT', 'PRIVATE_RESPONSE', 'PRIVATE_QUERY', 'RAW_PROMPT']) expect(serialized).not.toContain(value);
});
