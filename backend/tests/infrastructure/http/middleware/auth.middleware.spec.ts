/**
 * Auth Middleware Security Tests - BLOQUEANTE #3
 *
 * OBJETIVO: Validar que el middleware rechaza/sanea payloads maliciosos
 * en los campos preferences y usageStats (actualmente tipados como `any`)
 *
 * VULNERABILIDAD:
 * - XSS injection en preferences
 * - SQL injection en usageStats
 * - Malformed JSON structures
 * - Type confusion attacks
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';

// ============================================================================
// MOCKS (hoisted to prevent ReferenceError)
// ============================================================================

// Mock functions must be defined before vi.mock calls
const { mockVerifyIdToken, mockGetUser, mockUserUpsert } = vi.hoisted(() => ({
  mockVerifyIdToken: vi.fn(),
  mockGetUser: vi.fn(),
  mockUserUpsert: vi.fn(),
}));

// Mock de Firebase Admin SDK
vi.mock('../../../../src/infrastructure/external/firebase.admin', () => ({
  firebaseAuth: {
    verifyIdToken: mockVerifyIdToken,
    getUser: mockGetUser,
  },
}));

// Mock de Prisma Client
vi.mock('../../../../src/infrastructure/persistence/prisma.client', () => ({
  getPrismaClient: () => ({
    user: {
      upsert: mockUserUpsert,
    },
  }),
}));

// Import after mocks are defined
import { authenticate, optionalAuthenticate, requirePlan } from '../../../../src/infrastructure/http/middleware/auth.middleware';

// ============================================================================
// TEST SUITE
// ============================================================================

describe('🔐 Auth Middleware - Security & Type Safety (BLOQUEANTE #3)', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockImplementation(async (uid: string) => ({ uid, disabled: false }));

    // Mock request
    mockReq = {
      headers: {
        authorization: 'Bearer test-token-12345',
      },
    };

    // Mock response
    const jsonMock = vi.fn();
    const statusMock = vi.fn(() => ({ json: jsonMock }));
    mockRes = {
      status: statusMock as any,
      json: jsonMock,
    };

    // Mock next
    mockNext = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // BLOQUEANTE #3: VULNERABILITY TESTS (debe FALLAR hasta implementar Zod)
  // ==========================================================================

  describe('🚨 RED PHASE: Type Safety Vulnerabilities', () => {
    it('BLOQUEANTE #3: Should reject malformed or malicious user preferences', async () => {
      // ARRANGE - Simular token de Firebase con payload malicioso
      const maliciousToken = {
        uid: 'test-user-123',
        email: 'attacker@example.com',
        name: 'Test Attacker',
        picture: null,
      };

      mockVerifyIdToken.mockResolvedValueOnce(maliciousToken);

      // Simular que Prisma devuelve un usuario con preferences maliciosas
      const maliciousUser = {
        id: 'test-user-123',
        email: 'attacker@example.com',
        name: 'Test Attacker',
        picture: null,
        subscriptionPlan: 'FREE',
        // ❌ PAYLOAD MALICIOSO: XSS, SQL Injection, Type Confusion
        preferences: {
          '<script>alert(1)</script>': 'xss-attack',
          "theme": "'; DROP TABLE users; --",
          "categories": "not-an-array", // Debería ser array
          "maliciousObject": { "nested": { "deep": { "attack": true } } },
        },
        usageStats: {
          "apiCalls": "NaN", // Debería ser número
          "cost": "Infinity", // Debería ser número
          "injection": "1' OR '1'='1",
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockUserUpsert.mockResolvedValueOnce(maliciousUser);

      // ACT
      await authenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      // ASSERT - Actualmente el middleware acepta el payload malicioso
      // Este test DEBE FALLAR porque no hay validación

      // Verificar que el usuario fue inyectado en req.user
      expect(mockReq.user).toBeDefined();

      // ❌ VULNERABILIDAD: preferences contiene payload malicioso
      // Después de implementar Zod, esto debe ser saneado o rechazado
      const userPreferences = mockReq.user?.preferences;

      // Test que DEBE FALLAR en RED phase:
      // Esperamos que preferences NO contenga scripts maliciosos
      expect(JSON.stringify(userPreferences)).not.toContain('<script>');
      expect(JSON.stringify(userPreferences)).not.toContain('DROP TABLE');

      // Esperamos que categories sea un array válido
      if (userPreferences && 'categories' in userPreferences) {
        expect(Array.isArray(userPreferences.categories)).toBe(true);
      }

      // Esperamos que usageStats tenga tipos correctos
      const usageStats = mockReq.user?.usageStats;
      if (usageStats && 'apiCalls' in usageStats) {
        expect(typeof usageStats.apiCalls).toBe('number');
      }
      if (usageStats && 'cost' in usageStats) {
        expect(typeof usageStats.cost).toBe('number');
      }
    });

    it('BLOQUEANTE #3: Should sanitize to safe defaults when preferences are corrupted', async () => {
      // ARRANGE
      mockVerifyIdToken.mockResolvedValueOnce({
        uid: 'test-user-456',
        email: 'user@example.com',
        name: 'Test User',
      });

      // Usuario con preferences completamente corruptas
      mockUserUpsert.mockResolvedValueOnce({
        id: 'test-user-456',
        email: 'user@example.com',
        name: 'Test User',
        picture: null,
        subscriptionPlan: 'FREE',
        preferences: "not-an-object", // ❌ Debería ser objeto
        usageStats: null, // ❌ Debería ser objeto
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // ACT
      await authenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      // ASSERT - Después de Zod, debe haber defaults seguros
      expect(mockReq.user).toBeDefined();

      // Esperamos que preferences sea un objeto válido (no string)
      expect(typeof mockReq.user?.preferences).toBe('object');
      expect(mockReq.user?.preferences).not.toBe(null);

      // Esperamos que usageStats sea un objeto válido (no null)
      expect(typeof mockReq.user?.usageStats).toBe('object');
      expect(mockReq.user?.usageStats).not.toBe(null);
    });
  });

  // ==========================================================================
  // HAPPY PATH: Login normal debe seguir funcionando
  // ==========================================================================

  describe('✅ Happy Path: Normal Authentication', () => {
    it('Should authenticate user with valid token and clean preferences', async () => {
      // ARRANGE - Token válido con preferences limpias
      mockVerifyIdToken.mockResolvedValueOnce({
        uid: 'valid-user-789',
        email: 'valid@example.com',
        name: 'Valid User',
        picture: 'https://example.com/avatar.jpg',
      });

      mockUserUpsert.mockResolvedValueOnce({
        id: 'valid-user-789',
        email: 'valid@example.com',
        name: 'Valid User',
        picture: 'https://example.com/avatar.jpg',
        subscriptionPlan: 'PREMIUM',
        preferences: {
          theme: 'dark',
          categories: ['technology', 'science'],
        },
        usageStats: {
          apiCalls: 150,
          tokensUsed: 50000,
          cost: 0.05,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // ACT
      await authenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      // ASSERT
      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockReq.user).toBeDefined();
      expect(mockReq.user?.email).toBe('valid@example.com');
      expect(mockReq.user?.subscriptionPlan).toBe('PREMIUM');

      // Preferences válidas pasan validación Zod (con defaults opcionales)
      expect(mockReq.user?.preferences).toMatchObject({
        theme: 'dark',
        categories: ['technology', 'science'],
      });
      // Verificar que los campos opcionales tienen defaults seguros
      expect(mockReq.user?.preferences.compactMode).toBe(false);
      expect(mockReq.user?.preferences.notificationsEnabled).toBe(true);
      expect(mockReq.user?.preferences.language).toBe('es');
    });

    it('Should reject request without authorization header', async () => {
      // ARRANGE
      mockReq.headers = {}; // Sin header Authorization

      // ACT
      await authenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      // ASSERT
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('Should reject request with empty token', async () => {
      mockReq.headers = { authorization: 'Bearer ' };

      await authenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('Should reject when Firebase verification fails', async () => {
      mockVerifyIdToken.mockRejectedValueOnce(Object.assign(new Error('sensitive token detail'), { code: 'auth/invalid-id-token' }));

      await authenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('Should reject when token lacks uid/email', async () => {
      mockVerifyIdToken.mockResolvedValueOnce({ uid: 'u1', email: null });

      await authenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe('🔓 Optional Auth Middleware', () => {
    it('Should continue without header', async () => {
      mockReq.headers = {};
      await optionalAuthenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('Should reject a supplied invalid token instead of degrading to anonymous', async () => {
      mockVerifyIdToken.mockRejectedValueOnce(Object.assign(new Error('sensitive token detail'), { code: 'auth/invalid-id-token' }));

      await optionalAuthenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockUserUpsert).not.toHaveBeenCalled();
    });

    it('Should attach user when token is valid', async () => {
      mockVerifyIdToken.mockResolvedValueOnce({
        uid: 'opt-user',
        email: 'opt@example.com',
        name: 'Opt User',
        picture: null,
      });

      mockUserUpsert.mockResolvedValueOnce({
        id: 'opt-user',
        email: 'opt@example.com',
        name: 'Opt User',
        picture: null,
        subscriptionPlan: 'FREE',
        preferences: {},
        usageStats: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await optionalAuthenticate(
        mockReq as Request,
        mockRes as Response,
        mockNext as NextFunction
      );

      expect(mockReq.user).toBeDefined();
      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('💎 requirePlan middleware', () => {
    it('Should reject when user missing', () => {
      const middleware = requirePlan(['PREMIUM']);
      const req = {} as Request;
      const res = mockRes as Response;
      const next = mockNext as NextFunction;

      middleware(req, res, next);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });

    it('Should reject when plan is insufficient', () => {
      const middleware = requirePlan(['PREMIUM']);
      const req = { user: { subscriptionPlan: 'FREE' } } as Request;
      const res = mockRes as Response;
      const next = mockNext as NextFunction;

      middleware(req, res, next);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });

    it('Should allow when plan is allowed', () => {
      const middleware = requirePlan(['PREMIUM', 'FREE']);
      const req = { user: { subscriptionPlan: 'FREE' } } as Request;
      const res = mockRes as Response;
      const next = mockNext as NextFunction;

      middleware(req, res, next);

      expect(mockNext).toHaveBeenCalled();
    });
  });
});


describe('ordinary identity revocation before persistence', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  function context(header: string | undefined = 'Bearer signed-token') {
    const json = vi.fn(); const status = vi.fn().mockReturnValue({ json });
    return { req: { headers: header === undefined ? {} : { authorization: header } } as Request,
      res: { status, json, setHeader: vi.fn() } as unknown as Response, next: vi.fn(), status, json };
  }
  it.each([authenticate, optionalAuthenticate])('checks revocation and fresh account before upsert', async middleware => {
    const c = context();
    mockVerifyIdToken.mockResolvedValue({ uid: 'fresh-user', email: 'fixture@example.invalid' });
    mockGetUser.mockResolvedValue({ uid: 'fresh-user', disabled: false });
    mockUserUpsert.mockResolvedValue({ id: 'fresh-user', email: 'fixture@example.invalid', name: null, picture: null,
      subscriptionPlan: 'FREE', preferences: {}, usageStats: {}, createdAt: new Date() });
    await middleware(c.req, c.res, c.next);
    expect(mockVerifyIdToken).toHaveBeenCalledWith('signed-token', true);
    expect(mockGetUser).toHaveBeenCalledWith('fresh-user');
    expect(mockGetUser.mock.invocationCallOrder[0]).toBeLessThan(mockUserUpsert.mock.invocationCallOrder[0]);
    expect(c.next).toHaveBeenCalledOnce();
  });
  it.each([authenticate, optionalAuthenticate])('rejects a disabled current account before DB effects', async middleware => {
    const c = context(); mockVerifyIdToken.mockResolvedValue({ uid: 'fresh-user', email: 'fixture@example.invalid' });
    mockGetUser.mockResolvedValue({ uid: 'fresh-user', disabled: true });
    await middleware(c.req, c.res, c.next);
    expect(c.status).toHaveBeenCalledWith(401); expect(c.next).not.toHaveBeenCalled(); expect(mockUserUpsert).not.toHaveBeenCalled();
  });
  it.each(['auth/id-token-revoked','auth/user-disabled','auth/user-not-found'])('denies %s with no sync', async code => {
    const c = context(); mockVerifyIdToken.mockRejectedValue(Object.assign(Error('sensitive provider details'), { code }));
    await authenticate(c.req,c.res,c.next);
    expect(c.status).toHaveBeenCalledWith(401); expect(mockUserUpsert).not.toHaveBeenCalled();
    expect(JSON.stringify(c.json.mock.calls)).not.toContain('sensitive');
  });
  it.each([authenticate, optionalAuthenticate])('returns503 on identity outage without anonymous fallback or sync', async middleware => {
    const c=context(); mockVerifyIdToken.mockResolvedValue({uid:'fresh-user',email:'fixture@example.invalid'});
    mockGetUser.mockRejectedValue(Object.assign(Error('sensitive account detail'),{code:'app/network-error'}));
    await middleware(c.req,c.res,c.next);
    expect(c.status).toHaveBeenCalledWith(503);expect(c.next).not.toHaveBeenCalled();expect(mockUserUpsert).not.toHaveBeenCalled();
    expect(JSON.stringify(c.json.mock.calls)).not.toContain('sensitive');
  });
  it.each(['Bearer first second','Basic token','Bearer '])('denies malformed header %s without identity calls',async header=>{
    const c=context(header);await optionalAuthenticate(c.req,c.res,c.next);
    expect(c.status).toHaveBeenCalledWith(401);expect(mockVerifyIdToken).not.toHaveBeenCalled();expect(c.next).not.toHaveBeenCalled();
  });
  it('allows anonymous optional requests while clearing stale request identity',async()=>{
    const c=context();c.req.headers={};c.req.user={uid:'stale-user'} as NonNullable<Request['user']>;
    await optionalAuthenticate(c.req,c.res,c.next);
    expect(c.req.user).toBeUndefined();expect(c.next).toHaveBeenCalledOnce();expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });
  it.each([authenticate,optionalAuthenticate])('rejects a current account UID mismatch',async middleware=>{
    const c=context();mockVerifyIdToken.mockResolvedValue({uid:'expected',email:'fixture@example.invalid'});
    mockGetUser.mockResolvedValue({uid:'different',disabled:false});await middleware(c.req,c.res,c.next);
    expect(c.status).toHaveBeenCalledWith(401);expect(mockUserUpsert).not.toHaveBeenCalled();expect(c.next).not.toHaveBeenCalled();
  });
  it.each([authenticate,optionalAuthenticate])('rejects an incomplete identity before synchronization',async middleware=>{
    const c=context();mockVerifyIdToken.mockResolvedValue({uid:''});
    await middleware(c.req,c.res,c.next);expect(c.status).toHaveBeenCalledWith(401);expect(mockGetUser).not.toHaveBeenCalled();expect(mockUserUpsert).not.toHaveBeenCalled();
  });
  it('rejects an identity with no email instead of creating an incomplete local user',async()=>{
    const c=context();mockVerifyIdToken.mockResolvedValue({uid:'no-email'});mockGetUser.mockResolvedValue({uid:'no-email',disabled:false});
    await authenticate(c.req,c.res,c.next);expect(c.status).toHaveBeenCalledWith(401);expect(mockUserUpsert).not.toHaveBeenCalled();
  });
  it('returns a safe persistence failure and never continues as anonymous',async()=>{
    const c=context();mockVerifyIdToken.mockResolvedValue({uid:'fresh-user',email:'fixture@example.invalid'});mockGetUser.mockResolvedValue({uid:'fresh-user',disabled:false});
    mockUserUpsert.mockRejectedValue(Error('private database detail'));
    await optionalAuthenticate(c.req,c.res,c.next);expect(c.status).toHaveBeenCalledWith(500);expect(c.next).not.toHaveBeenCalled();expect(JSON.stringify(c.json.mock.calls)).not.toContain('private');
  });
  it('refuses emulator-backed production identity before verification',async()=>{
    const c=context();const previous=process.env.NODE_ENV,emulator=process.env.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.NODE_ENV='production';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
    try {await authenticate(c.req,c.res,c.next);expect(c.status).toHaveBeenCalledWith(503);expect(mockVerifyIdToken).not.toHaveBeenCalled();}
    finally {process.env.NODE_ENV=previous;if(emulator===undefined)delete process.env.FIREBASE_AUTH_EMULATOR_HOST;else process.env.FIREBASE_AUTH_EMULATOR_HOST=emulator;}
  });

});

describe('identity provider malformed rejection safety',()=>{
 it.each([null,'private provider failure',{}])('fails closed for unstructured provider rejection %j',async failure=>{
  vi.clearAllMocks();mockVerifyIdToken.mockRejectedValueOnce(failure);
  const json=vi.fn(),status=vi.fn().mockReturnValue({json}),next=vi.fn();
  await authenticate({headers:{authorization:'Bearer fixture'}} as Request,{status,json} as unknown as Response,next);
  expect(status).toHaveBeenCalledWith(503);expect(next).not.toHaveBeenCalled();expect(mockUserUpsert).not.toHaveBeenCalled();
  expect(JSON.stringify(json.mock.calls)).not.toContain('private');
 });
});

vi.mock('../../../../src/infrastructure/admin/admin-access.effective',()=>({readAdminAccessOverride:vi.fn(async()=>null)}));
