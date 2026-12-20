import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminAccessSnapshot, AdminAuthority } from '@/lib/admin/access-types';
const auth = vi.hoisted(() => ({ user: { uid: 'owner-actor' } as { uid: string } | null, loading: false, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
import { AdminShell } from '@/components/admin/admin-shell';
import { AdminUserManagement } from '@/components/admin/admin-user-management';
const at = '2026-12-14T12:00:00.000Z';
const target: AdminAccessSnapshot = { uid: 'target-admin', version: 'a'.repeat(64), basePlan: 'FREE', baseDeepAnalysis: false, plan: 'FREE', deepAnalysis: false, override: null, disabled: false, owner: false, admin: true, capabilities: [] };
const authority: AdminAuthority = { uid: 'owner-actor', owner: true, capabilities: [], reauthenticationRequired: false, mfaRequired: true, writesAvailable: true };
const envelope = (data: unknown) => ({ success: true, data, meta: { schemaVersion: 'verity-admin/v1', observedAt: at, partial: false } });
function response(status: number, body: unknown): Response { return { ok: status >= 200 && status < 300, status, json: async () => body } as Response; }
function sessionResponse(status = 200) { return response(status, { success: status === 200, data: { admin: status === 200 } }); }
function deferred() { let resolve!: (value: Response) => void; const promise = new Promise<Response>(done => { resolve = done; }); return { promise, resolve }; }
let nextSession: Promise<Response> | null; let sessionStatus: number;
const fetchMock = vi.fn();
function tree() { return <AdminShell><AdminUserManagement /></AdminShell>; }
function writes() { return fetchMock.mock.calls.filter(([, options]) => options?.method && options.method !== 'GET'); }
function sessionCalls() { return fetchMock.mock.calls.filter(([url]) => url === '/api/internal/ai-usage/session'); }
async function open() { const view = render(tree()); await screen.findByRole('button', { name: 'Ver acceso de Administrador de prueba' }); fireEvent.click(screen.getByRole('button', { name: 'Ver acceso de Administrador de prueba' })); await screen.findByLabelText('Plan concedido'); return view; }
function edit() {
  fireEvent.change(screen.getByLabelText('Plan concedido'), { target: { value: 'PREMIUM' } });
  fireEvent.change(screen.getByLabelText('Concesión de análisis profundo'), { target: { value: 'yes' } });
  fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '2026-12-15T10:00' } });
  fireEvent.change(screen.getByLabelText('Fin (opcional)'), { target: { value: '2026-12-16T18:30' } });
  fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'Concesión revisada para pruebas locales' } });
}
function expectDraft() {
  expect(screen.getByLabelText('Plan concedido')).toHaveValue('PREMIUM');
  expect(screen.getByLabelText('Concesión de análisis profundo')).toHaveValue('yes');
  expect(screen.getByLabelText('Inicio')).toHaveValue('2026-12-15T10:00');
  expect(screen.getByLabelText('Fin (opcional)')).toHaveValue('2026-12-16T18:30');
  expect(screen.getByLabelText('Motivo del cambio')).toHaveValue('Concesión revisada para pruebas locales');
}
async function beginFocus() { const pending = deferred(); nextSession = pending.promise; const previous = sessionCalls().length; act(() => { window.dispatchEvent(new Event('focus')); }); await waitFor(() => expect(sessionCalls()).toHaveLength(previous + 1)); return pending; }
async function resolveFocus(pending: ReturnType<typeof deferred>, status = 200) { await act(async () => { pending.resolve(sessionResponse(status)); }); }
beforeEach(() => {
  auth.user = { uid: 'owner-actor' }; auth.loading = false; auth.getToken.mockReset().mockResolvedValue('signed-current-token'); nextSession = null; sessionStatus = 200; fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
    if (options?.method && options.method !== 'GET') throw new Error('This regression must never dispatch an administrative mutation');
    if (url === '/api/internal/ai-usage/session') { if (nextSession) { const result = nextSession; nextSession = null; return result; } return sessionResponse(sessionStatus); }
    if (url === '/api/internal/admin/overview') return response(200, envelope({ verity: { environment: 'local' }, mba: null }));
    if (url === '/api/internal/admin/authority') return response(200, envelope(authority));
    if (url === '/api/internal/admin/users?limit=20') return response(200, envelope({ items: [{ uid: target.uid, email: 'admin@example.invalid', displayName: 'Administrador de prueba', providers: ['google.com'], emailVerified: true, disabled: false, admin: true, profile: { plan: 'FREE', deepAnalysis: false, createdAt: at } }], nextCursor: null, order: 'firebase-pagination' }));
    if (url === '/api/internal/admin/users/target-admin/access') return response(200, envelope(target));
    throw new Error('Unexpected mocked resource');
  }); vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); });
describe('administrative focus revalidation with the real shell and access hook', () => {
  it('preserves the mounted detail, plan, dates, reason and confirmation through successful focus revalidation', async () => {
    await open(); edit(); const detail = screen.getByRole('heading', { name: 'Acceso de Administrador de prueba' }), plan = screen.getByLabelText('Plan concedido');
    const pending = await beginFocus();
    expect(screen.getByRole('heading', { name: 'Acceso de Administrador de prueba' })).toBe(detail); expect(screen.getByLabelText('Plan concedido')).toBe(plan); expectDraft();
    await resolveFocus(pending);
    expect(screen.getByRole('heading', { name: 'Acceso de Administrador de prueba' })).toBe(detail); expect(screen.getByLabelText('Plan concedido')).toBe(plan); expectDraft();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' })); const confirmation = screen.getByRole('group', { name: 'Confirmación de operación' });
    const again = await beginFocus(); expect(screen.getByRole('group', { name: 'Confirmación de operación' })).toBe(confirmation);
    await resolveFocus(again); expect(screen.getByRole('group', { name: 'Confirmación de operación' })).toBe(confirmation); expect(confirmation).toHaveTextContent('Concesión revisada para pruebas locales');
    fireEvent.click(screen.getByRole('button', { name: 'Editar propuesta' })); expectDraft(); expect(writes()).toHaveLength(0);
  });
  it.each([401, 403, 503])('removes all private detail and draft when focus revalidation ends with %s', async status => {
    await open(); edit(); const pending = await beginFocus(); await resolveFocus(pending, status); await screen.findByRole('heading', { name: 'Acceso administrativo' });
    expect(screen.queryByRole('heading', { name: 'Acceso de Administrador de prueba' })).toBeNull(); expect(screen.queryByLabelText('Motivo del cambio')).toBeNull(); expect(screen.queryByRole('navigation', { name: 'Navegación administrativa' })).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it.each(['account-change', 'logout'] as const)('does not restore private detail from a late successful focus response after %s', async change => {
    const view = await open(); edit(); const pending = await beginFocus(); sessionStatus = 403; auth.user = change === 'account-change' ? { uid: 'another-account' } : null; view.rerender(tree());
    expect(screen.queryByRole('heading', { name: 'Acceso de Administrador de prueba' })).toBeNull(); await resolveFocus(pending); await screen.findByRole('heading', { name: 'Acceso administrativo' });
    expect(screen.queryByLabelText('Motivo del cambio')).toBeNull(); expect(screen.queryByRole('navigation', { name: 'Navegación administrativa' })).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it('preserves the working form on ordinary page and focus transitions', async () => {
    await open();
    edit();
    const calls = sessionCalls().length;
    act(() => { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })); });
    expectDraft();
    expect(sessionCalls()).toHaveLength(calls);
    expect(writes()).toHaveLength(0);
  });

  it.each([200, 403, 503])('clears private DOM before history caching and rechecks on restore (%s)', async status => {
    await open();
    edit();
    const old = await beginFocus();
    act(() => { window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
    expect(screen.queryByLabelText('Motivo del cambio')).toBeNull();
    expect(screen.queryByText('Administrador de prueba')).toBeNull();
    await resolveFocus(old);
    expect(screen.queryByRole('navigation', { name: 'Navegación administrativa' })).toBeNull();
    const fresh = deferred();
    nextSession = fresh.promise;
    const calls = sessionCalls().length;
    act(() => { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    await waitFor(() => expect(sessionCalls()).toHaveLength(calls + 1));
    expect(screen.queryByRole('navigation', { name: 'Navegación administrativa' })).toBeNull();
    await resolveFocus(fresh, status);
    if (status === 200) await screen.findByRole('navigation', { name: 'Navegación administrativa' });
    else await screen.findByRole('heading', { name: 'Acceso administrativo' });
    expect(screen.queryByLabelText('Motivo del cambio')).toBeNull();
    expect(writes()).toHaveLength(0);
  });

  it('does not re-open the previous account after logout and browser history restoration', async () => {
    const view = await open();
    edit();
    act(() => { window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
    auth.user = null;
    view.rerender(tree());
    act(() => { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    await screen.findByRole('heading', { name: 'Acceso administrativo' });
    sessionStatus = 403;
    auth.user = { uid: 'reader-after-logout' };
    view.rerender(tree());
    await screen.findByRole('heading', { name: 'Acceso administrativo' });
    expect(screen.queryByLabelText('Motivo del cambio')).toBeNull();
    expect(screen.queryByText('Administrador de prueba')).toBeNull();
    expect(writes()).toHaveLength(0);
  });
  it('does not restore detail from a late success after an explicit authorization denial', async () => {
    await open(); edit(); const pending = await beginFocus(); act(() => { window.dispatchEvent(new Event('verity:admin-access-denied')); });
    expect(screen.queryByRole('heading', { name: 'Acceso de Administrador de prueba' })).toBeNull(); await resolveFocus(pending); expect(screen.getByRole('heading', { name: 'Acceso administrativo' })).toBeVisible();
    expect(screen.queryByLabelText('Motivo del cambio')).toBeNull(); expect(screen.queryByRole('navigation', { name: 'Navegación administrativa' })).toBeNull(); expect(writes()).toHaveLength(0);
  });
});
