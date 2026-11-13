import guard from '../../../../tests/harness/database-guard.cjs';

// Runs before importing test modules that create Prisma clients.
process.env.DATABASE_URL = guard.requireIntegrationDatabase({ module: 'mba', env: process.env });

// Explicit test fixture, never selected by application environment flags.
import { vi } from 'vitest';
vi.mock('../../src/infrastructure/auth/firebase-admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: async (token: string, checkRevoked: boolean) => {
      if (!checkRevoked || !['fixture-admin', 'fixture-reader'].includes(token)) {
        throw Object.assign(new Error('Invalid test identity'), { code: 'auth/invalid-id-token' });
      }
      return { uid: token, admin: token === 'fixture-admin' };
    },
    getUser: async (uid: string) => ({ uid, disabled: false, customClaims: { admin: uid === 'fixture-admin' } }),
  }),
}));
