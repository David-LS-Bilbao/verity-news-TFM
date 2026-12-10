/**
 * Tests for Home Page (page.tsx) - Infinite Scroll + Topics
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Home from '@/app/page';
import type { NewsArticle } from '@/lib/api';
import { BackendStatusProvider } from '@/hooks/useBackendStatus';

// =========================================================================
// MOCKS
// =========================================================================

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    prefetch: vi.fn(),
  }),
  useSearchParams: () => ({
    get: (key: string) => mockSearchParams.get(key),
  }),
}));

const mockUseAuth = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUseNewsInfinite = vi.fn();

vi.mock('@/hooks/useNewsInfinite', () => ({
  useNewsInfinite: (params: Parameters<typeof import('@/hooks/useNewsInfinite').useNewsInfinite>[0]) => mockUseNewsInfinite(params),
}));

const mockUseInvalidateNews = vi.fn();
const mockReaderRefresh = vi.fn();

vi.mock('@/hooks/useNews', () => ({
  useInvalidateNews: () => mockUseInvalidateNews,
  useNewsRefresh: () => ({ refresh: mockReaderRefresh, isRefreshing: false }),
}));

const mockUseDashboardStats = vi.fn();

vi.mock('@/hooks/useDashboardStats', () => ({
  useDashboardStats: () => mockUseDashboardStats(),
}));

const mockGroupArticlesByDate = vi.fn();

vi.mock('@/lib/date-utils', () => ({
  groupArticlesByDate: (articles: NewsArticle[]) => mockGroupArticlesByDate(articles),
}));

vi.mock('react-intersection-observer', () => ({
  useInView: () => ({
    ref: vi.fn(),
    inView: false,
  }),
}));

vi.mock('@/components/news/news-grid', () => ({
  NewsGrid: ({ articles }: { articles: NewsArticle[] }) => (
    <div data-testid="news-grid" data-count={articles.length} />
  ),
}));

vi.mock('@/components/date-separator', () => ({
  DateSeparator: ({ label, articleCount }: { label: string; articleCount: number }) => (
    <div data-testid="date-separator" data-label={label} data-count={articleCount} />
  ),
}));

vi.mock('@/components/layout', () => ({
  Sidebar: () => <div data-testid="sidebar" />,
  DashboardDrawer: () => <div data-testid="dashboard-drawer" />,
}));

vi.mock('@/components/sources-drawer', () => ({
  SourcesDrawer: () => <div data-testid="sources-drawer" />,
}));

vi.mock('@/components/general-chat-drawer', () => ({
  GeneralChatDrawer: () => <div data-testid="general-chat-drawer" />,
}));

vi.mock('@/components/search-bar', () => ({
  SearchBar: () => <div data-testid="search-bar" />,
}));

vi.mock('@/components/ui/scroll-to-top', () => ({
  ScrollToTop: () => <div data-testid="scroll-to-top" />,
}));

// =========================================================================
// TEST DATA
// =========================================================================

const createMockArticle = (id: string, overrides?: Partial<NewsArticle>): NewsArticle => ({
  id,
  title: `Mock Article ${id}`,
  description: `Description for article ${id}`,
  content: `Content for article ${id}`,
  source: 'Mock Source',
  url: `https://example.com/article-${id}`,
  urlToImage: `https://example.com/image-${id}.jpg`,
  author: 'Mock Author',
  publishedAt: '2026-02-10T10:00:00.000Z',
  category: 'general',
  language: 'es',
  summary: `Summary for article ${id}`,
  biasScore: 0.5,
  analysis: {
    summary: `Analysis summary for article ${id}`,
    biasScore: 0.5,
    biasRaw: 0,
    biasIndicators: [],
    clickbaitScore: 30,
    reliabilityScore: 0.8,
    sentiment: 'neutral',
    mainTopics: [],
    factCheck: {
      claims: [],
      verdict: 'SupportedByArticle',
      reasoning: 'Mock fact check reasoning',
    },
  },
  analyzedAt: '2026-02-10T10:00:00.000Z',
  isFavorite: false,
  ...overrides,
});

const buildInfiniteData = (articles: NewsArticle[], total?: number) => ({
  pages: [
    {
      data: articles,
      pagination: {
        total: total ?? articles.length,
        limit: 20,
        offset: 0,
        hasMore: false,
      },
    },
  ],
  pageParams: [0],
});

// =========================================================================
// TEST SUITE
// =========================================================================

describe('Home Page - Infinite Scroll', () => {
  const originalFetch = global.fetch;

  const renderWithProviders = () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <BackendStatusProvider>
          <Home />
        </BackendStatusProvider>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockReaderRefresh.mockResolvedValue(undefined);
    mockSearchParams.delete('topic');

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    mockUseAuth.mockReturnValue({
      user: { uid: 'user-1', email: 'test@example.com' },
      loading: false,
    });

    mockUseDashboardStats.mockReturnValue({
      data: {
        totalArticles: 100,
        analyzedCount: 80,
        coverage: 80,
        biasDistribution: { left: 0, neutral: 0, right: 0 },
      },
    });

    mockUseNewsInfinite.mockReturnValue({
      data: buildInfiniteData([createMockArticle('1')]),
      isLoading: false,
      isFetching: false,
      isFetchingNextPage: false,
      isError: false,
      error: null,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
    });

    mockGroupArticlesByDate.mockReturnValue([
      {
        label: 'Hoy',
        date: '2026-02-10',
        articles: [createMockArticle('1')],
      },
    ]);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('muestra loading cuando auth esta verificando', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: true,
    });

    renderWithProviders();

    expect(screen.getByText(/Cargando Verity/i)).toBeInTheDocument();
    expect(screen.getByText(/Verificando sesi[oó]n/i)).toBeInTheDocument();
  });

  it('permite consultar noticias como invitado sin redirigir al login ni montar funciones privadas', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    renderWithProviders();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Verity News' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Modo invitado' })).toBeInTheDocument();
    expect(screen.getByText('Inicia sesión para solicitar análisis y conversar con la IA sobre esta noticia.')).toBeInTheDocument();
    expect(screen.getByText('Puedes seguir consultando noticias y explorando medios sin registrarte.')).toBeInTheDocument();
    expect(screen.getByTestId('news-grid')).toBeInTheDocument();
    expect(screen.queryByTestId('general-chat-drawer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sources-drawer')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión o registrarse' })).toHaveAttribute('href', '/login');
  });

  it.each(['favorites', 'local'])('pide sesión en el tema personal %s sin mostrar datos privados', (topic) => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    mockSearchParams.set('topic', topic);
    renderWithProviders();
    expect(screen.getByRole('heading', { name: 'Inicia sesión para continuar' })).toBeInTheDocument();
    expect(screen.queryByTestId('news-grid')).not.toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('permite filtrar un tema público sin sesión', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    mockSearchParams.set('topic', 'economia');
    renderWithProviders();
    expect(mockUseNewsInfinite).toHaveBeenCalledWith({ category: 'economia', limit: 20 });
    expect(screen.getByTestId('news-grid')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('keeps saved headlines visible while RSS remains pending', () => {
    mockUseNewsInfinite.mockReturnValue({ ...mockUseNewsInfinite(), isCheckingFreshness: true });
    renderWithProviders();
    expect(screen.getByTestId('news-grid')).toBeInTheDocument();
    expect(screen.getByText('Comprobando noticias recientes…')).toBeInTheDocument();
    expect(screen.queryByText(/No hay noticias/)).not.toBeInTheDocument();
  });

  it('offers new headlines without replacing the current reading list', async () => {
    mockSearchParams.set('topic', 'espana');
    mockUseNewsInfinite.mockReturnValue({ ...mockUseNewsInfinite(), hasFreshNews: true });
    renderWithProviders();
    expect(screen.getByTestId('news-grid')).toBeInTheDocument();
    expect(screen.getByText('Hay noticias nuevas disponibles.')).toBeInTheDocument();
    expect(mockReaderRefresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver novedades' }));
    await waitFor(() => expect(mockReaderRefresh).toHaveBeenCalledWith('espana'));
  });

  it('shows progress for an empty category while RSS is pending', () => {
    mockUseNewsInfinite.mockReturnValue({ ...mockUseNewsInfinite(), data: buildInfiniteData([]), isCheckingFreshness: true });
    renderWithProviders();
    expect(screen.getByText('Buscando las primeras noticias…')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /No hay noticias/ })).not.toBeInTheDocument();
  });

  it('keeps saved headlines and reports a background RSS failure', () => {
    mockUseNewsInfinite.mockReturnValue({ ...mockUseNewsInfinite(), freshnessUnavailable: true });
    renderWithProviders();
    expect(screen.getByTestId('news-grid')).toBeInTheDocument();
    expect(screen.getByText(/No se pudieron comprobar las novedades/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled();
  });

  it('muestra estado de error cuando falla la carga', async () => {
    mockUseNewsInfinite.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isFetchingNextPage: false,
      isError: true,
      error: new Error('Failed to fetch news'),
      fetchNextPage: vi.fn(),
      hasNextPage: false,
    });

    renderWithProviders();

    expect(await screen.findByText(/Error al cargar las noticias/i)).toBeInTheDocument();
    expect(await screen.findByText(/Failed to fetch news/i)).toBeInTheDocument();
    expect(await screen.findByText(/http:\/\/localhost:3000/i)).toBeInTheDocument();
  });

  it.each([
    { topic: 'general', message: /No hay noticias de/i },
    { topic: 'espana', message: 'No hay noticias nacionales' },
  ])('muestra empty state para topic $topic', async ({ topic, message }) => {
    mockSearchParams.set('topic', topic);
    mockUseNewsInfinite.mockReturnValue({
      data: buildInfiniteData([], 0),
      isLoading: false,
      isFetching: false,
      isFetchingNextPage: false,
      isError: false,
      error: null,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
    });

    renderWithProviders();

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('muestra empty state para favoritos', async () => {
    mockSearchParams.set('topic', 'favorites');

    mockUseNewsInfinite.mockReturnValue({
      data: buildInfiniteData([], 0),
      isLoading: false,
      isFetching: false,
      isFetchingNextPage: false,
      isError: false,
      error: null,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
    });

    renderWithProviders();

    expect(await screen.findByText(/No tienes favoritos todav[ií]a/i)).toBeInTheDocument();
    expect(await screen.findByText(/Marca noticias como favoritas/i)).toBeInTheDocument();
  });

  it('renderiza noticias agrupadas y contador', () => {
    const articles = [
      createMockArticle('1', { title: 'Noticia 1' }),
      createMockArticle('2', { title: 'Noticia 2' }),
    ];

    mockUseNewsInfinite.mockReturnValue({
      data: buildInfiniteData(articles, 2),
      isLoading: false,
      isFetching: false,
      isFetchingNextPage: false,
      isError: false,
      error: null,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
    });

    mockGroupArticlesByDate.mockReturnValue([
      {
        label: 'Hoy',
        date: '2026-02-10',
        articles,
      },
    ]);

    renderWithProviders();

    expect(screen.getByText(/Mostrando 2 de 2/i)).toBeInTheDocument();

    const separators = screen.getAllByTestId('date-separator');
    expect(separators).toHaveLength(1);

    const grids = screen.getAllByTestId('news-grid');
    expect(grids).toHaveLength(1);
    expect(grids[0]).toHaveAttribute('data-count', '2');
  });

  it.each([
    { topic: 'economia', title: 'Economía' },
    { topic: 'espana', title: 'Noticias nacionales' },
  ])('usa el topic $topic de la URL sin cambiar su slug', ({ topic, title }) => {
    mockSearchParams.set('topic', topic);

    renderWithProviders();

    expect(mockUseNewsInfinite).toHaveBeenCalledWith(
      expect.objectContaining({
        category: topic,
        limit: 20,
      })
    );
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
  });
  it('changes the data query with the URL without rendering the previous topic first', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tree = () => (
      <QueryClientProvider client={queryClient}>
        <BackendStatusProvider><Home /></BackendStatusProvider>
      </QueryClientProvider>
    );
    const { rerender } = render(tree());
    mockUseNewsInfinite.mockClear();
    mockSearchParams.set('topic', 'economia');
    rerender(tree());
    expect(mockUseNewsInfinite).toHaveBeenCalled();
    expect(mockUseNewsInfinite.mock.calls.every(([params]) => params.category === 'economia')).toBe(true);
  });

});
