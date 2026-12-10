const access = vi.hoisted(() => ({ isAdmin: false }));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => access }));
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sidebar } from '@/components/layout/sidebar';
import { toast } from 'sonner';

const mockUseAuth = vi.fn();
const mockRefreshNews = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/hooks/useNews', () => ({
  useNewsRefresh: () => ({ refresh: mockRefreshNews, isRefreshing: false }),
}));

vi.mock('@/lib/api', () => ({
  refreshLocalNews: vi.fn(),
}));

vi.mock('@/lib/profile.api', () => ({
  updateUserProfile: vi.fn(),
}));

describe('Sidebar ecosystem launcher', () => {
  const originalMbaUrl = process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL;

  const renderSidebar = (mobile = true, currentCategory = 'general') => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <Sidebar currentCategory={currentCategory} isMobileOpen={mobile} onMobileOpenChange={vi.fn()} />
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    access.isAdmin = false;
    mockUseAuth.mockReturnValue({
      user: { uid: 'user-1', email: 'test@example.com' },
      logout: vi.fn(),
      getToken: vi.fn(),
    });
    mockRefreshNews.mockResolvedValue(undefined);
    delete process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL;
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL = originalMbaUrl;
  });

  it('returns focus to the mobile menu button when Escape closes the sheet', async () => {
    function MobileMenu() {
      const [open, setOpen] = useState(false);
      const button = useRef<HTMLButtonElement>(null);
      return (
        <>
          <button ref={button} onClick={() => setOpen(true)}>Abrir menú</button>
          <Sidebar isMobileOpen={open} onMobileOpenChange={setOpen} mobileMenuButton={button} />
        </>
      );
    }

    render(<QueryClientProvider client={new QueryClient()}><MobileMenu /></QueryClientProvider>);
    const button = screen.getByRole('button', { name: 'Abrir menú' });
    button.focus();
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('opens the integrated media reader in the same tab even when legacy URL is configured', () => {
    process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL = 'https://mba.demo.test';
    renderSidebar();
    const launcher = screen.getByRole('link', { name: /^Explorador de medios$/i });
    expect(launcher).toHaveAttribute('href', '/medios');
    expect(launcher).not.toHaveAttribute('target', '_blank');
  });

  it('offers manual news reload to readers without global ingestion controls', async () => {
    renderSidebar();
    expect(screen.queryByRole('link', { name: 'Administración IA' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Actualizar Todo|Sincronizar fuentes/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar noticias' }));
    await waitFor(() => expect(mockRefreshNews).toHaveBeenCalledOnce());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Noticias actualizadas', expect.anything()));
  });

  it('reports a news reload failure and enables retry', async () => {
    mockRefreshNews.mockRejectedValueOnce(new Error('offline'));
    renderSidebar();
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar noticias' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No se pudieron actualizar las noticias', expect.anything()));
    expect(screen.getByRole('button', { name: 'Actualizar noticias' })).toBeEnabled();
  });

  it('shows the Observer link only after server permission is confirmed', () => {
    access.isAdmin = true;
    renderSidebar();
    expect(screen.getByRole('link', { name: 'Administración IA' })).toHaveAttribute('href','/admin/ai-usage');
  });

  it('keeps media navigation internal without legacy environment configuration', () => {
    renderSidebar();
    expect(screen.getByRole('link', { name: /^Explorador de medios$/i })).toHaveAttribute('href', '/medios');
  });

  it('shows product destinations before the topics on desktop, with labels visible initially', () => {
    access.isAdmin = true;
    renderSidebar(false);
    const media = screen.getByRole('link', { name: 'Explorador de medios' });
    const observer = screen.getByRole('link', { name: 'Administración IA' });
    const firstTopic = screen.getByRole('link', { name: 'Nacional' });
    expect(firstTopic).toHaveAttribute('href', '/?topic=espana');
    expect(media).toHaveTextContent('Explorador de medios');
    expect(observer).toHaveTextContent('Administración IA');
    expect(media.compareDocumentPosition(firstTopic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(observer.compareDocumentPosition(firstTopic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Contraer menú' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps product links accessible after collapsing and expanding the desktop menu', () => {
    access.isAdmin = true;
    renderSidebar(false);
    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));
    const media = screen.getByRole('link', { name: 'Explorador de medios' });
    expect(media).toHaveAttribute('href', '/medios');
    expect(media).not.toHaveTextContent('Explorador de medios');
    expect(screen.getByRole('link', { name: 'Administración IA' })).toHaveAttribute('href', '/admin/ai-usage');
    fireEvent.click(screen.getByRole('button', { name: 'Expandir menú' }));
    expect(media).toHaveTextContent('Explorador de medios');
  });

  it.each([true, false])('offers a guest sign-in and public media without private or maintenance controls (mobile=%s)', (mobile) => {
    mockUseAuth.mockReturnValue({ user: null, loading: false, logout: vi.fn(), getToken: vi.fn() });
    renderSidebar(mobile);
    expect(screen.getByRole('link', { name: 'Explorador de medios' })).toHaveAttribute('href', '/medios');
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
    expect(within(screen.getByRole(mobile ? 'dialog' : 'complementary')).getByText('Modo invitado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salir/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Fuentes RSS|Actualizar Todo/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actualizar noticias' })).toBeEnabled();
    expect(screen.queryByRole('link', { name: 'Administración IA' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveAttribute('href', '/login');
  });

  it('lets a guest check RSS freshness for the selected category', async () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false, logout: vi.fn(), getToken: vi.fn() });
    renderSidebar(false, 'espana');
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar noticias' }));
    await waitFor(() => expect(mockRefreshNews).toHaveBeenCalledWith('espana'));
  });

  it('does not offer administration on desktop for a reader', () => {
    renderSidebar(false);
    expect(screen.queryByRole('link', { name: 'Administración IA' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorador de medios' })).toHaveAttribute('href', '/medios');
  });
});
