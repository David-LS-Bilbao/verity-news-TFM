import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const session = vi.hoisted(() => ({ user: { uid: 'A' } as { uid: string } | null, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => session }));
import { AdminAreaContext } from '@/components/admin/admin-context';
import { useAdminMutation } from '@/hooks/useAdminMutation';
import type { AdminMutationRequest, AdminOperation } from '@/lib/admin/access-types';
let allowed = true;
const key = '33333333-3333-4333-8333-333333333333', id = '11111111-1111-4111-8111-111111111111';
const request: AdminMutationRequest = { uid: 'reader', action: 'access', payload: { reason: 'Prueba de acceso revisada', expectedVersion: 'v1', plan: 'PREMIUM', startsAt: '2026-12-14T12:00:00.000Z', expiresAt: null } };
function wrapper({ children }: { children: ReactNode }) { return <AdminAreaContext.Provider value={{ allowed, uid: session.user?.uid }}>{children}</AdminAreaContext.Provider>; }
function operationResult(status: AdminOperation['status'] = 'COMPLETED', actorUid = 'A', targetUid = 'reader') { return { success: true, data: { id, actorUid, targetUid, action: 'access', reason: 'Prueba de acceso revisada', status, createdAt: '2026-12-14T12:00:00.000Z', completedAt: status === 'COMPLETED' ? '2026-12-14T12:00:01.000Z' : null, resultCode: null, before: null, after: null }, meta: { schemaVersion: 'verity-admin/v1' } }; }
function response(data: unknown, status = 200) { return { ok: status < 400, status, json: vi.fn().mockResolvedValue(data) } as unknown as Response; }
beforeEach(() => { session.user = { uid: 'A' }; allowed = true; session.getToken.mockReset().mockResolvedValue('token-A'); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(operationResult()))); vi.stubGlobal('crypto', { randomUUID: vi.fn().mockReturnValue(key) }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('administrative explicit mutations', () => {
  it('does not request identity or mutate while access has not been granted', async () => {
    allowed = false; const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); });
    expect(fetch).not.toHaveBeenCalled(); expect(session.getToken).not.toHaveBeenCalled(); expect(result.current.operation).toBeNull();
  });
  it('rejects invalid targets and action names without retrieving credentials', async () => {
    const { result } = renderHook(useAdminMutation, { wrapper });
    for (const input of [{ ...request, uid: '..' }, { ...request, uid: 'reader\nprivate' }, { ...request, action: 'delete' as AdminMutationRequest['action'] }]) await act(async () => { await result.current.submit(input); });
    expect(fetch).not.toHaveBeenCalled(); expect(session.getToken).not.toHaveBeenCalled();
  });
  it('dispatches only the fixed same-origin method with expected version and idempotency header', async () => {
    const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); });
    expect(fetch).toHaveBeenCalledOnce(); expect(fetch).toHaveBeenCalledWith('/api/internal/admin/users/reader/access', expect.objectContaining({ method: 'PATCH', cache: 'no-store', redirect: 'error', headers: { Authorization: 'Bearer token-A', 'Content-Type': 'application/json', 'Idempotency-Key': key } }));
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual(request.payload); expect(result.current.phase).toBe('completed'); expect(localStorage.length).toBe(0);
  });
  it('blocks a double click before the first awaited token resolves', async () => {
    let complete!: (token: string) => void; session.getToken.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    const { result } = renderHook(useAdminMutation, { wrapper }); let first!: Promise<AdminOperation | null>;
    await act(async () => { first = result.current.submit(request); await result.current.submit(request); }); expect(session.getToken).toHaveBeenCalledOnce(); expect(fetch).not.toHaveBeenCalled();
    await act(async () => { complete('token-A'); await first; }); expect(fetch).toHaveBeenCalledOnce();
  });
  it('never retries automatically and reuses the same key on an explicit retry of an uncertain payload', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('PRIVATE-CONNECTION-DETAIL')).mockResolvedValueOnce(response(operationResult()));
    const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); });
    expect(result.current.phase).toBe('uncertain'); expect(result.current.error).not.toContain('PRIVATE'); expect(fetch).toHaveBeenCalledOnce();
    await act(async () => { await result.current.submit({ ...request, payload: Object.fromEntries(Object.entries(request.payload).reverse()) }); });
    expect(fetch).toHaveBeenCalledTimes(2); expect(vi.mocked(crypto.randomUUID)).toHaveBeenCalledOnce(); expect(vi.mocked(fetch).mock.calls.map(([, options]) => (options?.headers as Record<string, string>)['Idempotency-Key'])).toEqual([key, key]);
  });
  it('times out a pending token without dispatching and ignores its later resolution', async () => {
    vi.useFakeTimers();
    try {
      let complete!: (value: string) => void; session.getToken.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
      const { result } = renderHook(useAdminMutation, { wrapper }); let work!: Promise<AdminOperation | null>;
      await act(async () => { work = result.current.submit(request); });
      await act(async () => { await vi.advanceTimersByTimeAsync(25_000); }); expect(result.current.phase).toBe('uncertain'); expect(fetch).not.toHaveBeenCalled();
      await act(async () => { complete('token-A'); await work; }); expect(fetch).not.toHaveBeenCalled(); expect(result.current.phase).toBe('uncertain');
    } finally { vi.useRealTimers(); }
  });
  it('creates a new idempotency reference for an explicitly different payload', async () => {
    const nextKey = '44444444-4444-4444-8444-444444444444'; vi.mocked(crypto.randomUUID).mockReturnValueOnce(key).mockReturnValueOnce(nextKey); vi.mocked(fetch).mockResolvedValue(response({ error: { code: 'VALIDATION_ERROR' } }, 400));
    const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); await result.current.submit({ ...request, payload: { ...request.payload, reason: 'Una propuesta diferente y revisada' } }); });
    expect(vi.mocked(fetch).mock.calls.map(([, options]) => (options?.headers as Record<string, string>)['Idempotency-Key'])).toEqual([key, nextKey]);
  });
  it('does not dispatch again for a completed or pending operation with the same payload', async () => {
    const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); await result.current.submit(request); }); expect(fetch).toHaveBeenCalledOnce();
  });
  it.each(['PENDING', 'PARTIAL', 'RECONCILIATION_REQUIRED'] as const)('does not label %s as completed', async status => {
    vi.mocked(fetch).mockResolvedValue(response(operationResult(status), 202)); const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); });
    expect(result.current.phase).toBe(status === 'PENDING' ? 'pending' : 'uncertain'); expect(result.current.operation?.status).toBe(status);
  });
  it('updates a pending result only from the same registered operation and actor', async () => {
    vi.mocked(fetch).mockResolvedValue(response(operationResult('PENDING'), 202));
    const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); }); expect(result.current.phase).toBe('pending');
    act(() => result.current.observeOperation(operationResult('COMPLETED', 'other-actor').data)); expect(result.current.phase).toBe('pending');
    act(() => result.current.observeOperation(operationResult('COMPLETED').data)); expect(result.current.phase).toBe('completed'); expect(fetch).toHaveBeenCalledOnce();
  });
  it('reports reauthentication and MFA guard errors without discarding administrative reads', async () => {
    const denied = vi.fn(); window.addEventListener('verity:admin-access-denied', denied);
    for (const code of ['REAUTH_REQUIRED', 'MFA_REQUIRED']) {
      vi.mocked(fetch).mockResolvedValue(response({ error: { code, message: 'PRIVATE' } }, 403)); const { result, unmount } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); }); expect(result.current.phase).toBe('failed'); expect(result.current.error).not.toContain('PRIVATE'); unmount();
    }
    expect(denied).not.toHaveBeenCalled(); window.removeEventListener('verity:admin-access-denied', denied);
  });
  it('shows an origin rejection without denying the administrative session, completing or automatically retrying', async () => {
    const denied = vi.fn(); window.addEventListener('verity:admin-access-denied', denied);
    try {
      vi.mocked(fetch).mockResolvedValue(response({ error: { code: 'ORIGIN_MISMATCH', message: 'PRIVATE' } }, 403));
      const { result } = renderHook(useAdminMutation, { wrapper });
      await act(async () => { await result.current.submit(request); });
      expect(result.current.phase).toBe('failed'); expect(result.current.code).toBe('ORIGIN_MISMATCH');
      expect(result.current.error).toContain('dirección de esta página'); expect(result.current.error).not.toContain('PRIVATE');
      expect(result.current.operation).toBeNull(); expect(result.current.operationId).toBeUndefined();
      expect(denied).not.toHaveBeenCalled(); expect(fetch).toHaveBeenCalledOnce();
      await act(async () => { await Promise.resolve(); }); expect(fetch).toHaveBeenCalledOnce();
    } finally { window.removeEventListener('verity:admin-access-denied', denied); }
  });
  it.each([
    { status: 401, code: 'IDENTITY_INVALID' },
    { status: 403, code: 'CAPABILITY_REQUIRED' },
    { status: 403, code: 'UNRECOGNIZED_DENIAL' },
    { status: 401, code: 'ORIGIN_MISMATCH' },
  ])('still denies administration for HTTP $status with $code', async ({ status, code }) => {
    const denied = vi.fn(); window.addEventListener('verity:admin-access-denied', denied);
    try {
      vi.mocked(fetch).mockResolvedValue(response({ error: { code } }, status));
      const { result } = renderHook(useAdminMutation, { wrapper });
      await act(async () => { await result.current.submit(request); });
      expect(denied).toHaveBeenCalledOnce(); expect(result.current.operation).toBeNull();
      expect(result.current.phase).toBe('failed'); expect(fetch).toHaveBeenCalledOnce();
    } finally { window.removeEventListener('verity:admin-access-denied', denied); }
  });
  it('keeps the original attempt reference after an origin rejection until an explicit retry', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response({ error: { code: 'ORIGIN_MISMATCH' } }, 403)).mockResolvedValueOnce(response(operationResult()));
    const { result } = renderHook(useAdminMutation, { wrapper });
    await act(async () => { await result.current.submit(request); });
    expect(result.current.phase).toBe('failed'); expect(fetch).toHaveBeenCalledOnce();
    await act(async () => { await result.current.submit(request); });
    expect(result.current.phase).toBe('completed'); expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.mocked(crypto.randomUUID)).toHaveBeenCalledOnce();
    expect(vi.mocked(fetch).mock.calls.map(([, options]) => (options?.headers as Record<string, string>)['Idempotency-Key'])).toEqual([key, key]);
  });
  it('erases private result on logout and cannot repopulate with a late response', async () => {
    let complete!: (value: Response) => void; vi.mocked(fetch).mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    const { result, rerender } = renderHook(useAdminMutation, { wrapper }); let work!: Promise<AdminOperation | null>; await act(async () => { work = result.current.submit(request); }); await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    session.user = null; rerender(); expect(result.current.operation).toBeNull(); await act(async () => { complete(response(operationResult())); await work; }); expect(result.current.operation).toBeNull(); expect(result.current.phase).toBe('idle');
  });
  it('does not send a token that resolves after a switch of account', async () => {
    let complete!: (value: string) => void; session.getToken.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    const { result, rerender } = renderHook(useAdminMutation, { wrapper }); let work!: Promise<AdminOperation | null>; await act(async () => { work = result.current.submit(request); }); session.user = { uid: 'B' }; rerender(); await act(async () => { complete('token-A'); await work; }); expect(fetch).not.toHaveBeenCalled(); expect(result.current.operation).toBeNull();
  });
  it('keeps a safe operation reference on an uncertain error and rejects unrelated response identities', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response({ error: { code: 'AUDIT_UNAVAILABLE', operationId: id } }, 503));
    const { result } = renderHook(useAdminMutation, { wrapper }); await act(async () => { await result.current.submit(request); }); expect(result.current.operationId).toBe(id); expect(result.current.phase).toBe('uncertain');
    vi.mocked(fetch).mockResolvedValueOnce(response(operationResult('COMPLETED', 'other-actor'))); await act(async () => { await result.current.submit(request); }); expect(result.current.phase).toBe('uncertain'); expect(result.current.operation).toBeNull();
  });
});