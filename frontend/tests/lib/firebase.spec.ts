import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  initialize: vi.fn((config: unknown) => ({ name: '[DEFAULT]', options: config })),
  apps: vi.fn<() => { name: string; options: Record<string, string> }[]>(() => []),
  auth: vi.fn<() => { currentUser: null | { getIdToken: () => Promise<string> }; authStateReady: () => Promise<void> }>(),
  ready: vi.fn(() => Promise.resolve()),
  popup: { type: 'browser-popup' },
}));
vi.mock('firebase/app', () => ({ initializeApp: sdk.initialize, getApps: sdk.apps }));
vi.mock('firebase/auth', () => ({ initializeAuth: sdk.auth, browserLocalPersistence: { type: 'LOCAL' }, browserPopupRedirectResolver: sdk.popup }));
const config = {
  apiKey: 'firebase-key-unit-test', authDomain: 'unit-test.example', projectId: 'unit-test-project',
  storageBucket: 'unit-test-bucket', messagingSenderId: 'unit-test-sender', appId: 'unit-test-app',
};
const variableNames = {
  apiKey: 'NEXT_PUBLIC_FIREBASE_API_KEY', authDomain: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  projectId: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', storageBucket: 'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', appId: 'NEXT_PUBLIC_FIREBASE_APP_ID',
};
function configure() {
  for (const [field, variable] of Object.entries(variableNames)) vi.stubEnv(variable, config[field as keyof typeof config]);
}

describe('Firebase client configuration (SDK doubles; no Firebase connection)', () => {
  const originalEnv = { ...process.env };
  beforeEach(() => {
    vi.resetModules(); vi.clearAllMocks(); process.env = { ...originalEnv };
    for (const name of Object.values(variableNames)) delete process.env[name];
    sdk.apps.mockReturnValue([]); sdk.auth.mockReturnValue({ currentUser: null, authStateReady: sdk.ready }); sdk.ready.mockResolvedValue(undefined);
  });
  afterEach(() => { vi.unstubAllEnvs(); process.env = { ...originalEnv }; vi.resetModules(); });

  it.each(['development', 'production', 'test'])('requires explicit configuration in %s without using V1', async (mode) => {
    vi.stubEnv('NODE_ENV', mode);
    const mod = await import('@/lib/firebase');
    expect(mod.isFirebaseConfigured).toBe(false); expect(mod.auth).toBeNull();
    expect(mod.isAuthenticated()).toBe(false); expect(await mod.getCurrentUserToken()).toBeNull();
    expect(mod.getFirebaseConfigErrorMessage()).toContain('NEXT_PUBLIC_FIREBASE_PROJECT_ID');
    expect(sdk.initialize).not.toHaveBeenCalled(); expect(sdk.auth).not.toHaveBeenCalled();
    expect(sdk.ready).not.toHaveBeenCalled(); await expect(mod.authReady).resolves.toBeUndefined();
  });

  it.each(['development', 'production'])('uses complete explicit settings and local persistence in %s', async (mode) => {
    vi.stubEnv('NODE_ENV', mode); configure();
    const mod = await import('@/lib/firebase');
    expect(mod.isFirebaseConfigured).toBe(true); expect(mod.getFirebaseConfigErrorMessage()).toBe('');
    expect(sdk.initialize).toHaveBeenCalledWith(config); expect(sdk.auth).toHaveBeenCalledWith(mod.firebaseApp, { persistence: { type: 'LOCAL' }, popupRedirectResolver: sdk.popup });
    expect(sdk.ready).toHaveBeenCalledOnce(); await mod.authReady;
  });

  it('omits browser persistence and popup classes during server rendering', async () => {
    configure(); vi.stubGlobal('window', undefined);
    try {
      const mod = await import('@/lib/firebase');
      expect(sdk.auth).toHaveBeenCalledWith(mod.firebaseApp, undefined);
    } finally { vi.unstubAllGlobals(); }
  });

  it('waits for the initial session before marking authentication ready', async () => {
    configure();
    let resolve!: () => void;
    const pending = new Promise<void>(done => { resolve = done; });
    sdk.ready.mockReturnValueOnce(pending);
    const mod = await import('@/lib/firebase');
    expect(mod.authReady).toBe(pending);
    resolve();
    await mod.authReady;
  });

  it('does not complete partially configured V2 settings from another project', async () => {
    configure(); vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', '');
    const mod = await import('@/lib/firebase');
    expect(mod.auth).toBeNull(); expect(sdk.initialize).not.toHaveBeenCalled();
    expect(mod.getFirebaseConfigErrorMessage()).toBe('Falta la configuración pública de Firebase: NEXT_PUBLIC_FIREBASE_API_KEY');
  });

  it('reuses the existing singleton only with matching explicit configuration', async () => {
    configure(); const existing = { name: '[DEFAULT]', options: config }; sdk.apps.mockReturnValue([existing]);
    const mod = await import('@/lib/firebase');
    expect(mod.firebaseApp).toBe(existing); expect(sdk.initialize).not.toHaveBeenCalled(); expect(sdk.auth).toHaveBeenCalledWith(existing, { persistence: { type: 'LOCAL' }, popupRedirectResolver: sdk.popup });
  });

  it('fails closed if a singleton belongs to another configuration', async () => {
    configure(); sdk.apps.mockReturnValue([{ name: '[DEFAULT]', options: { ...config, projectId: 'other-project' } }]);
    const mod = await import('@/lib/firebase');
    expect(mod.auth).toBeNull(); expect(mod.getFirebaseConfigErrorMessage()).toContain('otra configuración');
    expect(sdk.auth).not.toHaveBeenCalled(); expect(sdk.initialize).not.toHaveBeenCalled();
  });

  it('never reuses an existing singleton when no environment is configured', async () => {
    sdk.apps.mockReturnValue([{ name: '[DEFAULT]', options: config }]);
    const mod = await import('@/lib/firebase');
    expect(mod.auth).toBeNull(); expect(sdk.auth).not.toHaveBeenCalled();
  });

  it('exposes an authenticated session and obtains its token from the configured client', async () => {
    configure(); sdk.auth.mockReturnValue({ authStateReady: sdk.ready, currentUser: { getIdToken: async () => 'unit-token' } });
    const mod = await import('@/lib/firebase');
    expect(mod.isAuthenticated()).toBe(true); expect(await mod.getCurrentUserToken()).toBe('unit-token');
  });

  it('returns no token when session renewal fails', async () => {
    configure(); sdk.auth.mockReturnValue({ authStateReady: sdk.ready, currentUser: { getIdToken: async () => { throw Error('unit failure'); } } });
    const mod = await import('@/lib/firebase'); expect(await mod.getCurrentUserToken()).toBeNull();
  });
});
