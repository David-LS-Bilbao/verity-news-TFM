import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { AIObservabilityContext } from '../../domain/services/gemini-client.interface';
import type { AIObservabilityService } from '../observability/ai-observability.service';
import type { TokenAndCostService } from '../observability/token-and-cost.service';
import type { PromptRegistryService } from '../observability/prompt-registry.service';
import type { RagRequestKind } from './budgeted-rag.gateway';

export interface RagPromptDescriptor { readonly version: string; readonly template: string; readonly sourceFile: string }
export interface RagUsage { promptTokens: number; completionTokens: number; totalTokens: number }
type Observer = Pick<AIObservabilityService, 'startRun' | 'completeRun' | 'failRun'>;
type Costs = Pick<TokenAndCostService, 'estimateCostMicrosEur'>;
function contextSnapshot(context: AIObservabilityContext | undefined): AIObservabilityContext {
  const result: AIObservabilityContext = {};
  for (const key of ['requestId', 'correlationId', 'endpoint', 'userId', 'entityType', 'entityId'] as const) {
    const value = context?.[key];
    if (typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\r\n]/.test(value)) result[key] = value;
  }
  return Object.freeze(result);
}
/** Request-local attribution only: no payloads, retries or budget authority. */
export class RagObservability {
  private readonly contexts = new AsyncLocalStorage<AIObservabilityContext>();
  constructor(private readonly observer: Observer, private readonly costs?: Costs, private readonly prompts?: Pick<PromptRegistryService, 'registerPromptVersion'>) {}
  withContext<T>(context: AIObservabilityContext | undefined, work: () => T): T {
    return this.contexts.run(contextSnapshot(context), work);
  }
  async observe<T>(kind: RagRequestKind, model: string, explicit: AIObservabilityContext | undefined,
    work: (report: (usage: RagUsage) => void) => Promise<T>, prompt?: RagPromptDescriptor): Promise<T> {
    const context = contextSnapshot({ ...this.contexts.getStore(), ...contextSnapshot(explicit) });
    const requestId = context.requestId ?? randomUUID(), correlationId = context.correlationId ?? requestId;
    let runId: string | undefined, usage: RagUsage | null = null;
    const started = performance.now();
    let promptVersionId: string | undefined;
    if (prompt && this.prompts) try { promptVersionId = (await this.prompts.registerPromptVersion({ module: 'verity', promptKey: 'rag.' + kind.replaceAll('-', '.'), version: prompt.version, template: prompt.template, sourceFile: prompt.sourceFile })).id; } catch { /* registry failure is not a provider failure */ }
    try { runId = await this.observer.startRun({ module: 'verity', operationKey: 'rag.' + kind.replaceAll('-', '.'), provider: 'google', model,
      requestId, correlationId, promptVersionId, endpoint: context.endpoint, userId: context.userId, entityType: context.entityType, entityId: context.entityId }); } catch { /* independent telemetry */ }
    const report = (value: RagUsage): void => {
      if ([value.promptTokens, value.completionTokens, value.totalTokens].every(n => Number.isSafeInteger(n) && n >= 0) && value.totalTokens === value.promptTokens + value.completionTokens) usage = { ...value };
    };
    const finish = async (failed: boolean): Promise<void> => {
      if (runId === undefined) return;
      const known = usage as RagUsage | null;
      let estimatedCostMicrosEur: bigint | null = null;
      if (known && this.costs) try { estimatedCostMicrosEur = (await this.costs.estimateCostMicrosEur({ provider: 'google', model, promptTokens: known.promptTokens, completionTokens: known.completionTokens })).estimatedCostMicrosEur; } catch { /* unknown price remains unknown */ }
      const input = { runId, promptTokens: known?.promptTokens ?? null, completionTokens: known?.completionTokens ?? null, totalTokens: known?.totalTokens ?? null,
        estimatedCostMicrosEur, latencyMs: Math.max(0, Math.round(performance.now() - started)), metadataJson: { usageKnown: known !== null } };
      try { if (failed) await this.observer.failRun({ ...input, errorCode: 'RAG_REQUEST_FAILED', errorMessage: 'RAG request failed' }); else await this.observer.completeRun(input); } catch { /* never alter the provider result */ }
    };
    let result: T;
    try { result = await work(report); } catch (error) { await finish(true); throw error; }
    await finish(false);
    return result;
  }
}
