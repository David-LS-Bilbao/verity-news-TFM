import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SourcesDrawer } from '@/components/sources-drawer';

const state = vi.hoisted(() => ({ user: { uid: 'reader' } as { uid: string } | null, loading: false, getToken: vi.fn(), profile: null as { location: string } | null, rss: vi.fn(), local: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: state.user, loading: state.loading, getToken: state.getToken }) }));
vi.mock('@/hooks/useProfile', () => ({ useProfile: () => ({ profile: state.profile }) }));
vi.mock('@/lib/api', () => ({ searchRssCatalog: state.rss, discoverLocalSources: state.local }));
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ open, children }: { open: boolean; children: ReactNode }) => open ? <div>{children}</div> : null,
  SheetContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SheetHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SheetDescription: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

beforeEach(() => {
  localStorage.clear();
  state.user = { uid: 'reader' }; state.loading = false; state.profile = null;
  state.getToken.mockReset().mockResolvedValue('current-token');
  state.rss.mockReset().mockResolvedValue([{ name: 'Example', category: 'general', url: 'https://example.test/rss', source: 'verity' }]); state.local.mockReset().mockResolvedValue([]);
  vi.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

const startRss = () => {
  render(<SourcesDrawer isOpen onOpenChange={vi.fn()} />);
  fireEvent.change(screen.getByPlaceholderText('Ej: El País, BBC News, The Guardian...'), { target: { value: 'Example' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
};

describe('source drawer discovery sessions', () => {
  it('does not request a token or discover a source for a guest', async () => {
    state.user = null; startRss();
    expect(await screen.findByRole('alert')).toHaveTextContent('Inicia sesión');
    expect(state.getToken).not.toHaveBeenCalled(); expect(state.rss).not.toHaveBeenCalled();
  });
  it('does not discover while authentication is loading', async () => {
    state.loading = true; startRss();
    expect(await screen.findByRole('alert')).toHaveTextContent('Inicia sesión');
    expect(state.getToken).not.toHaveBeenCalled(); expect(state.rss).not.toHaveBeenCalled();
  });
  it('does not discover when the current token is unavailable', async () => {
    state.getToken.mockResolvedValue(null); startRss();
    expect(await screen.findByRole('alert')).toHaveTextContent('La sesión no está disponible');
    expect(state.rss).not.toHaveBeenCalled();
  });
  it('passes a freshly obtained token to RSS discovery for an authenticated reader', async () => {
    startRss();
    await waitFor(() => expect(state.rss).toHaveBeenCalledWith('Example', 'current-token'));
    expect(state.getToken).toHaveBeenCalledTimes(1);
  });
  it('adds only the selected RSS once, with a unique ID', async () => {
    startRss();
    const results = await screen.findByRole('region', {name:'Resultados RSS'});
    const saved = () => JSON.parse(localStorage.getItem('verity_rss_sources') ?? '[]').filter((x:{url:string}) => x.url === 'https://example.test/rss');
    expect(saved()).toHaveLength(0);
    fireEvent.click(within(results).getByRole('button', {name:'Añadir fuente'}));
    expect(within(results).getByText('Ya está activa')).toBeVisible();
    expect(saved()).toHaveLength(1);
  });
  it('obtains a fresh token separately for city and province requests', async () => {
    state.profile = { location: 'Madrid, España' };
    state.getToken.mockResolvedValueOnce('city-token').mockResolvedValueOnce('province-token');
    render(<SourcesDrawer isOpen onOpenChange={vi.fn()} />);
    fireEvent.click(within(screen.getByText('Filtrar por categoría').parentElement!).getByText('Local', { exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Buscar más' }));
    await waitFor(() => expect(state.local).toHaveBeenCalledTimes(2));
    expect(state.local.mock.calls).toEqual([['Madrid', 10, 'city-token'], ['España', 10, 'province-token']]);
    expect(state.getToken).toHaveBeenCalledTimes(2);
  });
  it('does not send a provincial fallback when the session expires after the city request', async () => {
    state.profile = { location: 'Madrid, España' };
    state.getToken.mockResolvedValueOnce('city-token').mockResolvedValueOnce(null);
    render(<SourcesDrawer isOpen onOpenChange={vi.fn()} />);
    fireEvent.click(within(screen.getByText('Filtrar por categoría').parentElement!).getByText('Local', { exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Buscar más' }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('La sesión no está disponible')));
    expect(state.local).toHaveBeenCalledTimes(1);
    expect(state.local).toHaveBeenCalledWith('Madrid', 10, 'city-token');
  });
});
