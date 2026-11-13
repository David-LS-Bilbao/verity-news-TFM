const access = vi.hoisted(() => ({ isAdmin: false }));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => access }));
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sidebar } from '@/components/layout/sidebar';

const mockUseAuth = vi.fn();
const mockUseGlobalRefresh = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/hooks/useNews', () => ({
  useGlobalRefresh: () => mockUseGlobalRefresh,
}));

vi.mock('@/lib/api', () => ({
  refreshLocalNews: vi.fn(),
}));

vi.mock('@/lib/profile.api', () => ({
  updateUserProfile: vi.fn(),
}));

describe('Sidebar ecosystem launcher', () => {
  const originalMbaUrl = process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL;

  const renderSidebar = () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <Sidebar isMobileOpen onMobileOpenChange={vi.fn()} />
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
    mockUseGlobalRefresh.mockResolvedValue({ data: { totalNewArticles: 0 } });
    delete process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL;
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL = originalMbaUrl;
  });

  it('opens the integrated media reader in the same tab even when legacy URL is configured', () => {
    process.env.NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL = 'https://mba.demo.test';
    renderSidebar();
    const launcher = screen.getByRole('link', { name: /^Medios$/i });
    expect(launcher).toHaveAttribute('href', '/medios');
    expect(launcher).not.toHaveAttribute('target', '_blank');
  });

  it('hides the Observer link and global ingestion for ordinary users', () => {
    renderSidebar();
    expect(screen.queryByRole('link', { name: 'Uso IA' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Actualizar Todo/i })).toBeDisabled();
  });

  it('shows the Observer link only after server permission is confirmed', () => {
    access.isAdmin = true;
    renderSidebar();
    expect(screen.getByRole('link', { name: 'Uso IA' })).toHaveAttribute('href','/admin/ai-usage');
  });

  it('keeps media navigation internal without legacy environment configuration', () => {
    renderSidebar();
    expect(screen.getByRole('link', { name: /^Medios$/i })).toHaveAttribute('href', '/medios');
  });
});
