import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const session = vi.hoisted(() => ({ user: { uid: 'actor' }, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => session }));
import { AdminAreaContext } from '@/components/admin/admin-context';
import { AdminUserManagement } from '@/components/admin/admin-user-management';
import { AdminAuditSection } from '@/components/admin/admin-audit-section';
import type { AdminAccessSnapshot, AdminAuthority, AdminOperation } from '@/lib/admin/access-types';
const at = '2026-12-14T12:00:00.000Z', id = '11111111-1111-4111-8111-111111111111';
const envelope = (data: unknown) => ({ success: true, data, meta: { schemaVersion: 'verity-admin/v1', observedAt: at, partial: false } });
const actor = (patch: Partial<AdminAuthority> = {}): AdminAuthority => ({ uid: 'actor', owner: false, capabilities: [], reauthenticationRequired: false, mfaRequired: true, writesAvailable: true, ...patch });
const access = (patch: Partial<AdminAccessSnapshot> = {}): AdminAccessSnapshot => ({ uid: 'reader', version: 'v1', basePlan: 'FREE', baseDeepAnalysis: false, plan: 'FREE', deepAnalysis: false, override: null, disabled: false, owner: false, admin: false, capabilities: [], ...patch });
const operation = (status: AdminOperation['status'] = 'COMPLETED'): AdminOperation => ({ id, actorUid: 'actor', targetUid: 'reader', action: 'access', reason: 'Prueba de acceso revisada', status, createdAt: at, completedAt: status === 'COMPLETED' ? at : null, resultCode: null, before: { plan: 'FREE' }, after: status === 'COMPLETED' ? { plan: 'PREMIUM' } : null });
function wrapper({ children }: { children: ReactNode }) { return <AdminAreaContext.Provider value={{ allowed: true, uid: 'actor' }}>{children}</AdminAreaContext.Provider>; }
function replies(authority = actor(), target = access(), final = operation()) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => ({ ok: true, status: 200, json: async () => envelope(options?.method !== 'GET' ? final : url === '/api/internal/admin/authority' ? authority : url.includes('/users?') ? { items: [{ uid: target.uid, email: 'reader@example.invalid', displayName: 'Lector de prueba', providers: ['google.com'], emailVerified: true, disabled: target.disabled, admin: target.admin, profile: { plan: target.basePlan, deepAnalysis: target.baseDeepAnalysis, createdAt: at } }], nextCursor: null, order: 'firebase-pagination' } : url.endsWith('/access') ? target : url.includes('/operations/') ? final : { items: [], nextCursor: null }) })));
}
beforeEach(() => { session.getToken.mockReset().mockResolvedValue('signed-current-token'); vi.stubGlobal('crypto', { randomUUID: vi.fn().mockReturnValue('33333333-3333-4333-8333-333333333333') }); replies(); });
afterEach(() => { vi.unstubAllGlobals(); });
async function open() { render(<AdminUserManagement />, { wrapper }); await screen.findByRole('heading', { name: 'Lector de prueba' }); fireEvent.click(screen.getByRole('button', { name: 'Ver acceso de Lector de prueba' })); await screen.findByText('Plan efectivo'); }
function writes() { return vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method !== 'GET'); }

describe('administrative access management', () => {
  it('keeps an administrator without delegated permissions in query mode', async () => {
    await open(); expect(screen.getByText(/La gestión requiere una configuración explícita/)).toBeVisible(); expect(screen.getByText(/No tienes un permiso de gestión habilitado/)).toBeVisible(); expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it('looks up an exact UID outside the current page with one bounded read', async () => {
    const basic = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, options) => String(url).endsWith('/outside%2Freader/access') ? ({ ok: true, status: 200, json: async () => envelope(access({ uid: 'outside/reader' })) }) as Response : basic(url, options));
    render(<AdminUserManagement />, { wrapper }); await screen.findByRole('heading', { name: 'Lector de prueba' });
    fireEvent.change(screen.getByLabelText('Consultar una cuenta por UID'), { target: { value: 'outside/reader' } });
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('/outside%2Freader/'))).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Consultar UID' })); await screen.findByText('Plan efectivo'); expect(screen.getByRole('heading', { name: 'Acceso de outside/reader' })).toBeVisible(); expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('/outside%2Freader/'))).toHaveLength(1); expect(writes()).toHaveLength(0);
  });
  it('requires a separate review and explicit confirmation before changing a plan', async () => {
    replies(actor({ capabilities: ['users.plan.write'] })); await open();
    fireEvent.change(screen.getByLabelText('Plan concedido'), { target: { value: 'PREMIUM' } }); fireEvent.change(screen.getByLabelText('Concesión de análisis profundo'), { target: { value: 'yes' } }); fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '2026-12-15T10:00' } }); fireEvent.change(screen.getByLabelText('Fin (opcional)'), { target: { value: '2026-12-16T10:00' } }); fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'Prueba de acceso revisada' } });
    expect(screen.queryByRole('button', { name: 'Confirmar y guardar cambios' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' })); expect(screen.getByRole('group', { name: 'Confirmación de operación' })).toBeVisible(); expect(writes()).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Revisa antes de confirmar' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Confirmar y guardar cambios' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar cambios' })); await screen.findByText(/Operación confirmada por el servidor/);
    expect(writes()).toHaveLength(1); const [url, options] = writes()[0]; expect(url).toBe('/api/internal/admin/users/reader/access'); expect(options).toMatchObject({ method: 'PATCH', cache: 'no-store' }); const payload = JSON.parse(String(options?.body)); expect(payload).toMatchObject({ expectedVersion: 'v1', reason: 'Prueba de acceso revisada', plan: 'PREMIUM', deepAnalysis: true }); expect(Date.parse(payload.expiresAt)).toBeGreaterThan(Date.parse(payload.startsAt)); expect(payload).not.toHaveProperty('usageStats'); expect(payload).not.toHaveProperty('owner');
  });
  it('preserves the start and expiry when reviewing an existing temporal concession', async () => {
    const override = { plan: 'PREMIUM' as const, deepAnalysis: true, startsAt: '2026-12-15T10:00:00.000Z', expiresAt: '2026-12-16T10:00:00.000Z' };
    replies(actor({ capabilities: ['users.plan.write'] }), access({ override })); await open(); fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'Conservar concesión mientras se revisa' } }); fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' })); fireEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar cambios' })); await screen.findByText(/Operación confirmada por el servidor/);
    expect(JSON.parse(String(writes()[0][1]?.body))).toMatchObject({ startsAt: override.startsAt, expiresAt: override.expiresAt });
  });
  it('validates temporal ranges without dispatching', async () => {
    replies(actor({ capabilities: ['users.plan.write'] })); await open(); fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '2026-12-16T10:00' } }); fireEvent.change(screen.getByLabelText('Fin (opcional)'), { target: { value: '2026-12-15T10:00' } }); fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'Prueba de acceso revisada' } }); fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' })); expect(screen.getByRole('alert')).toHaveTextContent('posterior'); expect(writes()).toHaveLength(0);
  });
  it('offers blocking and revocation as separate operations and checks freshness', async () => {
    replies(actor({ capabilities: ['users.status.write', 'users.sessions.revoke'], reauthenticationRequired: true })); await open(); expect(screen.getByRole('option', { name: 'Cambiar bloqueo de acceso' })).toBeInTheDocument(); expect(screen.getByRole('option', { name: 'Revocar sesiones' })).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled(); expect(screen.getByText(/Vuelve a iniciar sesión antes/)).toBeVisible(); expect(writes()).toHaveLength(0);
  });
  it('never exposes a property editor or mutations against an owner', async () => {
    replies(actor({ owner: true, mfaRequired: false }), access({ owner: true, admin: true })); await open(); expect(screen.getByText('Propietario protegido')).toBeVisible(); expect(screen.queryByRole('combobox', { name: 'Operación' })).toBeNull(); expect(screen.queryByRole('checkbox', { name: /propietar/i })).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it.each([
    { plan: 'PREMIUM', deep: 'yes', expectedPlan: 'PREMIUM', expectedDeep: true },
    { plan: 'base', deep: 'no', expectedPlan: null, expectedDeep: false },
  ])('allows the verified owner to review and submit their own plan $plan and concession $deep only', async ({ plan, deep, expectedPlan, expectedDeep }) => {
    const final = { ...operation(), targetUid: 'actor' };
    replies(actor({ owner: true, mfaRequired: true, reauthenticationRequired: true }), access({ uid: 'actor', owner: true, admin: true }), final);
    await open();
    expect(screen.getByText(/Puedes cambiar tu propio plan y concesiones/)).toBeVisible();
    expect(screen.getAllByRole('option', { name: /Cambiar plan o concesión|Cambiar bloqueo de acceso|Revocar sesiones|Cambiar administración/ })).toHaveLength(1);
    expect(screen.queryByRole('option', { name: 'Cambiar bloqueo de acceso' })).toBeNull();
    expect(screen.queryByRole('option', { name: 'Revocar sesiones' })).toBeNull();
    expect(screen.queryByRole('option', { name: 'Cambiar administración' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Conceder administración|propietar/i })).toBeNull();
    fireEvent.change(screen.getByLabelText('Plan concedido'), { target: { value: plan } });
    fireEvent.change(screen.getByLabelText('Concesión de análisis profundo'), { target: { value: deep } });
    fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '2026-12-15T10:00' } });
    fireEvent.change(screen.getByLabelText('Fin (opcional)'), { target: { value: '2026-12-16T10:00' } });
    fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'Prueba de acceso revisada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(screen.getByRole('group', { name: 'Confirmación de operación' })).toBeVisible(); expect(writes()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar cambios' })); await screen.findByText(/Operación confirmada por el servidor/);
    expect(writes()).toHaveLength(1); const [url, options] = writes()[0];
    expect(url).toBe('/api/internal/admin/users/actor/access'); expect(options?.method).toBe('PATCH');
    const payload = JSON.parse(String(options?.body));
    expect(payload).toMatchObject({ expectedVersion: 'v1', reason: 'Prueba de acceso revisada', plan: expectedPlan, deepAnalysis: expectedDeep });
    expect(Date.parse(payload.expiresAt)).toBeGreaterThan(Date.parse(payload.startsAt));
    for (const key of ['owner', 'admin', 'capabilities', 'disabled', 'usageStats']) expect(payload).not.toHaveProperty(key);
  });
  it.each([
    { name: 'nonowner delegated operator', authority: actor({ capabilities: ['users.plan.write'] }), target: access({ uid: 'actor', owner: true, admin: true }) },
    { name: 'malformed owner without admin', authority: actor({ owner: true }), target: access({ uid: 'actor', owner: true, admin: false }) },
    { name: 'authority for another identity', authority: actor({ uid: 'another-actor', owner: true }), target: access({ uid: 'actor', owner: true, admin: true }) },
    { name: 'coordinator unavailable', authority: actor({ owner: true, writesAvailable: false }), target: access({ uid: 'actor', owner: true, admin: true }) },
  ])('does not open owner self access for $name', async ({ authority, target }) => {
    replies(authority, target); await open(); expect(screen.getByText('Propietario protegido')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Operación' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it('prevents an operator from changing another administrator', async () => {
    replies(actor({ capabilities: ['users.plan.write', 'users.status.write', 'users.sessions.revoke'] }), access({ admin: true })); await open(); expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it('blocks delegation without a verified TOTP second factor', async () => {
    replies(actor({ owner: true, mfaRequired: true })); await open(); fireEvent.change(screen.getByLabelText('Operación'), { target: { value: 'administration' } }); expect(screen.getByRole('alert')).toHaveTextContent('TOTP'); expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled(); expect(screen.queryByLabelText(/owner|propietario/i)).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it('requires a new read instead of repeating a stale version after a conflict', async () => {
    replies(actor({ capabilities: ['users.plan.write'] })); const basic = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, options) => options?.method !== 'GET' ? ({ ok: false, status: 409, json: async () => ({ error: { code: 'VERSION_CONFLICT' } }) }) as Response : basic(url, options));
    await open(); fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'Prueba de acceso revisada' } }); fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' })); fireEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar cambios' }));
    await screen.findByText(/Los datos han cambiado/); expect(screen.getByRole('button', { name: 'Confirmar y guardar cambios' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Consultar acceso actual' })).toBeEnabled(); expect(writes()).toHaveLength(1);
  });
  it('does not present a partial result as success or allow a new change before review', async () => {
    replies(actor({ capabilities: ['users.plan.write'] }), access(), operation('PARTIAL')); await open(); fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'Prueba de acceso revisada' } }); fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' })); fireEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar cambios' })); await screen.findByText(/Resultado: Resultado parcial/); expect(screen.queryByText(/Operación confirmada por el servidor/)).toBeNull(); expect(screen.getByRole('button', { name: 'Confirmar y guardar cambios' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Editar propuesta' })).toBeDisabled(); expect(writes()).toHaveLength(1); expect(screen.getByRole('link', { name: 'Consultar auditoría' })).toHaveAttribute('href', '/admin/security');
  });
});

describe('administrative audit display', () => {
  it('distinguishes an empty page from a global count of incidents', async () => {
    render(<AdminAuditSection />, { wrapper }); await screen.findByText('No hay operaciones en esta página del registro.'); expect(screen.queryByText('0 incidencias')).toBeNull(); expect(writes()).toHaveLength(0);
  });
  it('shows pending and reconciliable outcomes with pagination and allowed snapshots only', async () => {
    const first = { ...operation('RECONCILIATION_REQUIRED'), before: { plan: 'FREE', secret: 'NEVER-DISPLAY' } }; const second = { ...operation(), id: '22222222-2222-4222-8222-222222222222' };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => envelope(url.includes('cursor=next') ? { items: [second], nextCursor: null } : { items: [first], nextCursor: 'next' }) })));
    render(<AdminAuditSection />, { wrapper }); await screen.findByText('Requiere conciliación'); expect(screen.getByText(/Este estado no confirma un cambio completo/)).toBeVisible(); expect(screen.queryByText('NEVER-DISPLAY')).toBeNull(); fireEvent.click(screen.getByRole('button', { name: 'Siguiente' })); await screen.findByText(second.id); expect(screen.queryByText(first.id)).toBeNull(); expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });
});