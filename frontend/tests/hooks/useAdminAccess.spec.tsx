import { renderHook, waitFor, act } from '@testing-library/react';
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAdminAccess } from '@/hooks/useAdminAccess';
const auth = vi.hoisted(() => ({ user: { uid: 'a' } as { uid: string } | null, loading: false, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
const fetchMock = vi.fn();
beforeEach(() => {
  auth.user = { uid: 'a' }; auth.loading = false; auth.getToken.mockResolvedValue('token');
  fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
const reply = (status: number, admin = false) => ({ ok: status === 200, status,
  json: async () => ({ success: status === 200, data: { admin } }) });
it('does not send an anonymous request or honor the old public bypass', async () => {
  auth.user = null; vi.stubEnv('NEXT_PUBLIC_AI_USAGE_DEV_BYPASS_AUTH', 'true');
  const { result } = renderHook(useAdminAccess);
  await waitFor(() => expect(result.current.pending).toBe(false));
  expect(result.current.isAdmin).toBe(false); expect(fetchMock).not.toHaveBeenCalled();
  vi.unstubAllEnvs();
});
it.each([401, 403, 503])('hides administration on status %s', async status => {
  fetchMock.mockResolvedValue(reply(status));
  const { result } = renderHook(useAdminAccess);
  await waitFor(() => expect(result.current.pending).toBe(false));
  expect(result.current.isAdmin).toBe(false);
});
it('accepts only server-confirmed administration and rechecks revocation on focus', async () => {
  fetchMock.mockResolvedValueOnce(reply(200, true)).mockResolvedValueOnce(reply(403));
  const { result } = renderHook(useAdminAccess);
  await waitFor(() => expect(result.current.isAdmin).toBe(true));
  act(() => window.dispatchEvent(new Event('focus')));
  await waitFor(() => expect(result.current.status).toBe(403));
  expect(result.current.isAdmin).toBe(false);
});
it('hides old permission immediately when the signed-in account changes', async () => {
  fetchMock.mockResolvedValueOnce(reply(200, true)).mockResolvedValueOnce(reply(403));
  const { result, rerender } = renderHook(useAdminAccess);
  await waitFor(() => expect(result.current.isAdmin).toBe(true));
  auth.user = { uid: 'b' }; rerender();
  expect(result.current.isAdmin).toBe(false);
  await waitFor(() => expect(result.current.pending).toBe(false));
});
it('reacts to an authorization denial while fetching private data', async () => {
  fetchMock.mockResolvedValue(reply(200, true));
  const { result } = renderHook(useAdminAccess);
  await waitFor(() => expect(result.current.isAdmin).toBe(true));
  act(() => window.dispatchEvent(new Event('verity:admin-access-denied')));
  expect(result.current.isAdmin).toBe(false);
});
it('does not restore an old account permission from a delayed response', async () => {
  let resolve!: (value: unknown) => void;
  fetchMock.mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValueOnce(reply(403));
  const { result, rerender } = renderHook(useAdminAccess);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  auth.user = { uid: 'b' }; rerender();
  await waitFor(() => expect(result.current.status).toBe(403));
  await act(async () => { resolve(reply(200, true)); });
  expect(result.current.isAdmin).toBe(false);
});
it('keeps the same verified identity mounted while focus is revalidated', async () => {
  let resolve!: (value: unknown) => void;
  fetchMock.mockResolvedValueOnce(reply(200, true)).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const { result } = renderHook(useAdminAccess);
  await waitFor(() => expect(result.current.isAdmin).toBe(true));
  act(() => window.dispatchEvent(new Event('focus')));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(result.current.isAdmin).toBe(true);
  expect(result.current.pending).toBe(false);
  await act(async () => { resolve(reply(200, true)); });
  expect(result.current.isAdmin).toBe(true);
});
it.each([401, 403, 503])('denies the current identity when a background focus check returns %s', async status => {
  let resolve!: (value: unknown) => void;
  fetchMock.mockResolvedValueOnce(reply(200, true)).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const { result } = renderHook(useAdminAccess);
  await waitFor(() => expect(result.current.isAdmin).toBe(true));
  act(() => window.dispatchEvent(new Event('focus')));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(result.current.isAdmin).toBe(true);
  await act(async () => { resolve(reply(status)); });
  expect(result.current.isAdmin).toBe(false);
  expect(result.current.status).toBe(status);
});
