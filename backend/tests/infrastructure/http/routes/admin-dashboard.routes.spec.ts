import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createAdminDashboardRoutes } from '../../../../src/infrastructure/http/routes/admin-dashboard.routes';
import { AdminDashboardController } from '../../../../src/infrastructure/http/controllers/admin-dashboard.controller';
import { createRequireAdministrator } from '../../../../src/infrastructure/http/middleware/admin-auth.middleware';
import { AdminDashboardService } from '../../../../src/application/admin/admin-dashboard.service';

const paths = ['/overview', '/users', '/users/reader', '/access-policies', '/sources', '/configuration'];
function fixture(claim: unknown = true) {
  const reads = { overview: vi.fn(async () => ({ success: true, data: {} })), users: vi.fn(async () => ({ success: true, data: {} })), userById: vi.fn(async () => ({ success: true, data: {} })), accessPolicies: vi.fn(() => ({ success: true, data: {} })), sources: vi.fn(() => ({ success: true, data: {} })), configurationRead: vi.fn(() => ({ success: true, data: {} })) };
  const verifyIdToken = vi.fn(async () => ({ uid: 'admin-fixture', admin: claim })), getUser = vi.fn(async () => ({ uid: 'admin-fixture', disabled: false, customClaims: { admin: true } }));
  const app = express(); app.use('/api/admin', createAdminDashboardRoutes(new AdminDashboardController(reads as unknown as AdminDashboardService), createRequireAdministrator({ verifyIdToken, getUser })));
  return { app, reads, verifyIdToken, getUser };
}
describe('admin dashboard routes authorize before reading', () => {
  it.each(paths)('anonymous %s cannot query any administrative source', async path => {
    const f = fixture(), response = await request(f.app).get('/api/admin'+path);
    expect(response.status).toBe(401); for (const read of Object.values(f.reads)) expect(read).not.toHaveBeenCalled(); expect(f.verifyIdToken).not.toHaveBeenCalled();
  });
  it.each([undefined, false, 'true', 1])('ordinary or forged claim %s is denied on every read', async claim => {
    for (const path of paths) { const f = fixture(); f.verifyIdToken.mockResolvedValue({ uid: 'admin-fixture', admin: claim }); const response = await request(f.app).get('/api/admin'+path).set('Authorization','Bearer fixture');
      expect(response.status).toBe(403); for (const read of Object.values(f.reads)) expect(read).not.toHaveBeenCalled(); }
  });
  it('removed current role or unavailable identity never reaches a reader', async () => {
    const f = fixture(); f.getUser.mockResolvedValueOnce({ uid: 'admin-fixture', disabled: false, customClaims: { admin: false } });
    expect((await request(f.app).get('/api/admin/users').set('Authorization','Bearer fixture')).status).toBe(403);
    f.verifyIdToken.mockRejectedValueOnce(Error('secret provider detail')); const response = await request(f.app).get('/api/admin/overview').set('Authorization','Bearer fixture');
    expect(response.status).toBe(503); expect(JSON.stringify(response.body)).not.toContain('secret'); for (const read of Object.values(f.reads)) expect(read).not.toHaveBeenCalled();
  });
  it.each(paths)('verified admin %s can read with no-store and revocation checking', async path => {
    const f = fixture(), response = await request(f.app).get('/api/admin'+path).set('Authorization','Bearer fixture');
    expect(response.status).toBe(200); expect(response.headers['cache-control']).toBe('no-store'); expect(f.verifyIdToken).toHaveBeenCalledWith('fixture',true);
  });
  it.each(['/users?limit=101','/users?limit=-1','/users?limit=1.5','/users?limit=2&limit=3','/users?q=reader@example.invalid','/overview?from=2020-01-01','/configuration?key=SECRET'])('invalid query %s fails before the service', async path => {
    const f = fixture(); const response = await request(f.app).get('/api/admin'+path).set('Authorization','Bearer fixture');
    expect(response.status).toBe(400); for (const read of Object.values(f.reads)) expect(read).not.toHaveBeenCalled();
  });
  it('service failures never echo database or provider details', async () => {
    const f = fixture(); f.reads.users.mockRejectedValue(Error('postgresql://password@private-db'));
    const response = await request(f.app).get('/api/admin/users').set('Authorization','Bearer fixture');
    expect(response.status).toBe(503); expect(response.body.error.code).toBe('DATA_UNAVAILABLE'); expect(JSON.stringify(response.body)).not.toContain('password');
  });
  it.each(['post','patch','delete'] as const)('no %s mutation is registered', async method => {
    const f = fixture(); expect((await request(f.app)[method]('/api/admin/users').set('Authorization','Bearer fixture')).status).toBe(404);
    for (const read of Object.values(f.reads)) expect(read).not.toHaveBeenCalled();
  });
});
