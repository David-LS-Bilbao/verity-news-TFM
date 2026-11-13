import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ retry: vi.fn(), update: vi.fn() }));
vi.mock('@/hooks/useRetryWithToast', () => ({ useRetryWithToast: () => ({ retryWithTokenRefresh: mocks.retry }) }));
vi.mock('@/lib/profile.api', () => ({ getUserProfile: vi.fn(), updateUserProfile: mocks.update }));
import { useProfile } from '@/hooks/useProfile';
const profile = (name: string) => ({ id: name, name, email: name + '@example.invalid', plan: 'FREE', preferences: {}, usageStats: {}, counts: {} });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
beforeEach(() => vi.clearAllMocks());
describe('profile belongs to the active UID', () => {
 it('hides prior profile immediately and ignores the previous account response', async () => {
  const a = deferred<ReturnType<typeof profile>>(), b = deferred<ReturnType<typeof profile>>(); mocks.retry.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
  const getToken = vi.fn().mockResolvedValue('token'); const { result, rerender } = renderHook(({ uid }) => useProfile({ uid }, false, getToken), { initialProps: { uid: 'A' } });
  rerender({ uid: 'B' }); expect(result.current.profile).toBeNull(); expect(result.current.loading).toBe(true);
  await act(async () => b.resolve(profile('B'))); await waitFor(() => expect(result.current.profile?.name).toBe('B'));
  await act(async () => a.resolve(profile('A'))); expect(result.current.profile?.name).toBe('B');
 });
 it('clears profile and token on logout without allowing a late load to restore them', async () => {
  const pending = deferred<ReturnType<typeof profile>>(); mocks.retry.mockReturnValue(pending.promise);
  const getToken = vi.fn(); const { result, rerender } = renderHook(({ uid }) => useProfile(uid ? { uid } : null, false, getToken), { initialProps: { uid: 'A' as string | null } });
  rerender({ uid: null }); await act(async () => pending.resolve(profile('A')));
  expect(result.current.profile).toBeNull(); expect(result.current.authToken).toBe(''); expect(result.current.loading).toBe(false);
 });
 it('exposes a persistent load error and retries when requested', async () => {
  mocks.retry.mockResolvedValueOnce(null).mockResolvedValueOnce(profile('A')); const getToken = vi.fn();
  const { result } = renderHook(() => useProfile({ uid: 'A' }, false, getToken));
  await waitFor(() => expect(result.current.loading).toBe(false)); expect(result.current.error).toBeTruthy();
  await act(async () => { await result.current.reload(); }); expect(result.current.profile?.name).toBe('A'); expect(result.current.error).toBeNull();
 });
 it('does not save with a token that resolves after the account changes', async () => {
  mocks.retry.mockResolvedValue(profile('A')); const token = deferred<string>(); const getToken = vi.fn(() => token.promise);
  const { result, rerender } = renderHook(({ uid }) => useProfile({ uid }, false, getToken), { initialProps: { uid: 'A' } });
  await waitFor(() => expect(result.current.profile).not.toBeNull()); let saving!: Promise<void>;
  act(() => { saving = result.current.save({ name: 'A edited' }); }); rerender({ uid: 'B' });
  await act(async () => { token.resolve('token-B'); await saving; }); expect(mocks.update).not.toHaveBeenCalled();
 });
 it('ignores a completed save response from a previous account', async () => {
  mocks.retry.mockResolvedValueOnce(profile('A')).mockResolvedValueOnce(profile('B'));
  const update = deferred<ReturnType<typeof profile>>();mocks.update.mockReturnValue(update.promise);const getToken=vi.fn().mockResolvedValue('token-A');
  const {result,rerender}=renderHook(({uid})=>useProfile({uid},false,getToken),{initialProps:{uid:'A'}});
  await waitFor(()=>expect(result.current.profile?.name).toBe('A'));let saving!:Promise<void>;
  await act(async()=>{saving=result.current.save({name:'Edited A'});await Promise.resolve();});
  rerender({uid:'B'});await waitFor(()=>expect(result.current.profile?.name).toBe('B'));
  await act(async()=>{update.resolve(profile('Edited A'));await saving;});expect(result.current.profile?.name).toBe('B');
 });

});
