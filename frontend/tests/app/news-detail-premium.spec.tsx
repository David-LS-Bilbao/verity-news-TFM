import type { ComponentProps } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NewsDetailPage from '@/app/news/[id]/page';
import { APIError, type NewsArticle } from '@/lib/api';

let mockAnalyzeIntent = false;
let mockUser: { uid: string; email: string } | null = { uid: 'user-1', email: 'test@example.com' };
let mockAuthLoading = false;
const mockNewsChatRender = vi.fn();
const mockPush = vi.fn();
const mockAnalyzeArticleWithMode = vi.fn();
const mockUseArticle = vi.fn();
const mockUseEntitlements = vi.fn();
const mockUseProfile = vi.fn();
const mockGetToken = vi.fn();

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: '3fa85f64-5717-4562-b3fc-2c963f66afa6' }),
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: () => mockAnalyzeIntent ? 'true' : null,
  }),
}));

vi.mock('next/image', () => ({
  default: (props: ComponentProps<'img'>) => <img {...props} />,
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    loading: mockAuthLoading,
    getToken: mockGetToken,
  }),
}));

vi.mock('@/hooks/useArticle', () => ({
  useArticle: () => mockUseArticle(),
}));

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => mockUseEntitlements(),
}));

vi.mock('@/hooks/useProfile', () => ({
  useProfile: () => mockUseProfile(),
}));

vi.mock('@/components/deep-analysis-panel', () => ({
  DeepAnalysisPanel: ({ sections }: { sections: unknown }) => <div data-testid="deep-panel">{JSON.stringify(sections)}</div>,
}));

vi.mock('@/components/deep-analysis-redeem-sheet', () => ({
  DeepAnalysisRedeemSheet: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="promo-modal">promo-modal</div> : null,
}));

vi.mock('@/components/news-chat-drawer', () => ({
  NewsChatDrawer: () => { mockNewsChatRender(); return null; },
}));

vi.mock('@/components/general-chat-drawer', () => ({
  GeneralChatDrawer: () => null,
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    analyzeArticleWithMode: (...args: Parameters<typeof import('@/lib/api').analyzeArticleWithMode>) => mockAnalyzeArticleWithMode(...args),
  };
});

const mockArticle = {
  id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  title: 'Articulo test',
  description: 'Descripcion test',
  content: 'Contenido suficientemente largo para render de analisis.',
  url: 'https://example.com/test',
  urlToImage: null,
  source: 'Fuente Test',
  author: 'Autor Test',
  publishedAt: '2026-02-17T10:00:00.000Z',
  category: 'general',
  language: 'es',
  summary: 'Resumen previo',
  biasScore: 0.2,
  analysis: {
    summary: 'Resumen IA',
    biasScore: 0.2,
    biasRaw: 0,
    biasIndicators: [],
    clickbaitScore: 10,
    reliabilityScore: 90,
    sentiment: 'neutral',
    mainTopics: [],
    factCheck: { claims: [], verdict: 'SupportedByArticle', reasoning: '' },
  },
  analyzedAt: '2026-02-17T10:00:00.000Z',
  isFavorite: true,
} satisfies NewsArticle;

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const page = () => (
    <QueryClientProvider client={queryClient}>
      <NewsDetailPage />
    </QueryClientProvider>
  );
  const view = render(page());

  return {
    ...view,
    queryClient,
    rerenderPage: () => view.rerender(page()),
  };
}

function mockArticleResponse(article: NewsArticle) {
  mockUseArticle.mockReturnValue({ data: article, isLoading: false, isError: false, error: null });
}

describe('NewsDetailPage premium gating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyzeIntent = false;
    mockUser = { uid: 'user-1', email: 'test@example.com' };
    mockAuthLoading = false;

    mockGetToken.mockResolvedValue('jwt-token');

    mockUseArticle.mockReturnValue({
      data: mockArticle,
      isLoading: false,
      isError: false,
      error: null,
    });

    mockUseEntitlements.mockReturnValue({
      entitlements: { deepAnalysis: false },
      loading: false,
      redeeming: false,
      redeem: vi.fn(),
      refetch: vi.fn(),
    });

    mockUseProfile.mockReturnValue({
      profile: { plan: 'FREE' },
      loading: false,
      saving: false,
      authToken: '',
      save: vi.fn(),
    });

    mockAnalyzeArticleWithMode.mockResolvedValue({
      data: {
        scrapedContentLength: 1200,
      },
    });
  });

  it.each([
    ['FREE', false, false, false, false],
    ['PREMIUM', false, false, false, true],
    ['FREE', true, false, false, true],
    ['PREMIUM', false, true, false, false],
    ['PREMIUM', false, false, true, false],
  ] as const)('projects cached deep panel for %s entitlement=%s profileLoading=%s entitlementLoading=%s', (plan, entitlement, profileLoading, entitlementLoading, visible) => {
    mockUseProfile.mockReturnValue({ profile: { plan }, loading: profileLoading });
    mockUseEntitlements.mockReturnValue({ entitlements: { deepAnalysis: entitlement }, loading: entitlementLoading });
    mockUseArticle.mockReturnValue({ data: { ...mockArticle, analysis: { ...mockArticle.analysis, analysisModeUsed: 'deep', deep: { sections: { known: ['DEEP_PRIVATE'], unknown: ['No contrastado'], quotes: ['Cita'], risks: ['Interpretacion'] } } } }, isLoading: false, isError: false, error: null });
    renderPage();
    if (visible) expect(screen.getByTestId('deep-panel')).toHaveTextContent('DEEP_PRIVATE');
    else { expect(screen.queryByTestId('deep-panel')).not.toBeInTheDocument(); expect(screen.queryByText(/DEEP_PRIVATE/)).not.toBeInTheDocument(); }
    expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
  });

  it.each([
    ['previous', 'Análisis anterior'],
    ['unversioned', 'Versión no registrada'],
  ] as const)('shows the readable analysis with freshness %s without requesting refresh on entry', async (analysisFreshness, label) => {
    vi.useFakeTimers();
    try {
      mockAnalyzeIntent = true;
      mockArticleResponse({ ...mockArticle, analysisFreshness, isFavorite: false });
      renderPage();
      await act(async () => { await vi.advanceTimersByTimeAsync(1800); });

      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText('Resumen previo')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Actualizar análisis' })).toBeEnabled();
      expect(mockGetToken).not.toHaveBeenCalled();
      expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['current', mockArticle],
    [undefined, mockArticle],
    ['previous', { ...mockArticle, summary: null, biasScore: null, analysis: null, isFavorite: false }],
  ] as const)('does not offer refresh for freshness %s when current, absent or masked', (analysisFreshness, article) => {
    mockArticleResponse({ ...article, analysisFreshness });
    renderPage();

    expect(screen.queryByText('Análisis anterior')).not.toBeInTheDocument();
    expect(screen.queryByText('Versión no registrada')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actualizar análisis' })).not.toBeInTheDocument();
    expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
  });

  it.each([
    ['deep', 'PREMIUM', false, false, 'standard', 'deep'],
    ['deep', 'FREE', true, false, 'standard', 'deep'],
    ['deep', 'FREE', false, false, 'moderate', 'standard'],
    ['deep', 'PREMIUM', false, true, 'moderate', 'standard'],
    ['low_cost', 'PREMIUM', false, false, 'low_cost', 'standard'],
  ] as const)('refreshes %s for %s with entitlement=%s loading=%s using %s/%s',
    async (analysisModeUsed, plan, deepAnalysis, loading, costMode, depth) => {
      const user = userEvent.setup();
      mockArticleResponse({
        ...mockArticle,
        analysisFreshness: 'unversioned',
        analysis: { ...mockArticle.analysis, analysisModeUsed },
      });
      mockUseProfile.mockReturnValue({ profile: { plan }, loading: false });
      mockUseEntitlements.mockReturnValue({ entitlements: { deepAnalysis }, loading });
      renderPage();

      await user.click(screen.getByRole('button', { name: 'Actualizar análisis' }));

      expect(mockAnalyzeArticleWithMode).toHaveBeenCalledExactlyOnceWith(
        mockArticle.id, 'jwt-token', costMode, depth, { refresh: true },
      );
    },
  );

  it('posts the explicit refresh flag and invalidates the article and news on success', async () => {
    const user = userEvent.setup();
    const api = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
    mockAnalyzeArticleWithMode.mockImplementationOnce(api.analyzeArticleWithMode);
    mockArticleResponse({ ...mockArticle, analysisFreshness: 'previous' });
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({ success: true, data: { scrapedContentLength: 1200 } }),
    );

    try {
      const { queryClient, rerenderPage } = renderPage();
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
      await user.click(screen.getByRole('button', { name: 'Actualizar análisis' }));

      expect(fetch).toHaveBeenCalledTimes(1);
      const [url, request] = fetch.mock.calls[0];
      expect(url).toMatch(/\/api\/analyze\/article$/);
      expect(request?.method).toBe('POST');
      expect(JSON.parse(String(request?.body))).toEqual({
        articleId: mockArticle.id,
        analysisMode: 'moderate',
        mode: 'standard',
        refresh: true,
      });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['article', mockArticle.id] });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['news'] });

      mockArticleResponse({ ...mockArticle, analysisFreshness: 'current', summary: 'Resumen actualizado' });
      rerenderPage();
      expect(screen.getByText('Resumen actualizado')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Actualizar análisis' })).not.toBeInTheDocument();
    } finally {
      fetch.mockRestore();
    }
  });

  it.each([
    [new Error('Network request failed'), 'No se pudo actualizar el análisis. Inténtalo de nuevo.'],
    [new APIError('Another request is active', 'ANALYSIS_IN_PROGRESS'), 'Ya hay una actualización del análisis en curso. Inténtalo de nuevo en unos segundos.'],
  ])('preserves the previous result through a pending and failed refresh (%s)', async (error, message) => {
    const user = userEvent.setup();
    let rejectRefresh!: (reason: Error) => void;
    mockAnalyzeArticleWithMode.mockReturnValueOnce(new Promise((_, reject) => { rejectRefresh = reject; }));
    mockArticleResponse({ ...mockArticle, analysisFreshness: 'previous' });
    const { queryClient } = renderPage();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await user.dblClick(screen.getByRole('button', { name: 'Actualizar análisis' }));
    expect(mockAnalyzeArticleWithMode).toHaveBeenCalledTimes(1);
    const pendingButton = screen.getByRole('button', { name: 'Actualizando análisis…' });
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Análisis anterior')).toBeInTheDocument();
    expect(screen.getByText('Resumen previo')).toBeInTheDocument();

    await act(async () => { rejectRefresh(error); });

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(screen.getByText('Resumen previo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actualizar análisis' })).toBeEnabled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('enforces a server-confirmed paywall and reloads article access after refresh', async () => {
    const user = userEvent.setup();
    mockArticleResponse({ ...mockArticle, analysisFreshness: 'previous' });
    mockAnalyzeArticleWithMode.mockRejectedValueOnce(new APIError('Paywall', 'PAYWALL_BLOCKED'));
    const { queryClient } = renderPage();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await user.click(screen.getByRole('button', { name: 'Actualizar análisis' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/no se puede realizar el analisis sin el texto completo/i);
    expect(screen.queryByText('Resumen previo')).not.toBeInTheDocument();
    expect(screen.queryByText(mockArticle.content)).not.toBeInTheDocument();
    expect(screen.queryByText('Análisis anterior')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actualizar análisis' })).not.toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: ['article', mockArticle.id] });
  });

  it('premium user can run deep analysis without opening promo modal', async () => {
    const user = userEvent.setup();
    mockUseProfile.mockReturnValue({
      profile: { plan: 'PREMIUM' },
      loading: false,
      saving: false,
      authToken: '',
      save: vi.fn(),
    });

    renderPage();

    const deepButton = screen.getByRole('button', { name: /analisis profundo/i });
    await user.click(deepButton);

    await waitFor(() => {
      expect(mockAnalyzeArticleWithMode).toHaveBeenCalledWith(
        mockArticle.id,
        'jwt-token',
        'standard',
        'deep'
      );
    });
    expect(screen.queryByTestId('promo-modal')).not.toBeInTheDocument();
  });

  it('free user shows premium-required message on deep click and does not open promo modal', async () => {
    const user = userEvent.setup();

    renderPage();

    expect(screen.queryByText(/^Solo para usuarios Premium$/, { selector: 'p' })).not.toBeInTheDocument();

    const deepButton = screen.getByRole('button', { name: /solo para usuarios premium/i });
    await user.click(deepButton);

    expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/^Solo para usuarios Premium$/, { selector: 'p' })
    ).toBeInTheDocument();
    expect(screen.queryByTestId('promo-modal')).not.toBeInTheDocument();
  });
  it('reveals cached analysis once when the existing reveal interval ends', async () => {
    vi.useFakeTimers();
    try {
      mockAnalyzeIntent = true;
      renderPage();
      expect(screen.queryByText('Resumen previo')).not.toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(1800); });
      expect(screen.getByText('Resumen previo')).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(1800); });
      expect(screen.getByText('Resumen previo')).toBeInTheDocument();
      expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it('automatic analysis waits for the token and dispatches once across rerenders', async () => {
    mockAnalyzeIntent = true;
    let resolveToken!: (token: string) => void;
    mockGetToken.mockReturnValue(new Promise<string>(resolve => { resolveToken = resolve; }));
    mockUseArticle.mockReturnValue({ data: { ...mockArticle, analyzedAt: null, isFavorite: false }, isLoading: false, isError: false, error: null });
    const view = renderPage();
    expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
    await act(async () => { resolveToken('automatic-token'); });
    await waitFor(() => expect(mockAnalyzeArticleWithMode).toHaveBeenCalledTimes(1));
    expect(mockAnalyzeArticleWithMode).toHaveBeenCalledWith(mockArticle.id, 'automatic-token', 'moderate', 'standard');
    expect(mockGetToken).toHaveBeenCalledTimes(1);
    view.rerender(<QueryClientProvider client={new QueryClient()}><NewsDetailPage /></QueryClientProvider>);
    await act(async () => {});
    expect(mockAnalyzeArticleWithMode).toHaveBeenCalledTimes(1);
  });

  it('shows only public metadata, preview and original source for a guest, even if private data is cached', () => {
    mockUser = null;
    mockArticleResponse({ ...mockArticle, analysisFreshness: 'previous' });
    renderPage();
    expect(screen.getByRole('heading', { name: 'Articulo test' })).toBeInTheDocument();
    expect(screen.getByText('Descripcion test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Leer noticia completa en Fuente Test/ })).toHaveAttribute('href', 'https://example.com/test');
    expect(screen.getByRole('link', { name: /^Iniciar sesión/ })).toHaveAttribute('href', '/login');
    expect(screen.queryByText(mockArticle.content)).not.toBeInTheDocument();
    expect(screen.queryByText('Resumen previo')).not.toBeInTheDocument();
    expect(screen.queryByText('Análisis de Verity AI')).not.toBeInTheDocument();
    expect(screen.queryByText('Análisis anterior')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /analizar|profundo|actualizar/i })).not.toBeInTheDocument();
    expect(mockNewsChatRender).not.toHaveBeenCalled();
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it('does not request a token or auto-analyze for guest direct links with analyze=true', async () => {
    mockUser = null;
    mockAnalyzeIntent = true;
    mockUseArticle.mockReturnValue({ data: { ...mockArticle, analyzedAt: null, isFavorite: false }, isLoading: false, isError: false, error: null });
    renderPage();
    await act(async () => {});
    expect(mockGetToken).not.toHaveBeenCalled();
    expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
    expect(mockNewsChatRender).not.toHaveBeenCalled();
    expect(screen.getByText('Descripcion test')).toBeInTheDocument();
  });

  it('waits for authentication resolution before showing account content or auto-analysis', async () => {
    mockAuthLoading = true;
    mockAnalyzeIntent = true;
    mockUseArticle.mockReturnValue({ data: { ...mockArticle, analyzedAt: null, isFavorite: false }, isLoading: false, isError: false, error: null });
    renderPage();
    await act(async () => {});
    expect(mockGetToken).not.toHaveBeenCalled();
    expect(mockAnalyzeArticleWithMode).not.toHaveBeenCalled();
    expect(screen.queryByText(mockArticle.content)).not.toBeInTheDocument();
    expect(mockNewsChatRender).not.toHaveBeenCalled();
  });

});

