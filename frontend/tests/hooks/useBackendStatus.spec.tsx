import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackendStatusProvider, useBackendStatus } from '@/hooks/useBackendStatus';
const wrapper = ({ children }: { children: React.ReactNode }) => <BackendStatusProvider>{children}</BackendStatusProvider>;
afterEach(() => { vi.useRealTimers();vi.unstubAllGlobals(); });
describe('backend status subscription', () => {
 it('ignores an older health response after a manual retry', async () => {
  let resolve!: (value: { ok: boolean }) => void;
  const first = new Promise<{ ok: boolean }>(done => { resolve = done; });
  vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(first).mockResolvedValue({ ok: true }));
  const { result } = renderHook(useBackendStatus, { wrapper });
  act(() => result.current.retry());await waitFor(() => expect(result.current.status).toBe('ready'));
  await act(async () => resolve({ ok: false }));expect(result.current.status).toBe('ready');expect(result.current.retryCount).toBe(0);
 });
 it('warms and then stops after the existing retry budget', async () => {
  vi.useFakeTimers();vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
  const { result } = renderHook(useBackendStatus, { wrapper });
  await act(async () => { await Promise.resolve(); });expect(result.current.status).toBe('warming');
  for (let index = 0; index < 4; index++) await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(result.current.status).toBe('down');expect(result.current.retryCount).toBe(5);
 });
});
