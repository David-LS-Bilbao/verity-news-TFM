/**
 * AdBanner Tests - Freemium ads rendering
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AdBanner } from '@/components/ads/ad-banner';
import { AdSenseScript } from '@/components/ads/adsense-script';

// ============================================================================
// MOCKS
// ============================================================================

vi.mock('next/script', () => ({
  default: ({ src }: { src: string }) => <span data-testid="adsense-script" data-src={src} />,
}));

const mockUseAuth = vi.fn();
const mockUseProfile = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/hooks/useProfile', () => ({
  useProfile: (...args: Parameters<typeof import('@/hooks/useProfile').useProfile>) => mockUseProfile(...args),
}));

// ============================================================================
// TESTS
// ============================================================================

describe('AdBanner', () => {
  const originalEnable = process.env.NEXT_PUBLIC_ENABLE_ADSENSE;
  const originalClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { uid: 'user-1' },
      loading: false,
      getToken: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env.NEXT_PUBLIC_ENABLE_ADSENSE = originalEnable;
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = originalClient;
  });

  it('usuario PREMIUM no ve anuncios', () => {
    process.env.NEXT_PUBLIC_ENABLE_ADSENSE = 'true';
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = 'ca-pub-test';

    mockUseProfile.mockReturnValue({
      profile: { plan: 'PREMIUM' },
      loading: false,
    });

    const { container } = render(
      <AdBanner dataAdSlot="1234567890" format="auto" />
    );

    expect(container.firstChild).toBeNull();
  });

  it('usuario FREE en dev muestra placeholder', () => {
    process.env.NEXT_PUBLIC_ENABLE_ADSENSE = 'false';
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = 'ca-pub-test';

    mockUseProfile.mockReturnValue({
      profile: { plan: 'FREE' },
      loading: false,
    });

    render(<AdBanner dataAdSlot="1234567890" format="auto" />);

    expect(screen.getByText('Espacio Publicitario')).toBeDefined();
  });

  it('usuario FREE en prod muestra ins.adsbygoogle', () => {
    process.env.NEXT_PUBLIC_ENABLE_ADSENSE = 'true';
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = 'ca-pub-test';

    mockUseProfile.mockReturnValue({
      profile: { plan: 'FREE' },
      loading: false,
    });

    const { container } = render(
      <AdBanner dataAdSlot="1234567890" format="fluid" />
    );

    const ins = container.querySelector('ins.adsbygoogle');
    expect(ins).toBeDefined();
  });
  it('does not reuse stale ad eligibility while a new session is loading', () => {
    process.env.NEXT_PUBLIC_ENABLE_ADSENSE = 'true';
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = 'ca-pub-test';
    mockUseProfile.mockReturnValue({ profile: { plan: 'FREE' }, loading: false });
    const { rerender } = render(<AdSenseScript />);
    expect(screen.getByTestId('adsense-script')).toBeInTheDocument();

    mockUseAuth.mockReturnValue({ user: { uid: 'another-user' }, loading: true, getToken: vi.fn() });
    rerender(<AdSenseScript />);
    expect(screen.queryByTestId('adsense-script')).not.toBeInTheDocument();

    mockUseAuth.mockReturnValue({ user: { uid: 'another-user' }, loading: false, getToken: vi.fn() });
    mockUseProfile.mockReturnValue({ profile: { plan: 'PREMIUM' }, loading: false });
    rerender(<AdSenseScript />);
    expect(screen.queryByTestId('adsense-script')).not.toBeInTheDocument();
  });

  it('keeps the ad script disabled when the authenticated profile is unavailable', () => {
    process.env.NEXT_PUBLIC_ENABLE_ADSENSE = 'true';
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = 'ca-pub-test';
    mockUseProfile.mockReturnValue({ profile: undefined, loading: false });
    render(<AdSenseScript />);
    expect(screen.queryByTestId('adsense-script')).not.toBeInTheDocument();
  });

  it('initializes each mounted ad once and initializes a fresh ad after premium ends', () => {
    process.env.NEXT_PUBLIC_ENABLE_ADSENSE = 'true';
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = 'ca-pub-test';
    vi.stubGlobal('adsbygoogle', []);
    mockUseProfile.mockReturnValue({ profile: { plan: 'FREE' }, loading: false });
    const { rerender } = render(<AdBanner dataAdSlot="123" />);
    expect(window.adsbygoogle).toHaveLength(1);
    rerender(<AdBanner dataAdSlot="123" />);
    expect(window.adsbygoogle).toHaveLength(1);

    mockUseProfile.mockReturnValue({ profile: { plan: 'PREMIUM' }, loading: false });
    rerender(<AdBanner dataAdSlot="123" />);
    mockUseProfile.mockReturnValue({ profile: { plan: 'FREE' }, loading: false });
    rerender(<AdBanner dataAdSlot="123" />);
    expect(window.adsbygoogle).toHaveLength(2);
  });

});
