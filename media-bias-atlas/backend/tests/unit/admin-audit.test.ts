import express from 'express';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
const logs = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock('../../src/infrastructure/logger/logger', () => ({ createModuleLogger: () => logs }));
import { auditAdminOperation } from '../../src/infrastructure/http/middleware/admin-audit';
it('audits actor, route, resource and result without input or credentials', async () => {
  const app = express(); app.post('/feeds/:feedId/sync', auditAdminOperation, (_req, res) => {
    res.locals.adminActor = { uid: 'trusted-actor' }; res.sendStatus(429);
  });
  await request(app).post('/feeds/private%40example.invalid/sync?secret=PRIVATE_QUERY').set('Authorization', 'Bearer PRIVATE_TOKEN').send({ url: 'PRIVATE_BODY' });
  expect(logs.info).toHaveBeenCalledWith({ actorUid: 'trusted-actor', operation: 'POST /feeds/:feedId/sync', resourceId: '[invalid identifier]', status: 429, result: 'denied_or_failed' }, 'Administrative operation result');
  expect(JSON.stringify(logs.info.mock.calls)).not.toMatch(/PRIVATE|private@/);
});
