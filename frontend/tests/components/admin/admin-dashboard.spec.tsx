import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ user: { uid: 'admin-A' } as { uid: string } | null, loading: false, access: { isAdmin: true, pending: false, status: 200, recheck: vi.fn() }, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => state }));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => state.access }));
import { AdminShell } from '@/components/admin/admin-shell';
import { AdminSection } from '@/components/admin/admin-section';
import type { AdminMetric } from '@/lib/admin/types';
const asOf = '2026-12-10T12:00:00.000Z';
const metric = (value: number | null, availability = 'available'): AdminMetric => ({ value, unit: 'count', state: availability as AdminMetric['state'], source: 'verity.postgresql', asOf });
const meta = (partial = false) => ({ schemaVersion: 'verity-admin/v1', observedAt: asOf, period: { from: null, to: null, timezone: 'UTC' }, sources: [], partial });
const envelope = <T,>(data: T, partial = false) => ({ success: true, data, meta: meta(partial) });
const overview = (partial = false) => envelope({ verity: { module: 'verity', environment: 'local', metrics: { articles: metric(0), profiles: metric(3), activeUsers: metric(null, 'not_instrumented'), firebaseIdentities: metric(null, 'not_instrumented') } }, mba: partial ? null : { module: 'mba', environment: 'local', metrics: { countries: metric(1) } }, local: { metrics: {}, storageState: 'unknown', retentionMode: 'preview' } }, partial);
function replies(map: Record<string, unknown> = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => map[url] ?? (url === '/api/internal/admin/authority' ? envelope({ uid: 'admin-A', owner: false, capabilities: [], reauthenticationRequired: true, mfaRequired: true, writesAvailable: false }) : url.startsWith('/api/internal/admin/audit') ? envelope({ items: [], nextCursor: null }) : overview()) })));
}
beforeEach(() => { state.user = { uid: 'admin-A' }; state.loading = false; state.access = { isAdmin: true, pending: false, status: 200, recheck: vi.fn() }; state.getToken.mockReset().mockResolvedValue('current-token'); replies(); });
function view(section: Parameters<typeof AdminSection>[0]['section'] = 'overview') { return render(<AdminShell><AdminSection section={section} /></AdminShell>); }

describe('administrative read-only interface', () => {
  it.each([401, 403, 503])('withholds all private children and data calls when authorization returns %s', status => {
    state.access = { ...state.access, isAdmin: false, status }; view();
    expect(screen.getByRole('heading', { name: 'Acceso administrativo' })).toBeVisible(); expect(fetch).not.toHaveBeenCalled(); expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Resumen' })).toBeNull();
  });
  it('shows no private content while permission is being checked', () => {
    state.access.pending = true; view(); expect(screen.getByRole('status')).toHaveTextContent('Comprobando permiso'); expect(fetch).not.toHaveBeenCalled();
  });
  it('provides all nine links, a reader return and an environment derived from data', async () => {
    view(); const nav = await screen.findByRole('navigation', { name: 'Navegación administrativa' }); expect(within(nav).getAllByRole('link')).toHaveLength(9);
    expect(within(nav).getByRole('link', { name: 'AI Observer' })).toHaveAttribute('href', '/admin/ai-usage'); expect(screen.getByRole('link', { name: 'Volver a Noticias' })).toHaveAttribute('href', '/');
    await screen.findByText('LOCAL · Firebase de staging'); expect(document.querySelector('a[href="#admin-content"]')).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.every(([, options]) => options?.method === 'GET')).toBe(true);
  });
  it('distinguishes known zero from missing activity and displays partial MBA coverage', async () => {
    replies({ '/api/internal/admin/overview': overview(true) }); view();
    const articles = (await screen.findByRole('heading', { name: 'Noticias únicas en Verity' })).closest('article')!;
    expect(within(articles).getByText('0')).toBeVisible();
    const active = screen.getByRole('heading', { name: 'Usuarios activos' }).closest('article')!;
    expect(within(active).getByText('No disponible')).toBeVisible(); expect(within(active).getByText('No medido')).toBeVisible(); expect(screen.getByText(/Cobertura parcial/)).toBeVisible(); expect(screen.getByText('MBA: No disponible; Verity sigue visible.')).toBeVisible();
  });
  it('distinguishes the RSS catalog source from measured PostgreSQL data', async () => {
    const data = overview();
    Object.assign(data.data.verity.metrics, { rssUniqueFeeds: { ...metric(81), source: 'verity.catalog' } });
    replies({ '/api/internal/admin/overview': data }); view();
    const card = (await screen.findByRole('heading', { name: 'RSS únicos del catálogo' })).closest('article')!;
    expect(within(card).getByText(/Catálogo RSS/)).toBeVisible();
    expect(within(card).queryByText(/PostgreSQL/)).toBeNull();
  });
  it('removes private navigation and metrics as soon as the role is denied', async () => {
    const { rerender } = view(); await screen.findByText('Perfiles de producto'); state.access.isAdmin = false; state.access.status = 403;
    rerender(<AdminShell><AdminSection section="overview" /></AdminShell>); expect(screen.queryByText('Perfiles de producto')).toBeNull(); expect(screen.queryByRole('navigation')).toBeNull();
  });
  it('paginates Firebase users with opaque cursor and does not create missing profiles', async () => {
    const make = (name: string, cursor: string | null) => envelope({ items: [{ uid: name, email: `${name}@example.invalid`, displayName: name, providers: ['google.com'], emailVerified: true, disabled: false, admin: false, profile: null }], nextCursor: cursor, order: 'firebase-pagination' });
    replies({ '/api/internal/admin/users?limit=20': make('First', 'opaque/next='), '/api/internal/admin/users?limit=20&cursor=opaque%2Fnext%3D': make('Second', null) }); view('users');
    await screen.findByRole('heading', { name: 'First' }); expect(screen.getAllByText('Sin perfil de producto').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' })); await screen.findByRole('heading', { name: 'Second' }); expect(screen.queryByRole('heading', { name: 'First' })).toBeNull(); expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' })); await screen.findByRole('heading', { name: 'First' }); expect(vi.mocked(fetch).mock.calls.every(([, options]) => options?.method === 'GET')).toBe(true);
  });
  it('offers the current monthly plans without editable or unlimited options', async () => {
    replies({ '/api/internal/admin/access-policies': envelope({ plans: [{ key: 'FREE', monthlyAnalysisLimit: 500, monthlyChatLimit: 20, chatRequiresEntitlement: true }, { key: 'PREMIUM', monthlyAnalysisLimit: 5000, monthlyChatLimit: 200, chatRequiresEntitlement: true }], version: 'current' }) }); view('plans');
    await screen.findByRole('heading', { name: 'FREE' }); expect(screen.getByText(/chat requiere/)).toBeVisible(); expect(screen.queryByRole('textbox')).toBeNull(); expect(screen.queryByText(/ilimitados/)).toBeNull(); expect(screen.queryByRole('button', { name: /Guardar|Editar/ })).toBeNull();
  });
  it('filters the catalog locally without refetching or synchronizing feeds', async () => {
    replies({ '/api/internal/admin/feed-management/verity': envelope({ categories: ['espana','ciencia'], feeds: [{ id: 'one', category: 'espana', url: 'https://rss.example.invalid/national', name: 'National outlet', active: true, version: '0' }, { id: 'two', category: 'ciencia', url: 'https://rss.example.invalid/science', name: 'Science outlet', active: false, version: '1' }], history: [], audit: [] }) }); view('sources');
    await screen.findByRole('heading', { name: 'National outlet' }); const requests = vi.mocked(fetch).mock.calls.length; fireEvent.change(screen.getByLabelText('Filtrar catálogo por categoría'), { target: { value: 'espana' } }); expect(screen.queryByRole('heading', { name: 'Science outlet' })).toBeNull(); expect(fetch).toHaveBeenCalledTimes(requests); expect(screen.getByRole('button', { name: 'Historial de ingesta' })).toBeVisible();
  });
  it('shows stale storage without turning preview into a purge operation', async () => {
    const data = overview(); data.data.local.metrics = { usedBytes: { ...metric(100), unit: 'bytes', state: 'stale' } }; replies({ '/api/internal/admin/overview': data }); view('system');
    await screen.findByText('100 B'); expect(screen.getAllByText('Dato antiguo').length).toBeGreaterThan(0); expect(screen.queryByRole('button', { name: /Borrar|Restaurar|Crear copia/ })).toBeNull(); expect(screen.getByText(/sin borrado automático/)).toBeVisible();
  });
  it('shows actual read-only configuration and no secret-shaped fields', async () => {
    replies({ '/api/internal/admin/configuration': envelope({ environment: 'local', aiEnabled: false, backgroundJobsEnabled: false, semanticMode: 'off' }) }); view('configuration');
    await screen.findByText('IA compartida'); expect(screen.getAllByText('Desactivado').length).toBeGreaterThan(0); expect(screen.queryByRole('textbox')).toBeNull(); expect(screen.queryByText(/PRIVATE KEY|ADMIN_API_SECRET/)).toBeNull();
  });
  it('does not invent a clean security history when the audit is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: !url.startsWith('/api/internal/admin/audit'), status: url.startsWith('/api/internal/admin/audit') ? 503 : 200, json: async () => overview() })));
    view('security'); await screen.findByRole('alert'); expect(screen.getByText(/Su ausencia no demuestra/)).toBeVisible(); expect(screen.queryByText('0 incidencias')).toBeNull(); expect(screen.queryByRole('button', { name: /Revocar|Bloquear|Asignar/ })).toBeNull();
  });
});
