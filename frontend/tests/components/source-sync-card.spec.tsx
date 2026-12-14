import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ isAdmin: false, user: { uid: 'operator' } as { uid: string } | null }));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => state }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => state }));
import { SourceSyncCard } from '@/components/profile/source-sync-card';

describe('Source synchronization in the administrator profile', () => {
  it.each([false, true])('hides private navigation without an authorized user (admin %s)', admin => {
    state.isAdmin = admin;
    state.user = admin ? null : { uid: 'reader' };
    render(<SourceSyncCard />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('links to both audited catalogs without offering the retired global action', () => {
    state.isAdmin = true;
    state.user = { uid: 'operator' };
    render(<SourceSyncCard />);
    expect(screen.getByRole('link', { name: 'Consultar catálogo en Administración' })).toHaveAttribute('href', '/admin/sources');
    expect(screen.getByRole('link', { name: 'Gestionar medios de MBA' })).toHaveAttribute('href', '/admin/mba');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
