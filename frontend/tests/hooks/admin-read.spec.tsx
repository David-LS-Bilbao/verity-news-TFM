import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const session = vi.hoisted(() => ({ user: { uid: 'A' } as { uid: string } | null, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => session }));
import { AdminAreaContext } from '@/components/admin/admin-context';
import { useAdminRead } from '@/hooks/useAdminRead';

let allowed = true;
function wrapper({ children }: { children: ReactNode }) { return <AdminAreaContext.Provider value={{ allowed, uid: session.user?.uid }}>{children}</AdminAreaContext.Provider>; }
function response(data: unknown, status = 200) { return { ok: status < 400, status, json: vi.fn().mockResolvedValue(data) }; }
function envelope(value: string) { return { success: true, data: { value }, meta: { schemaVersion: 'verity-admin/v1' } }; }
beforeEach(() => { session.user = { uid: 'A' }; allowed = true; session.getToken.mockReset().mockResolvedValue('token-A'); vi.stubGlobal('fetch', vi.fn()); });

describe('administrative private reads', () => {
  it('does not request a token or read data before authorization', () => {
    allowed = false; const { result } = renderHook(() => useAdminRead('/api/internal/admin/overview'), { wrapper });
    expect(result.current.data).toBeNull(); expect(fetch).not.toHaveBeenCalled(); expect(session.getToken).not.toHaveBeenCalled();
  });
  it('rejects external or unrelated resources before retrieving a token', () => {
    for (const resource of ['https://other.invalid/api/internal/admin/users', '/api/user/me', '//other.invalid/api/internal/admin/overview', '/api/internal/admin/users#fragment', '/api/internal/admin/users/%2e%2e/access', '/api/internal/admin/users/id/access?cursor=unexpected', '/api/internal/admin/operations/not-a-uuid', '/api/internal/admin/authority?url=https://other.invalid']) {
      const { result, unmount } = renderHook(() => useAdminRead(resource), { wrapper });
      expect(result.current.error).toBe('Consulta administrativa no admitida.'); unmount();
    }
    expect(session.getToken).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(['/api/internal/admin/authority', '/api/internal/admin/users/uid%2Fcustom/access', '/api/internal/admin/audit?limit=20&cursor=opaque_next', '/api/internal/admin/operations/11111111-1111-4111-8111-111111111111'])('reads the new fixed administrative resource %s', async resource => {
    vi.mocked(fetch).mockResolvedValue(response(envelope('current')) as unknown as Response);
    const { result } = renderHook(() => useAdminRead<{ value: string }>(resource), { wrapper });
    await waitFor(() => expect(result.current.data?.data.value).toBe('current'));
    expect(fetch).toHaveBeenCalledWith(resource, expect.objectContaining({ method: 'GET', cache: 'no-store' }));
  });
  it('uses GET and no-store, without persisting the result', async () => {
    vi.mocked(fetch).mockResolvedValue(response(envelope('current')) as unknown as Response);
    const { result } = renderHook(() => useAdminRead<{ value: string }>('/api/internal/admin/overview'), { wrapper });
    await waitFor(() => expect(result.current.data?.data.value).toBe('current'));
    expect(fetch).toHaveBeenCalledWith('/api/internal/admin/overview', expect.objectContaining({ method: 'GET', cache: 'no-store', headers: { Authorization: 'Bearer token-A' } }));
    expect(localStorage.length).toBe(0);
  });
  it.each([401, 403])('clears private data and invalidates administrative access after %s', async status => {
    const denied = vi.fn(); window.addEventListener('verity:admin-access-denied', denied);
    vi.mocked(fetch).mockResolvedValueOnce(response(envelope('private')) as unknown as Response).mockResolvedValueOnce(response({}, status) as unknown as Response);
    const { result } = renderHook(() => useAdminRead('/api/internal/admin/overview'), { wrapper });
    await waitFor(() => expect(result.current.data).not.toBeNull()); act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe(status)); expect(result.current.data).toBeNull(); expect(denied).toHaveBeenCalledOnce();
    window.removeEventListener('verity:admin-access-denied', denied);
  });
  it('erases old data synchronously when the user logs out and ignores a late response', async () => {
    let complete!: (value: Response) => void; vi.mocked(fetch).mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    const { result, rerender } = renderHook(() => useAdminRead('/api/internal/admin/overview'), { wrapper });
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce()); session.user = null; rerender();
    expect(result.current.data).toBeNull(); await act(async () => complete(response(envelope('PRIVATE-A')) as unknown as Response)); expect(result.current.data).toBeNull();
  });
  it('cannot refill the new account with an old account response', async () => {
    let complete!: (value: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; })).mockResolvedValueOnce(response(envelope('B')) as unknown as Response);
    const { result, rerender } = renderHook(() => useAdminRead<{ value: string }>('/api/internal/admin/users'), { wrapper });
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce()); session.user = { uid: 'B' }; session.getToken.mockResolvedValue('token-B'); rerender();
    await waitFor(() => expect(result.current.data?.data.value).toBe('B')); await act(async () => complete(response(envelope('PRIVATE-A')) as unknown as Response)); expect(result.current.data?.data.value).toBe('B');
  });
  it('does not dispatch with a token resolving after access was denied', async () => {
    let complete!: (value: string) => void; session.getToken.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    const { result, rerender } = renderHook(() => useAdminRead('/api/internal/admin/users'), { wrapper });
    await waitFor(() => expect(session.getToken).toHaveBeenCalledOnce()); allowed = false; rerender(); await act(async () => complete('late-A'));
    expect(fetch).not.toHaveBeenCalled(); expect(result.current.data).toBeNull();
  });
  it('reports transport, upstream and malformed responses with safe text', async () => {
    for (const resolve of [() => Promise.reject(new Error('PRIVATE-PROVIDER-DETAIL')), () => Promise.resolve(response({ secret: 'PRIVATE-PROVIDER-DETAIL' }, 503)), () => Promise.resolve(response({ success: true, data: {}, meta: { schemaVersion: 'wrong' } }))]) {
      vi.mocked(fetch).mockImplementation(resolve as unknown as typeof fetch);
      const { result, unmount } = renderHook(() => useAdminRead('/api/internal/admin/users'), { wrapper });
      await waitFor(() => expect(result.current.error).not.toBeNull()); expect(result.current.error).not.toContain('PRIVATE'); expect(result.current.data).toBeNull(); unmount();
    }
  });
});
