import guard from '../../../../tests/harness/database-guard.cjs';

// Runs before importing test modules that create Prisma clients.
process.env.DATABASE_URL = guard.requireIntegrationDatabase({ module: 'mba', env: process.env });

// Explicit test fixture, never selected by application environment flags.
import { vi } from 'vitest';
vi.mock('../../src/infrastructure/auth/firebase-admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: async (token: string, checkRevoked: boolean) => {
      if (!checkRevoked || !['fixture-admin', 'fixture-reader', 'fixture-admin-mba-writer', 'fixture-admin-sync'].includes(token)) {
        throw Object.assign(new Error('Invalid test identity'), { code: 'auth/invalid-id-token' });
      }
      if (token === 'fixture-admin-sync') return { uid: token, admin: true, adminCapabilities: ['sources.sync'] };
      return { uid: token, admin: token === 'fixture-admin' || token === 'fixture-admin-mba-writer', ...(token === 'fixture-admin-mba-writer' ? { adminCapabilities: ['mba.write'] } : {}) };
    },
    getUser: async (uid: string) => uid === 'fixture-admin-sync'
      ? { uid, disabled: false, customClaims: { admin: true, adminCapabilities: ['sources.sync'] } }
      : ({ uid, disabled: false, customClaims: { admin: uid === 'fixture-admin' || uid === 'fixture-admin-mba-writer', ...(uid === 'fixture-admin-mba-writer' ? { adminCapabilities: ['mba.write'] } : {}) } }),
  }),
}));
