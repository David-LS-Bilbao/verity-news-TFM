import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('MBA API environment', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', undefined);
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => [] });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it('el puerto por defecto coincide con el backend 3002', async () => {
    const { apiFetch } = await import('@/lib/api');
    await apiFetch('/countries');
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3002/api/countries', expect.any(Object));
  });
  it('respeta la URL configurada por el entorno', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:3999/api');
    const { apiFetch } = await import('@/lib/api');
    await apiFetch('/countries');
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3999/api/countries', expect.any(Object));
  });
  it('propaga un fallo HTTP en vez de presentarlo como datos vacíos', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ message: 'Backend no disponible' }) });
    const { apiFetch } = await import('@/lib/api');
    await expect(apiFetch('/countries')).rejects.toThrow('Backend no disponible');
  });
});
