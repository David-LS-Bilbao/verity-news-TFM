import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRequireAdministrator, requireAdministrativeCapability } from '../../../../src/infrastructure/http/middleware/admin-auth.middleware';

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


describe('Verity delegated capability boundary', () => {
  const signed = { uid: 'actor', admin: true, adminCapabilities: ['sources.sync'] };
  function fixture(capability = 'sources.sync') {
    const verifyIdToken = vi.fn().mockResolvedValue(signed);
    const getUser = vi.fn().mockResolvedValue({ uid: 'actor', disabled: false, customClaims: { admin: true, adminCapabilities: ['sources.sync'] } });
    const work = vi.fn((_req, res) => res.json({ success: true }));
    const app = express();
    app.post('/mutate', createRequireAdministrator({ verifyIdToken, getUser }), requireAdministrativeCapability(capability), work);
    return { app, verifyIdToken, getUser, work };
  }
  it('passes only the trusted identity to the capability gate, without returning signed claims', async () => {
    const f = fixture();
    const r = await request(f.app).post('/mutate').set('Authorization', 'Bearer signed-fixture');
    expect(r.status).toBe(200); expect(r.body).toEqual({ success: true }); expect(f.work).toHaveBeenCalledOnce();
    expect(f.work.mock.calls[0][1].locals.adminIdentity).toEqual({ token: signed, account: await f.getUser.mock.results[0].value });
  });
  it.each([undefined, [], ['mba.write'], ['sources.sync', 'unknown'], 'sources.sync'])('denies current missing or malformed delegation %s before work', async adminCapabilities => {
    const f = fixture(); f.getUser.mockResolvedValue({ uid: 'actor', disabled: false, customClaims: { admin: true, adminCapabilities } });
    expect((await request(f.app).post('/mutate').set('Authorization', 'Bearer signed-fixture')).status).toBe(403);
    expect(f.work).not.toHaveBeenCalled();
  });
  it('denies unknown capability even to a strict current owner', async () => {
    const f = fixture('unknown'); f.verifyIdToken.mockResolvedValue({ uid:'actor',admin:true,owner:true }); f.getUser.mockResolvedValue({ uid:'actor',disabled:false,customClaims:{ admin:true,owner:true } });
    expect((await request(f.app).post('/mutate').set('Authorization', 'Bearer fixture')).status).toBe(403); expect(f.work).not.toHaveBeenCalled();
  });
  it('cannot trust a request body or a gate without verified administrative identity', async () => {
    const app=express(),work=vi.fn((_req,res)=>res.json({ok:true})); app.use(express.json());app.post('/mutate',requireAdministrativeCapability('sources.sync'),work);
    expect((await request(app).post('/mutate').send({admin:true,owner:true,adminCapabilities:['sources.sync']})).status).toBe(403);expect(work).not.toHaveBeenCalled();
  });
});
