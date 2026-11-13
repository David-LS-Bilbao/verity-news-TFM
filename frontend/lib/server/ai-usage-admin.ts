import 'server-only';
import { validAiUsageData } from './ai-usage-contract';

import { NextRequest } from 'next/server';
import {
  AiUsageComparisonData,
  AiUsageEnvelope,
  AiUsageOverviewData,
  AiUsagePromptsData,
  AiUsageRunsData,
  AiUsageSourceKey,
  AiUsageSourceState,
  mergeComparisonPayloads,
  mergeOverviewPayloads,
  mergePromptPayloads,
  mergeRunsPayloads,
} from '@/lib/ai-usage';

const FETCH_TIMEOUT_MS = 15000;

interface SourceConfig {
  key: AiUsageSourceKey;
  label: string;
  baseUrl: string | null;
}

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function getSourceConfigs(): SourceConfig[] {
  const verityBaseUrl =
    process.env.AI_USAGE_VERITY_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    'http://localhost:3000';
  const mbaBaseUrl = process.env.AI_USAGE_MBA_API_URL ?? 'http://localhost:3002';

  return [
    {
      key: 'verity',
      label: 'Verity',
      baseUrl: normalizeBaseUrl(verityBaseUrl),
    },
    {
      key: 'mba',
      label: 'Media Bias Atlas',
      baseUrl: normalizeBaseUrl(mbaBaseUrl),
    },
  ];
}

function normalizeBaseUrl(value: string | undefined | null): string | null {
  if (!value) {
    return null;
  }

  return value.replace(/\/api\/?$/, '').replace(/\/+$/, '');
}

function getAdminSecret(): string {
  const secret = process.env.ADMIN_API_SECRET;

  if (!secret) {
    throw new HttpError(
      'Falta ADMIN_API_SECRET para consultar observabilidad IA interna.',
      500
    );
  }

  return secret;
}

export async function ensureAiUsageAuth(request: NextRequest): Promise<string> {
  const authorization = request.headers.get('authorization');
  if (!authorization || !/^Bearer \S+$/.test(authorization)) {
    throw new HttpError('Se requiere una sesión administrativa.', 401);
  }
  const baseUrl = getSourceConfigs().find(source => source.key === 'verity')?.baseUrl;
  if (!baseUrl) throw new HttpError('Identidad administrativa no configurada.', 503);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { Authorization: authorization }, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError('No se pudo verificar el permiso administrativo.', 503);
  }
  if (!response.ok) {
    const status = [401, 403].includes(response.status) ? response.status : 503;
    throw new HttpError(status === 403 ? 'Acceso exclusivo de administración.' :
      status === 401 ? 'La sesión no es válida.' : 'No se pudo verificar el permiso administrativo.', status);
  }
  const body = await safeReadJson(response);
  const data = body?.data as Record<string, unknown> | undefined;
  if (body?.success !== true || data?.admin !== true || typeof data.uid !== 'string') {
    throw new HttpError('Respuesta de identidad administrativa no válida.', 503);
  }
  return authorization;
}

export async function getMergedOverview(
  searchParams: URLSearchParams,
  authorization: string
): Promise<AiUsageEnvelope<AiUsageOverviewData>> {
  const { availableResults, sources } = await fetchAllSources<AiUsageOverviewData>('overview', searchParams, authorization);

  return {
    sources,
    data: mergeOverviewPayloads(availableResults),
  };
}

export async function getMergedRuns(
  searchParams: URLSearchParams,
  authorization: string
): Promise<AiUsageEnvelope<AiUsageRunsData>> {
  const limit = clampNumber(searchParams.get('limit'), 20, 1, 100);
  const backendParams = new URLSearchParams(searchParams);
  backendParams.delete('limit');
  backendParams.set('page', '1');
  backendParams.set('pageSize', String(limit));

  const { availableResults, sources } = await fetchAllSources<{
    total: number;
    runs: AiUsageRunsData['runs'];
  }>('runs', backendParams, authorization);

  return {
    sources,
    data: mergeRunsPayloads(availableResults, limit),
  };
}

export async function getMergedPrompts(
  searchParams: URLSearchParams,
  authorization: string
): Promise<AiUsageEnvelope<AiUsagePromptsData>> {
  const limit = clampNumber(searchParams.get('limit'), 20, 1, 100);
  const backendParams = new URLSearchParams(searchParams);
  backendParams.delete('limit');
  backendParams.set('page', '1');
  backendParams.set('pageSize', String(limit));

  const { availableResults, sources } = await fetchAllSources<{
    total: number;
    promptVersions: AiUsagePromptsData['promptVersions'];
  }>('prompts', backendParams, authorization);

  return {
    sources,
    data: mergePromptPayloads(availableResults, limit),
  };
}

export async function getMergedComparison(
  searchParams: URLSearchParams,
  authorization: string
): Promise<AiUsageEnvelope<AiUsageComparisonData>> {
  const { availableResults, sources } = await fetchAllSources<AiUsageComparisonData>('compare', searchParams, authorization);

  return {
    sources,
    data: mergeComparisonPayloads(availableResults),
  };
}

async function fetchAllSources<T>(
  endpoint: 'overview' | 'runs' | 'prompts' | 'compare',
  searchParams: URLSearchParams,
  authorization: string
): Promise<{
  availableResults: Array<{ sourceSystem: AiUsageSourceKey; data: T }>;
  sources: AiUsageSourceState[];
}> {
  const adminSecret = getAdminSecret();
  const sourceConfigs = getSourceConfigs();

  const settled = await Promise.all(
    sourceConfigs.map((source) => fetchSource<T>(source, endpoint, searchParams, adminSecret, authorization))
  );

  const denied = settled.find(entry => entry.deniedStatus);
  if (denied) throw new HttpError('La autorización administrativa fue rechazada por una fuente.', denied.deniedStatus!);

  const availableResults = settled
    .filter((entry): entry is { sourceSystem: AiUsageSourceKey; state: AiUsageSourceState; data: T } => Boolean(entry.data))
    .map((entry) => ({
      sourceSystem: entry.sourceSystem,
      data: entry.data as T,
    }));

  if (availableResults.length === 0) {
    const primaryError = settled.find((entry) => !entry.state.available)?.state.error;
    throw new HttpError(primaryError ?? 'No se pudo consultar ninguna fuente de observabilidad IA.', 502);
  }

  return {
    availableResults,
    sources: settled.map((entry) => entry.state),
  };
}

async function fetchSource<T>(
  source: SourceConfig,
  endpoint: 'overview' | 'runs' | 'prompts' | 'compare',
  searchParams: URLSearchParams,
  adminSecret: string,
  authorization: string
): Promise<{
  sourceSystem: AiUsageSourceKey;
  state: AiUsageSourceState;
  data?: T;
  deniedStatus?: number;
}> {
  if (!source.baseUrl) {
    return {
      sourceSystem: source.key,
      state: {
        key: source.key,
        label: source.label,
        available: false,
        error: 'URL no configurada',
      },
    };
  }

  const url = new URL(`${source.baseUrl}/api/admin/ai-usage/${endpoint}`);
  url.search = searchParams.toString();

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'x-admin-secret': adminSecret,
        Authorization: authorization,
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = await safeReadJson(response);
      const identityUnavailable = response.status === 503 && body?.code === 'IDENTITY_UNAVAILABLE';
      const message = `Fuente no disponible (HTTP ${response.status})`;

      return {
        sourceSystem: source.key,
        deniedStatus: identityUnavailable ? 503 : [401, 403].includes(response.status) ? response.status : undefined,
        state: {
          key: source.key,
          label: source.label,
          available: false,
          error: message,
        },
      };
    }

    const parsed: unknown = await response.json();
    if (!parsed || typeof parsed !== 'object' || !('data' in parsed) || !validAiUsageData(endpoint, parsed.data)) {
      throw new Error('Invalid source contract');
    }

    return {
      sourceSystem: source.key,
      state: {
        key: source.key,
        label: source.label,
        available: true,
      },
      data: parsed.data as T,
    };
  } catch (error) {
    return {
      sourceSystem: source.key,
      state: {
        key: source.key,
        label: source.label,
        available: false,
        error: 'Fuente no disponible',
      },
    };
  }
}

async function safeReadJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function clampNumber(
  rawValue: string | null,
  fallback: number,
  min: number,
  max: number
): number {
  const parsed = rawValue ? Number.parseInt(rawValue, 10) : fallback;
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(parsed, min), max);
}

export function toApiErrorResponse(error: unknown): Response {
  const status = error instanceof HttpError ? error.status : 500;
  const message =
    error instanceof HttpError
      ? error.message
      : 'Error interno al consultar la observabilidad IA.';

  return Response.json(
    {
      success: false,
      error: message,
    },
    { status, headers: { 'Cache-Control': 'no-store' } }
  );
}
