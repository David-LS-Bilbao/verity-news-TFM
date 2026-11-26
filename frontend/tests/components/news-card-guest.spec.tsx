import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NewsCard } from '@/components/news-card';
import type { NewsArticle } from '@/lib/api';

const state = vi.hoisted(() => ({ user: null as { uid: string } | null, getToken: vi.fn() }));
const push = vi.hoisted(() => vi.fn());
const favorite = vi.hoisted(() => vi.fn());
vi.mock('@/context/AuthContext', () => ({ useAuth: () => state }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/api', () => ({ toggleFavorite: (...args: unknown[]) => favorite(...args) }));
const article = {
  id: '3fa85f64-5717-4562-b3fc-2c963f66afa6', title: 'Public news', description: 'Public preview',
  source: 'Public source', publishedAt: '2026-11-14T10:00:00Z', url: 'https://example.com/news',
  urlToImage: null, analyzedAt: null, biasScore: null, isFavorite: false,
} as NewsArticle;

describe('News card guest favorites', () => {
  beforeEach(() => {
    state.user = null;
    state.getToken.mockResolvedValue('reader-token');
    favorite.mockResolvedValue({ data: { isFavorite: true } });
  });

  it('keeps public article links and invites guests to log in before saving a favorite', () => {
    render(<NewsCard article={article} />);
    expect(screen.getByRole('link', { name: 'Public news' })).toHaveAttribute('href', article.url);
    expect(screen.getByText('Public preview')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Inicia sesión para guardar favoritos' }));
    expect(push).toHaveBeenCalledWith('/login');
    expect(state.getToken).not.toHaveBeenCalled();
    expect(favorite).not.toHaveBeenCalled();
  });

  it('opens the original article directly in another tab while keeping Verity available', () => {
    render(<NewsCard article={{ ...article, urlToImage: 'https://example.com/image.jpg' }} />);
    const titleAndImage = screen.getAllByRole('link', { name: 'Public news' });
    expect(titleAndImage).toHaveLength(2);
    for (const link of [...titleAndImage, screen.getByRole('link', { name: 'Leer en el medio' })]) {
      expect(link).toHaveAttribute('href', article.url);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    expect(screen.getByRole('link', { name: 'Analizar con IA' })).toHaveAttribute('href', '/login');
    expect(state.getToken).not.toHaveBeenCalled();
    expect(favorite).not.toHaveBeenCalled();
  });

  it.each(['javascript:alert(1)', 'data:text/html,unsafe', ''])('does not navigate guests to an unsafe or missing original URL: %s', (url) => {
    render(<NewsCard article={{ ...article, url }} />);
    expect(screen.getByRole('link', { name: 'Public news' })).toHaveAttribute('href', '/news/' + article.id);
    expect(screen.queryByRole('link', { name: 'Leer en el medio' })).not.toBeInTheDocument();
  });

  it('keeps signed-in readers on the Verity article detail', () => {
    state.user = { uid: 'reader' };
    render(<NewsCard article={article} />);
    const link = screen.getByRole('link', { name: 'Public news' });
    expect(link).toHaveAttribute('href', '/news/' + article.id);
    expect(link).not.toHaveAttribute('target');
    expect(screen.queryByRole('link', { name: 'Analizar con IA' })).not.toBeInTheDocument();
  });

  it('preserves authenticated favorite writes', async () => {
    state.user = { uid: 'reader' };
    render(<NewsCard article={article} />);
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como favorito' }));
    await waitFor(() => expect(favorite).toHaveBeenCalledWith(article.id, 'reader-token'));
    expect(push).not.toHaveBeenCalled();
  });
  it('does not carry optimistic favorite state from reader A through guest mode into reader B', async () => {
    state.user = { uid: 'reader-a' };
    const view = render(<NewsCard article={article} />);
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como favorito' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Quitar de favoritos' })).toBeEnabled());
    state.user = null;
    view.rerender(<NewsCard article={article} />);
    const guestFavorite = screen.getByRole('button', { name: 'Inicia sesión para guardar favoritos' });
    expect(guestFavorite.querySelector('svg')).not.toHaveClass('fill-red-500');
    state.user = { uid: 'reader-b' };
    view.rerender(<NewsCard article={article} />);
    expect(screen.getByRole('button', { name: 'Marcar como favorito' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Quitar de favoritos' })).not.toBeInTheDocument();
  });

  it('ignores a pending favorite response after logout and a different reader login', async () => {
    let finish!: (value: { data: { isFavorite: boolean } }) => void;
    favorite.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const onFavoriteToggle = vi.fn();
    state.user = { uid: 'reader-a' };
    const view = render(<NewsCard article={article} onFavoriteToggle={onFavoriteToggle} />);
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como favorito' }));
    await waitFor(() => expect(favorite).toHaveBeenCalledTimes(1));
    state.user = null;
    view.rerender(<NewsCard article={article} onFavoriteToggle={onFavoriteToggle} />);
    state.user = { uid: 'reader-b' };
    view.rerender(<NewsCard article={article} onFavoriteToggle={onFavoriteToggle} />);
    expect(screen.getByRole('button', { name: 'Marcar como favorito' })).toBeEnabled();
    await act(async () => { finish({ data: { isFavorite: true } }); });
    expect(onFavoriteToggle).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Marcar como favorito' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Quitar de favoritos' })).not.toBeInTheDocument();
  });

  it('does not write a favorite when token resolution completes after logout', async () => {
    let finishToken!: (value: string) => void;
    state.getToken.mockReturnValue(new Promise(resolve => { finishToken = resolve; }));
    state.user = { uid: 'reader-a' };
    const view = render(<NewsCard article={article} />);
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como favorito' }));
    expect(state.getToken).toHaveBeenCalledTimes(1);
    state.user = null;
    view.rerender(<NewsCard article={article} />);
    await act(async () => { finishToken('old-reader-token'); });
    expect(favorite).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Inicia sesión para guardar favoritos' })).toBeEnabled();
  });

  it('does not keep a pending button disabled after the same reader signs out and back in', async () => {
    let finish!: (value: { data: { isFavorite: boolean } }) => void;
    favorite.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    state.user = { uid: 'reader-a' };
    const view = render(<NewsCard article={article} />);
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como favorito' }));
    await waitFor(() => expect(favorite).toHaveBeenCalledTimes(1));
    state.user = null;
    view.rerender(<NewsCard article={article} />);
    state.user = { uid: 'reader-a' };
    view.rerender(<NewsCard article={article} />);
    expect(screen.getByRole('button', { name: 'Marcar como favorito' })).toBeEnabled();
    await act(async () => { finish({ data: { isFavorite: true } }); });
    expect(screen.getByRole('button', { name: 'Marcar como favorito' })).toBeEnabled();
  });

});
