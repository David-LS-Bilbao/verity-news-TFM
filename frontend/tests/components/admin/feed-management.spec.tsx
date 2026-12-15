import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeedManagementData } from '@/lib/admin/feed-management';
const auth = vi.hoisted(() => ({ user: { uid: 'actor' } as { uid: string } | null, getToken: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
import { AdminAreaContext, AdminDashboardContext } from '@/components/admin/admin-context';
import { AdminSection } from '@/components/admin/admin-section';

const at = '2026-12-14T12:00:00Z';
const id = 'ab54d987-2fea-4d10-bac1-4ecdadba99e7';
const reason = 'Revisión del catálogo';
const envelope = (data: unknown) => ({ success: true, data, meta: { schemaVersion: 'verity-admin/v1', observedAt: at, partial: false } });
const response = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
const feed = { id: 'one', category: 'espana', active: true, url: 'https://example.test/rss', version: '0' };
const reload = vi.fn(), post = vi.fn(), requests = vi.fn();
let capabilities: string[], owner: boolean, writesAvailable: boolean, data: FeedManagementData;

beforeEach(() => {
  auth.user = { uid: 'actor' };
  auth.getToken.mockReset().mockResolvedValue('signed');
  capabilities = ['sources.write', 'sources.sync'];
  owner = false;
  writesAvailable = true;
  data = {
    categories: ['espana', 'ciencia'],
    feeds: [{ ...feed, name: 'Diario' }],
    history: [{ id, feedId: 'one', runId: 'test-batch', feedVersion: '2', operationId: 'test-op', startedAt: at, finishedAt: '2026-12-14T12:00:01Z', status: 'FAILED', valid: null, created: 0, repeated: null, failed: null, error: 'RSS_UNAVAILABLE' }],
    audit: [{ id, actorUid: 'actor', action: 'sync', target: 'one', status: 'FAILED', reason, startedAt: at }],
  };
  reload.mockReset();
  post.mockReset().mockResolvedValue(response(envelope({ id, status: 'COMPLETED', actorUid: 'actor' })));
  requests.mockReset().mockImplementation(async (url: string, init: RequestInit) => {
    if (init.method === 'POST') return post(url, init);
    if (url.endsWith('/authority')) return response(envelope({ uid: 'actor', owner, capabilities, writesAvailable }));
    if (/\/feed-management\/(verity|mba)$/.test(url)) return response(envelope(data));
    throw new Error('Unexpected request');
  });
  vi.stubGlobal('fetch', requests);
});
afterEach(() => vi.unstubAllGlobals());

function tree(section: 'sources' | 'mba' = 'sources') {
  return <AdminAreaContext.Provider value={{ allowed: true, uid: auth.user?.uid }}>
    <AdminDashboardContext.Provider value={{ loading: false, error: null, data: null, reload }}>
      <AdminSection section={section} />
    </AdminDashboardContext.Provider>
  </AdminAreaContext.Provider>;
}
function useMba() {
  data = {
    ...data, categories: undefined,
    countries: [{ id: 'spain', code: 'ES', name: 'España' }],
    outlets: [{ id: 'medium', countryId: 'spain', name: 'Diario', version: 'abc', websiteUrl: null, sampleSize: 2, firstPublishedAt: at, lastPublishedAt: at }],
    feeds: [{ ...feed, outletId: 'medium' }],
  };
  capabilities = ['mba.write'];
}
async function click(name: string) { fireEvent.click(await screen.findByRole('button', { name })); }
function change(name: string, value: string) { fireEvent.change(screen.getByLabelText(name), { target: { value } }); }
async function review(sync = false) {
  change('Motivo de la operación', reason);
  await click(sync ? 'Revisar sincronización' : 'Revisar cambios');
  expect(post).not.toHaveBeenCalled();
  expect(await screen.findByText(/Paso 2 de 2/)).toHaveFocus();
}
async function payload(domain: string) {
  await waitFor(() => expect(post).toHaveBeenCalledOnce());
  const [url, init] = post.mock.calls[0];
  expect(url).toBe('/api/internal/admin/feed-management/' + domain);
  expect(init.headers['Idempotency-Key']).toMatch(/^[a-f0-9-]{36}$/);
  expect(init.headers.Authorization).toBe('Bearer signed');
  return JSON.parse(init.body);
}

describe('RSS and MBA administrative workflows', () => {
  it('finds an unregistered MBA outlet by name, then prepares its RSS without saving on search', async () => {
    useMba();
    const item = { name:'El País', url:'https://feeds.elpais.com/rss', category:'general', country:'ES', website:'https://elpais.com/', source:'verity' };
    post.mockResolvedValue(response({success:true, data:{ matches:[item] }}));
    render(tree('mba')); await click('Medios');
    change('Buscar en medios', 'el pais'); await click('Buscar RSS');
    await click('Crear medio');
    expect(screen.getByLabelText('Nombre del medio')).toHaveValue('El País');
    expect(screen.getByLabelText('País')).toHaveValue('spain');
    expect(screen.getByLabelText('Sitio web (opcional)')).toHaveValue(item.website);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toMatch(/sources\/discover$/);
    expect(JSON.parse(post.mock.calls[0][1].body)).toEqual({ query:'el pais', catalogOnly:true });
    await click('Cancelar');
    data.outlets![0].name='El Pais';
    await click('Actualizar datos'); await click('Usar este RSS');
    expect(screen.getByLabelText('Medio')).toHaveValue('medium');
    expect(screen.getByLabelText('Dirección RSS')).toHaveValue(item.url);
    expect(post).toHaveBeenCalledTimes(1);
  });
  it('lets a verified owner pause the displayed feed after review with readback and no client authority fields', async () => {
    owner = true; capabilities = [];
    render(tree());
    await click('Editar fuente de Diario');
    fireEvent.click(screen.getByLabelText('Fuente activa'));
    await review();
    expect(screen.getByText('Fuente en pausa')).toBeVisible();
    await click('Confirmar y guardar cambios');
    expect(await payload('verity')).toEqual({ action: 'feed', id: 'one', expectedVersion: '0', name: 'Diario', category: 'espana', url: feed.url, active: false, reason });
    await screen.findByText(/Resultado · Completada/);
    expect(reload).toHaveBeenCalledOnce();
    expect(requests.mock.calls.filter(([url, init]) => url.endsWith('/verity') && init.method === 'GET')).toHaveLength(2);
  });
  it('uses the enumerated category for a new Verity feed and preserves the draft when editing the proposal', async () => {
    render(tree());
    await click('Añadir fuente');
    change('Nombre del medio', 'Otro');
    change('Dirección RSS', 'https://example.test/news');
    fireEvent.change(within(screen.getByRole('dialog')).getByRole('combobox'), { target: { value: 'ciencia' } });
    await review();
    await click('Editar propuesta');
    expect(screen.getByLabelText('Nombre del medio')).toHaveValue('Otro');
    await click('Revisar cambios');
    await click('Confirmar y guardar cambios');
    expect(await payload('verity')).toEqual({ action: 'feed', id: null, expectedVersion: null, name: 'Otro', category: 'ciencia', url: 'https://example.test/news', active: true, reason });
  });
  it.each(['sources.sync', 'mba.write', ''])('separates Verity catalog and sync permissions (%s)', async cap => {
    capabilities = cap ? [cap] : [];
    render(tree());
    await screen.findByRole('heading', { name: 'Diario' });
    expect(screen.queryByRole('button', { name: 'Añadir fuente' })).toBeNull();
    expect(!!screen.queryByRole('button', { name: 'Sincronizar Diario' })).toBe(cap === 'sources.sync');
    expect(post).not.toHaveBeenCalled();
  });
  it('keeps writes unavailable while blocked and never offers sync for a paused source', async () => {
    writesAvailable = false; owner = true;
    render(tree());
    await screen.findByText(/Solo consulta/);
    expect(screen.queryByRole('button', { name: 'Añadir fuente' })).toBeNull();
    writesAvailable = true; data.feeds[0].active = false;
    await click('Actualizar datos');
    await screen.findByRole('button', { name: 'Añadir fuente' });
    expect(screen.queryByRole('button', { name: 'Sincronizar Diario' })).toBeNull();
  });
  it('shows incomplete MBA samples and submits outlet details only to MBA', async () => {
    useMba(); render(tree('mba')); await click('Medios');
    expect(screen.getByText(/Datos insuficientes/)).toBeVisible();
    await click('Editar medio Diario'); change('Nombre del medio', 'Diario del Sur');
    await review(); await click('Confirmar y guardar cambios');
    expect(await payload('mba')).toEqual({ action: 'outlet', id: 'medium', expectedVersion: 'abc', name: 'Diario del Sur', countryId: 'spain', websiteUrl: null, reason });
  });
  it('keeps the existing MBA outlet and sends no extra Verity fields', async () => {
    useMba(); render(tree('mba')); await click('Editar fuente de Diario');
    expect(screen.getByLabelText('Medio')).toBeDisabled(); change('Categoría (opcional)', '');
    await review(); await click('Confirmar y guardar cambios');
    expect(await payload('mba')).toEqual({ action: 'feed', id: 'one', expectedVersion: '0', outletId: 'medium', category: null, url: feed.url, active: true, reason });
  });
  it('does not automatically retry uncertain syncs and retains the key on explicit retry', async () => {
    useMba(); capabilities = ['sources.sync']; post.mockRejectedValueOnce(new Error('network'));
    render(tree('mba')); await click('Sincronizar Diario'); await review(true); await click('Confirmar sincronización');
    expect(await payload('mba')).toEqual({ action: 'sync', id: 'one', expectedVersion: '0', reason });
    await screen.findByText(/No se pudo confirmar/); expect(post).toHaveBeenCalledOnce();
    await click('Confirmar sincronización'); await screen.findByText(/Resultado · Completada/);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][1].headers['Idempotency-Key']).toBe(post.mock.calls[1][1].headers['Idempotency-Key']);
  });
  it('reports version conflicts and keeps the editor without claiming success', async () => {
    post.mockResolvedValueOnce(response({ error: { code: 'VERSION_CONFLICT', message: 'raw diagnostic' } }, 409));
    render(tree()); await click('Editar fuente de Diario'); await review(); await click('Confirmar y guardar cambios');
    await screen.findByText(/Se ha actualizado el catálogo/);
    expect(screen.queryByText(/raw diagnostic|Resultado · Completada/)).toBeNull();
    expect(screen.getByRole('dialog')).toBeVisible();
  });
  it('discards late sync receipts after logout and prevents a second submission while waiting', async () => {
    let finish!: (value: unknown) => void;
    post.mockReturnValueOnce(new Promise(done => { finish = done; }));
    const view = render(tree()); await click('Sincronizar Diario'); await review(true); await click('Confirmar sincronización');
    await waitFor(() => expect(post).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: 'Enviando…' })).toBeDisabled();
    auth.user = null; view.rerender(tree());
    await act(async () => finish(response(envelope({ id, status: 'COMPLETED', actorUid: 'actor' }))));
    expect(screen.queryByText(/Resultado · Completada/)).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });
  it('displays actual counts, unavailable values, time and audit without dispatching', async () => {
    render(tree()); await click('Historial de ingesta');
    expect(screen.getByText('0')).toBeVisible();
    expect(screen.getByText(/1000 ms/)).toBeVisible();
    expect(screen.getByText(/Lote · test-batch · Versión 2/)).toBeVisible();
    expect(screen.getByText(/Operación · test-op/)).toBeVisible();
    expect(screen.getAllByText('Sin datos')).toHaveLength(3);
    await click('Auditoría'); expect(screen.getByText(/Revisión del catálogo/)).toBeVisible();
    expect(post).not.toHaveBeenCalled();
  });
});
