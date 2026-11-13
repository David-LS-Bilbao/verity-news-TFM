import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRequireAdministrator } from '../../../../src/infrastructure/http/middleware/admin-auth.middleware';

describe('Firebase administrative authorization', () => {
  const verifyIdToken = vi.fn();
  const getUser = vi.fn();
  const work = vi.fn();
  let app: ReturnType<typeof express>;
  beforeEach(() => {
    vi.resetAllMocks();
    verifyIdToken.mockResolvedValue({ uid: 'admin-fixture', admin: true });
    getUser.mockResolvedValue({ uid: 'admin-fixture', disabled: false, customClaims: { admin: true } });
    app = express();
    app.get('/private', createRequireAdministrator({ verifyIdToken, getUser }), (_req, res) => {
      work(); res.json({ uid: res.locals.adminActor.uid });
    });
  });
  it.each([undefined, 'Basic abc', 'Bearer ', 'Bearer first second'])('rejects absent or malformed identity: %s', async (authorization) => {
    const call = request(app).get('/private');
    if (authorization) call.set('Authorization', authorization);
    expect((await call).status).toBe(401);
    expect(verifyIdToken).not.toHaveBeenCalled(); expect(work).not.toHaveBeenCalled();
  });
  it('fails closed in production with an emulator configured', async () => {
    const oldEnvironment = process.env.NODE_ENV;
    const oldEmulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.NODE_ENV = 'production'; process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
    try {
      const response = await request(app).get('/private').set('Authorization', 'Bearer signed-fixture');
      expect(response.status).toBe(503); expect(response.body.code).toBe('IDENTITY_UNAVAILABLE');
      expect(verifyIdToken).not.toHaveBeenCalled(); expect(work).not.toHaveBeenCalled();
    } finally {
      process.env.NODE_ENV = oldEnvironment;
      if (oldEmulator === undefined) delete process.env.FIREBASE_AUTH_EMULATOR_HOST; else process.env.FIREBASE_AUTH_EMULATOR_HOST = oldEmulator;
    }
  });
  it('checks revocation and the fresh account before private work', async () => {
    const response = await request(app).get('/private').set('Authorization', 'Bearer signed-fixture');
    expect(response.status).toBe(200); expect(response.body).toEqual({ uid: 'admin-fixture' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(verifyIdToken).toHaveBeenCalledWith('signed-fixture', true);
    expect(getUser).toHaveBeenCalledWith('admin-fixture'); expect(work).toHaveBeenCalledOnce();
  });
  it.each(['auth/id-token-revoked', 'auth/id-token-expired', 'auth/invalid-id-token', 'auth/argument-error', 'auth/user-disabled', 'auth/user-not-found'])('rejects identity errors: %s', async (code) => {
    verifyIdToken.mockRejectedValue({ code, message: 'sensitive provider details' });
    const response = await request(app).get('/private').set('Authorization', 'Bearer signed-fixture');
    expect(response.status).toBe(401); expect(JSON.stringify(response.body)).not.toContain('sensitive');
    expect(getUser).not.toHaveBeenCalled(); expect(work).not.toHaveBeenCalled();
  });
  it.each([undefined, false, 'true', 1])('rejects ordinary sessions and nonboolean token claims: %s', async (admin) => {
    verifyIdToken.mockResolvedValue({ uid: 'admin-fixture', admin, subscriptionPlan: 'PREMIUM' });
    expect((await request(app).get('/private').set('Authorization', 'Bearer signed-fixture')).status).toBe(403);
    expect(work).not.toHaveBeenCalled();
  });
  it('rejects a removed role with an unexpired old admin token on the next request', async () => {
    expect((await request(app).get('/private').set('Authorization', 'Bearer old-token')).status).toBe(200);
    getUser.mockResolvedValue({ uid: 'admin-fixture', disabled: false, customClaims: {} });
    expect((await request(app).get('/private').set('Authorization', 'Bearer old-token')).status).toBe(403);
    expect(work).toHaveBeenCalledOnce(); expect(getUser).toHaveBeenCalledTimes(2);
  });
  it.each([undefined, false, 'true', 1])('requires strict current role too: %s', async (admin) => {
    getUser.mockResolvedValue({ uid: 'admin-fixture', disabled: false, customClaims: { admin } });
    expect((await request(app).get('/private').set('Authorization', 'Bearer signed-fixture')).status).toBe(403);
    expect(work).not.toHaveBeenCalled();
  });
  it('rejects disabled accounts', async () => {
    getUser.mockResolvedValue({ uid: 'admin-fixture', disabled: true, customClaims: { admin: true } });
    expect((await request(app).get('/private').set('Authorization', 'Bearer signed-fixture')).status).toBe(401);
    expect(work).not.toHaveBeenCalled();
  });
  it.each(['verify', 'account'])('fails closed if %s service is unavailable or unconfigured', async (service) => {
    (service === 'verify' ? verifyIdToken : getUser).mockRejectedValue(new Error('secret credential path'));
    const response = await request(app).get('/private').set('Authorization', 'Bearer signed-fixture');
    expect(response.status).toBe(503); expect(response.body.error).toBe('Identity service unavailable');
    expect(work).not.toHaveBeenCalled();
  });
});
