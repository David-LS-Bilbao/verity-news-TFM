import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { AiUsageManagementPage } from '@/components/ai-usage/ai-usage-management-page';
import type { AiUsageSourceState } from '@/lib/ai-usage';
const state = vi.hoisted(() => ({ isAdmin:false, pending:false, status:403, recheck:vi.fn() }));
const queries = vi.hoisted(() => ({
  run: vi.fn(() => ({ data: undefined, isLoading: false })),
  overview: undefined as unknown,
  comparison: undefined as unknown,
}));
vi.mock('@/hooks/useAdminAccess', () => ({useAdminAccess: () => state}));
vi.mock('@/context/AuthContext', () => ({useAuth: () => ({user:{uid:'ordinary'}, loading:false})}));
vi.mock('@/hooks/useAiUsage', () => ({
  useAiUsageOverview: () => ({ ...queries.run(), data: queries.overview }),
  useAiUsageRuns: queries.run,
  useAiUsagePrompts: queries.run,
  useAiUsageComparison: () => ({ ...queries.run(), data: queries.comparison }),
}));

beforeEach(() => {
  state.isAdmin = false;
  state.pending = false;
  state.status = 403;
  queries.run.mockClear();
  queries.overview = undefined;
  queries.comparison = undefined;
});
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

const sources: AiUsageSourceState[] = [
  { key: 'verity', label: 'Verity', available: true },
  { key: 'mba', label: 'Media Bias Atlas', available: true },
];

function showDashboard(
  sourceStatus: AiUsageSourceState[],
  tokenizedRuns: number | null,
  costedRuns: number
) {
  state.isAdmin = true;
  state.status = 200;

  const filters = { from: null, to: null };
  const sums = { totalTokens: 0, estimatedCostMicrosEur: '0' };
  queries.overview = {
    sources: sourceStatus,
    data: {
      filters,
      totals: {
        runs: 3, ...sums, promptTokens: 0, completionTokens: 0, avgLatencyMs: null,
        tokenizedRuns, costedRuns, latencyRuns: 0,
      },
      byStatus: [{ status: 'COMPLETED', runs: 3 }],
      byModule: [{ module: 'verity', runs: 3, ...sums }],
      byOperation: [
        { operationKey: 'analysis', runs: 2, ...sums },
        { operationKey: 'tagging', runs: 1, ...sums },
      ],
      byProviderModel: [
        { provider: 'provider-a', model: 'model-a', runs: 2, ...sums },
        { provider: 'provider-b', model: 'model-b', runs: 1, ...sums },
      ],
      recentErrors: [],
    },
  };
  queries.comparison = {
    sources: sourceStatus,
    data: {
      filters,
      byModule: [{
        module: 'verity', runs: 3, errorRuns: 0, errorRate: 0, ...sums,
        tokenizedRuns: tokenizedRuns ?? undefined, costedRuns, latencyRuns: 0, totalLatencyMs: '0',
        avgTokens: tokenizedRuns ? 0 : null, avgCostMicrosEur: costedRuns ? '0' : null, avgLatencyMs: null,
      }],
      byOperation: [],
      byProvider: [],
      byModel: [],
    },
  };

  render(<AiUsageManagementPage />);
}

it('exposes labeled filters and keyboard-accessible tables inside the admin layout', () => {
  showDashboard(sources, 2, 1);
  expect(screen.getByRole('button', { name: 'Volver a la página anterior' })).toBeVisible();
  for (const name of ['Desde', 'Hasta', 'Módulo', 'Operación', 'Provider', 'Modelo', 'Estado']) {
    expect(screen.getByLabelText(name)).toBeVisible();
  }
  for (const name of ['Ejecuciones de IA', 'Versiones de prompts']) {
    const region = screen.getByRole('region', { name });
    region.focus();
    expect(region).toHaveFocus();
    expect(within(region).getByRole('table')).toBeVisible();
  }
});

function cardContaining(label: string) {
  const card = screen.getByText(label).closest<HTMLElement>('[data-slot="card"]');
  if (!card) throw new Error(`No card for ${label}`);
  return within(card);
}

describe('Observer coverage and measurements', () => {
  it('scopes partial totals and comparisons to the available source and marks missing measurements', () => {
    showDashboard([
      sources[0],
      { ...sources[1], available: false, error: 'Fuente no disponible (HTTP 503)' },
    ], null, 0);

    expect(screen.getByText('Fuente no disponible (HTTP 503)')).toBeInTheDocument();
    expect(cardContaining('Total de runs (fuentes disponibles)').getByText('3')).toBeInTheDocument();
    expect(screen.getByText(/los totales y las distribuciones .* de Verity/i)).toBeInTheDocument();
    expect(screen.getByText(/el comparador .* de Verity/i)).toBeInTheDocument();
    expect(cardContaining('Total de tokens conocidos').getByText('Dato no disponible')).toBeInTheDocument();
    expect(cardContaining('Coste estimado conocido').getByText('Dato no disponible')).toBeInTheDocument();
    expect(cardContaining('Distribución por operación').getAllByText('Dato no disponible')).toHaveLength(2);
    expect(cardContaining('Provider / modelo').getAllByText('Dato no disponible')).toHaveLength(2);
    expect(cardContaining('Comparador por módulo').getByText(/tokens medios no disponibles/i)).toBeInTheDocument();
    expect(cardContaining('Comparador por módulo').getByText('Coste medio no disponible')).toBeInTheDocument();
  });

  it('retains measured zeros and distinguishes grouped zeros without evidence of measurement', () => {
    showDashboard(sources, 2, 2);

    expect(cardContaining('Total de runs').getByText('3')).toBeInTheDocument();
    expect(screen.queryByText(/cobertura parcial/i)).not.toBeInTheDocument();
    expect(cardContaining('Total de tokens conocidos').getByText('0')).toBeInTheDocument();
    expect(cardContaining('Coste estimado conocido').getByText('0,0000 €')).toBeInTheDocument();
    expect(cardContaining('Distribución por operación').getByText('0,0000 €')).toBeInTheDocument();
    expect(cardContaining('Distribución por operación').getByText('Dato no disponible')).toBeInTheDocument();
    expect(cardContaining('Provider / modelo').getByText('0')).toBeInTheDocument();
    expect(cardContaining('Provider / modelo').getByText('Dato no disponible')).toBeInTheDocument();
    expect(cardContaining('Comparador por módulo').getByText(/0 tokens medios/)).toBeInTheDocument();
    expect(cardContaining('Comparador por módulo').getByText('0,0000 €')).toBeInTheDocument();
  });
});
