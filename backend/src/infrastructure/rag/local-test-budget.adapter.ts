import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { AiDisabledError } from '../../domain/errors/infrastructure.error';
import type { IRagRequestBudget, RagBudgetRequest } from './budgeted-rag.gateway';

const AUTHORIZATION = 'verity-v2-tests-2026-11-13-eur4';
interface CanonicalBudget {
  inspect(): { authorizationId: string; capMicrosEUR: number };
  dispatch(input: { attemptId: string; planHash: string; requestHash: string; reservationMicrosEUR: number }, request: () => Promise<Response>): Promise<Response>;
}
interface BudgetModule { AUTHORIZATION_ID: string; CAP_MICROS_EUR: number; openBudget(): CanonicalBudget }
type Environment = Readonly<Record<string, string | undefined>>;
function permit(env: Environment): void {
  if (env.VERITY_LOCAL_AI_TEST_BUDGET !== AUTHORIZATION || env.FIREBASE_PROJECT_ID !== 'verity-news-staging-768c7' || env.INTEGRATION_DATABASE_DISPOSABLE !== '1') throw new AiDisabledError('LocalTestBudget');
  const raw = env.VERITY_TEST_DATABASE_URL;
  let url: URL; try { if (!raw || raw !== raw.trim()) throw new Error(); url = new URL(raw); } catch { throw new AiDisabledError('LocalTestBudget'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.port !== '55432' || url.pathname !== '/verity_news_integration_test' || url.hash ||
      [...url.searchParams].length > 1 || [...url.searchParams].some(([key, value]) => key !== 'schema' || value !== 'public') ||
      (env.DATABASE_URL !== undefined && env.DATABASE_URL !== raw)) throw new AiDisabledError('LocalTestBudget');
}
const loadCanonicalBudget = (): BudgetModule => require(resolve(__dirname, '../../../../tools/test-budget/guard.cjs')) as BudgetModule;
/** Local test capability only. Never initializes, resets, refunds or overrides the canonical ledger. */
export class LocalTestBudgetAdapter implements IRagRequestBudget {
  constructor(private readonly env: Environment = process.env, private readonly load: () => BudgetModule = loadCanonicalBudget) { permit(env); }
  async dispatch(input: RagBudgetRequest, request: () => Promise<Response>): Promise<Response> {
    permit(this.env);
    const reservations = { 'embedding-document': 385, 'embedding-query': 385, 'evidence-proposal': 1537, 'evidence-verification': 1537 };
    const reservation = Object.hasOwn(reservations, input.kind) ? reservations[input.kind] : undefined;
    if (!reservation || input.reservationMicrosEUR !== reservation || !/^[a-f0-9]{64}$/.test(input.requestHash) || typeof request !== 'function') throw new AiDisabledError('LocalTestBudget');
    let budget: CanonicalBudget;
    try {
      const module = this.load();
      if (module.AUTHORIZATION_ID !== AUTHORIZATION || module.CAP_MICROS_EUR !== 4000000) throw new Error();
      budget = module.openBudget(); const status = budget.inspect();
      if (status.authorizationId !== AUTHORIZATION || status.capMicrosEUR !== 4000000) throw new Error();
    } catch { throw new AiDisabledError('LocalTestBudget'); }
    const planHash = createHash('sha256').update(JSON.stringify({ protocol: 'verity-local-rag/v1', authorization: AUTHORIZATION,
      kind: input.kind, reservation, embeddingModel: 'gemini-embedding-001', dimensions: 768, generationModel: 'gemini-2.5-flash-lite',
      maxInputTokens: 8192, maxCombinedOutputTokens: 1024 })).digest('hex');
    return budget.dispatch({ attemptId: input.kind + ':' + randomUUID(), planHash, requestHash: input.requestHash, reservationMicrosEUR: reservation }, request);
  }
}
