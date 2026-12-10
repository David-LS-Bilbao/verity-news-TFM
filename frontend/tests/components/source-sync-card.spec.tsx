import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
const state = vi.hoisted(() => ({ isAdmin: false, synchronize: vi.fn() }));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => state }));
vi.mock('@/hooks/useNews', () => ({ useGlobalRefresh: () => state.synchronize }));
import { SourceSyncCard } from '@/components/profile/source-sync-card';

describe('Source synchronization in the administrator profile', () => {
  beforeEach(() => {
    state.isAdmin = false;
    state.synchronize.mockReset().mockResolvedValue({ data: { totalNewArticles: 3 } });
  });

  it('does not offer or trigger synchronization for a reader', () => {
    render(<SourceSyncCard />);
    expect(screen.queryByRole('button', { name: 'Sincronizar fuentes' })).not.toBeInTheDocument();
    expect(state.synchronize).not.toHaveBeenCalled();
  });

  it('runs only after an administrator explicitly requests it', async () => {
    state.isAdmin = true;
    render(<SourceSyncCard />);
    expect(state.synchronize).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizar fuentes' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('3 noticias nuevas'));
    expect(state.synchronize).toHaveBeenCalledOnce();
  });

  it('reports denied or unavailable synchronization without claiming success', async () => {
    state.isAdmin = true;
    state.synchronize.mockRejectedValueOnce(new Error('HTTP 403'));
    render(<SourceSyncCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizar fuentes' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron sincronizar'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sincronizar fuentes' })).toBeEnabled();
  });
});
