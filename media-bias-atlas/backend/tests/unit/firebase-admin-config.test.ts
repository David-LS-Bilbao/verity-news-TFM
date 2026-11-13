import { afterEach, describe, expect, it, vi } from 'vitest';
const sdk = vi.hoisted(() => ({ cert: vi.fn(() => 'credential'), initializeApp: vi.fn(() => ({ name: 'mba-administration' })), getApps: vi.fn(() => [] as Array<{ name: string }>), getAuth: vi.fn(() => 'verified-auth') }));
vi.mock('firebase-admin/app', () => ({ cert: sdk.cert, initializeApp: sdk.initializeApp, getApps: sdk.getApps }));
vi.mock('firebase-admin/auth', () => ({ getAuth: sdk.getAuth }));
import { getAdminAuth } from '../../src/infrastructure/auth/firebase-admin';
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe('MBA Firebase configuration', () => {
  it('fails closed without explicit credentials even in test/development', () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', ''); vi.stubEnv('FIREBASE_CLIENT_EMAIL', ''); vi.stubEnv('FIREBASE_PRIVATE_KEY', '');
    expect(() => getAdminAuth()).toThrow('not configured');
    expect(sdk.initializeApp).not.toHaveBeenCalled();
    expect(sdk.getAuth).not.toHaveBeenCalled();
  });
  it('refuses emulator authentication in production', () => {
    vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');
    expect(() => getAdminAuth()).toThrow('emulator'); expect(sdk.initializeApp).not.toHaveBeenCalled();
  });
  it('initializes a separate named app only on demand using explicit environment configuration', () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', 'fixture-project'); vi.stubEnv('FIREBASE_CLIENT_EMAIL', 'fixture@example.invalid'); vi.stubEnv('FIREBASE_PRIVATE_KEY', 'fixture\\nkey');
    expect(getAdminAuth()).toBe('verified-auth');
    expect(sdk.cert).toHaveBeenCalledWith({ projectId: 'fixture-project', clientEmail: 'fixture@example.invalid', privateKey: 'fixture\nkey' });
    expect(sdk.initializeApp).toHaveBeenCalledWith({ projectId: 'fixture-project', credential: 'credential' }, 'mba-administration');
  });
});
