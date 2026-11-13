import { render, screen } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { AiUsageManagementPage } from '@/components/ai-usage/ai-usage-management-page';
const state = vi.hoisted(() => ({ isAdmin:false, pending:false, status:403, recheck:vi.fn() }));
const queries = vi.hoisted(() => ({ run:vi.fn(() => ({data:undefined, isLoading:false})) }));
vi.mock('@/hooks/useAdminAccess', () => ({useAdminAccess: () => state}));
vi.mock('@/context/AuthContext', () => ({useAuth: () => ({user:{uid:'ordinary'}, loading:false})}));
vi.mock('@/hooks/useAiUsage', () => ({ useAiUsageOverview:queries.run, useAiUsageRuns:queries.run,
  useAiUsagePrompts:queries.run, useAiUsageComparison:queries.run }));
beforeEach(() => {state.isAdmin=false;state.pending=false;state.status=403;queries.run.mockClear();});
describe('private Observer page', () => {
  it('does not mount the dashboard or query data for a signed-in ordinary user', () => {
    render(<AiUsageManagementPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('Acceso exclusivo');
    expect(queries.run).not.toHaveBeenCalled();
  });
  it('does not mount the dashboard while the role is being checked', () => {
    state.pending=true;render(<AiUsageManagementPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Verificando');
    expect(queries.run).not.toHaveBeenCalled();
  });
  it('distinguishes an identity outage and offers a retry without querying sources', () => {
    state.status=503;render(<AiUsageManagementPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo verificar');
    expect(screen.getByRole('button', {name:'Comprobar acceso'})).toBeInTheDocument();
    expect(queries.run).not.toHaveBeenCalled();
  });
});
