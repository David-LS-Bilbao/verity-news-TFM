import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createRequireAdmin } from '../../src/infrastructure/http/middleware/require-admin';

function fixture() {
  const verifyIdToken = vi.fn().mockResolvedValue({ uid: 'admin-1', admin: true });
  const getUser = vi.fn().mockResolvedValue({ uid: 'admin-1', disabled: false, customClaims: { admin: true } });
  const getVerifier = vi.fn(() => ({ verifyIdToken, getUser }));
  const operation = vi.fn((_req, res) => res.json({ uid: res.locals.adminActor.uid }));
  const app = express();
  app.post('/operation', createRequireAdmin(getVerifier), operation);
  return { app, verifyIdToken, getUser, getVerifier, operation };
}

describe('MBA privileged identity boundary', () => {
  it.each([undefined, 'Basic token', 'Bearer ', 'Bearer one two'])('rejects missing or malformed identity %s before work', async (header) => {
    const f = fixture();
    const req = request(f.app).post('/operation');
    if (header) req.set('Authorization', header);
    expect((await req).status).toBe(401);
    expect(f.getVerifier).not.toHaveBeenCalled();
    expect(f.operation).not.toHaveBeenCalled();
  });
  it('accepts admin with revocation check and fresh claim, exposing only trusted actor', async () => {
    const f = fixture();
    const res = await request(f.app).post('/operation').set('Authorization', 'Bearer signed-token');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ uid: 'admin-1' });
    expect(f.verifyIdToken).toHaveBeenCalledWith('signed-token', true);
    expect(f.getUser).toHaveBeenCalledWith('admin-1');
    expect(f.operation).toHaveBeenCalledOnce();
  });
  it.each([undefined, false, 'true', 1])('rejects token role %s despite current admin claim', async (admin) => {
    const f = fixture(); f.verifyIdToken.mockResolvedValue({ uid: 'admin-1', admin });
    expect((await request(f.app).post('/operation').set('Authorization', 'Bearer token')).status).toBe(403);
    expect(f.operation).not.toHaveBeenCalled();
  });
  it.each([undefined, false, 'true'])('rejects stale token if fresh admin claim is %s', async (admin) => {
    const f = fixture(); f.getUser.mockResolvedValue({ uid: 'admin-1', disabled: false, customClaims: { admin } });
    expect((await request(f.app).post('/operation').set('Authorization', 'Bearer token')).status).toBe(403);
    expect(f.operation).not.toHaveBeenCalled();
  });
  it.each(['auth/id-token-revoked', 'auth/id-token-expired', 'auth/invalid-id-token', 'auth/user-disabled', 'auth/user-not-found'])('rejects invalid identity %s', async (code) => {
    const f = fixture(); f.verifyIdToken.mockRejectedValue({ code });
    expect((await request(f.app).post('/operation').set('Authorization', 'Bearer token')).status).toBe(401);
    expect(f.getUser).not.toHaveBeenCalled();
    expect(f.operation).not.toHaveBeenCalled();
  });
  it('rejects a disabled current account', async () => {
    const f = fixture(); f.getUser.mockResolvedValue({ uid: 'admin-1', disabled: true, customClaims: { admin: true } });
    expect((await request(f.app).post('/operation').set('Authorization', 'Bearer token')).status).toBe(401);
    expect(f.operation).not.toHaveBeenCalled();
  });
  it.each(['initialization', 'verification', 'fresh-role'])('fails closed on %s outage without leaking details', async (stage) => {
    const f = fixture(); const error = new Error('SENSITIVE_PROVIDER_DETAIL');
    if (stage === 'initialization') f.getVerifier.mockImplementation(() => { throw error; });
    if (stage === 'verification') f.verifyIdToken.mockRejectedValue(error);
    if (stage === 'fresh-role') f.getUser.mockRejectedValue(error);
    const res = await request(f.app).post('/operation').set('Authorization', 'Bearer token');
    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toContain('SENSITIVE');
    expect(f.operation).not.toHaveBeenCalled();
  });
});
