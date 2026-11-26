import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SearchPage from '@/app/search/page';

const state = vi.hoisted(() => ({ user: null as { uid: string } | null, loading: false }));
const search = vi.hoisted(() => vi.fn());
vi.mock('@/context/AuthContext', () => ({ useAuth: () => state }));
vi.mock('@/hooks/useNewsSearch', () => ({ useNewsSearch: (...args: unknown[]) => search(...args) }));
vi.mock('@/components/search-bar', () => ({ SearchBar: () => <div>Search form</div> }));

describe('Search page guest access', () => {
  beforeEach(() => {
    state.user = null;
    state.loading = false;
    search.mockReturnValue({ data: null, isLoading: false, error: null, isFetching: false });
  });

  it('offers login without mounting or executing the search hook for guests', () => {
    render(<SearchPage />);
    expect(screen.getByRole('heading', { name: 'Búsqueda de noticias' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Iniciar sesión/ })).toHaveAttribute('href', '/login');
    expect(search).not.toHaveBeenCalled();
  });

  it('does not execute search while the session is resolving', () => {
    state.loading = true;
    render(<SearchPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(search).not.toHaveBeenCalled();
  });

  it('preserves authenticated search', () => {
    state.user = { uid: 'reader' };
    render(<SearchPage />);
    expect(search).toHaveBeenCalled();
    expect(screen.getByText('Search form')).toBeInTheDocument();
  });
});
