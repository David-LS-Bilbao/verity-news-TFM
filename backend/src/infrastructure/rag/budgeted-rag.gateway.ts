import { createHash } from 'node:crypto';
import type { RagObservability, RagUsage, RagPromptDescriptor } from './rag-observability';
import type { AIObservabilityContext } from '../../domain/services/gemini-client.interface';
import type { IRagEmbeddingProvider } from '../../domain/services/semantic-retrieval.interface';
import type { EvidenceGenerationPayload, EvidenceGenerationStage, IEvidenceGenerationTransport } from '../external/gemini-evidence.adapter';
import { EVIDENCE_PROMPTS } from '../external/gemini-evidence.adapter';
import { PASSAGE_EVIDENCE_PROMPTS } from '../external/gemini-passage-evidence.adapter';
import { SENTENCE_EVIDENCE_PROMPTS } from '../external/gemini-sentence-evidence.adapter';
import { AiDisabledError } from '../../domain/errors/infrastructure.error';

export type RagRequestKind = 'embedding-document' | 'embedding-query' | 'evidence-proposal' | 'evidence-verification';
export interface RagBudgetRequest { readonly kind: RagRequestKind; readonly requestHash: string; readonly reservationMicrosEUR: number }
export interface IRagRequestBudget { dispatch(input: RagBudgetRequest, request: () => Promise<Response>): Promise<Response> }
export interface BudgetedRagGatewayOptions {
  apiKey: string; budget?: IRagRequestBudget; fetchImpl?: typeof fetch; timeoutMs?: number;
  onUsageWarning?: (code: 'thinking_budget_zero_drift') => void;
  observability?: RagObservability;
}
const GENERATION_MODEL = 'gemini-2.5-flash-lite';
const EMBEDDING_MODEL = 'gemini-embedding-001';
const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';
const GENERATION_RESERVATION = 1537;
const EMBEDDING_RESERVATION = 385;
const INPUT_TOKENS = 8192;
const OUTPUT_TOKENS = 1024;
const RESPONSE_BYTES = 65536;
function invalid(): never { throw new Error('RAG provider contract rejected'); }
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const integer = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
function counter(usage: Record<string, unknown>, key: string): number | undefined {
  const descriptor = Object.getOwnPropertyDescriptor(usage, key);
  if (!descriptor) return undefined;
  if (!Object.hasOwn(descriptor, 'value') || !integer(descriptor.value)) invalid();
  return descriptor.value as number;
}
function generationUsage(value: unknown): RagUsage {
  if (!record(value)) invalid();
  const prompt = counter(value, 'promptTokenCount'), output = counter(value, 'candidatesTokenCount');
  const thoughts = counter(value, 'thoughtsTokenCount') ?? 0, total = counter(value, 'totalTokenCount');
  const tools = counter(value, 'toolUsePromptTokenCount') ?? 0, cache = counter(value, 'cachedContentTokenCount') ?? 0;
  if (prompt === undefined || output === undefined || total === undefined || prompt > INPUT_TOKENS ||
      output + thoughts > OUTPUT_TOKENS || tools !== 0 || cache !== 0 ||
      total !== prompt + output + thoughts || total > INPUT_TOKENS + OUTPUT_TOKENS) invalid();
  return { promptTokens: prompt, completionTokens: output + thoughts, totalTokens: total };
}
function embeddingUsage(value: unknown): RagUsage | undefined {
  // Developer API embedding001 may omit usage. Full reservation is retained, never refunded.
  if (value === undefined) return;
  if (!record(value)) invalid();
  const prompt = counter(value, 'promptTokenCount'), total = counter(value, 'totalTokenCount');
  if (prompt === undefined || total === undefined || prompt > 2048 || total !== prompt) invalid();
  for (const name of ['candidatesTokenCount', 'thoughtsTokenCount', 'toolUsePromptTokenCount', 'cachedContentTokenCount']) {
    if ((counter(value, name) ?? 0) !== 0) invalid();
  }
  return { promptTokens: prompt, completionTokens: 0, totalTokens: total };
}
async function readBoundedJson(response: Response, signal: AbortSignal): Promise<unknown> {
  if (!response.ok) { void response.body?.cancel().catch(() => {}); invalid(); }
  if (!response.body || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) { void response.body?.cancel().catch(() => {}); invalid(); }
  const reader = response.body.getReader(), chunks: Buffer[] = []; let size = 0;
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  try {
    for (;;) {
      if (signal.aborted) invalid();
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength; if (size > RESPONSE_BYTES) invalid(); chunks.push(Buffer.from(value));
    }
    if (signal.aborted) invalid();
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } finally {
    signal.removeEventListener('abort', abort); void reader.cancel().catch(() => {}); reader.releaseLock();
  }
}
/** Typed standalone HTTP boundary: no legacy SDK, retries, index mutation or implicit budget. */
export class BudgetedRagGateway implements IRagEmbeddingProvider, IEvidenceGenerationTransport {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly options: Readonly<BudgetedRagGatewayOptions>;
  constructor(options: BudgetedRagGatewayOptions) {
    const budget = options.budget;
    this.options = Object.freeze({ budget, apiKey: typeof budget?.dispatch === 'function' ? options.apiKey : '',
      fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs, onUsageWarning: options.onUsageWarning, observability: options.observability });
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? 12000;
    if (!Number.isSafeInteger(this.timeoutMs) || this.timeoutMs < 1 || this.timeoutMs > 12000) invalid();
  }
  private async request(kind: RagRequestKind, model: string, method: string, body: unknown,
    reservationMicrosEUR: number, parse: (body: unknown) => unknown, callerSignal?: AbortSignal, context?: AIObservabilityContext, prompt?: RagPromptDescriptor): Promise<unknown> {
    const execute = async (report: (usage: RagUsage) => void): Promise<unknown> => {
    const budget = this.options.budget;
    if (typeof budget?.dispatch !== 'function' || typeof this.options.apiKey !== 'string' || !this.options.apiKey ||
        this.options.apiKey !== this.options.apiKey.trim() || /[\r\n]/.test(this.options.apiKey)) throw new AiDisabledError('ParallelRag');
    const serialized = JSON.stringify(body), requestHash = createHash('sha256').update(serialized).digest('hex');
    const deadline = AbortSignal.timeout(this.timeoutMs), signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
    if (signal.aborted) invalid();
    let cancel!: () => void;
    const stopped = new Promise<never>((_resolve, reject) => {
      cancel = () => reject(new Error('RAG request aborted')); signal.addEventListener('abort', cancel, { once: true });
    });
    try {
      return await Promise.race([stopped, (async () => {
        let dispatched = false;
        const response = await budget.dispatch({ kind, requestHash, reservationMicrosEUR }, () => {
          if (signal.aborted || dispatched) invalid();
          dispatched = true;
          return this.fetchImpl(BASE_URL + model + ':' + method, { method: 'POST', redirect: 'error',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': this.options.apiKey }, body: serialized, signal });
        });
        if (!dispatched) invalid();
        const wire = await readBoundedJson(response, signal);
        if (record(wire)) {
          const usage = kind.startsWith('embedding-') ? embeddingUsage(wire.usageMetadata) : generationUsage(wire.usageMetadata);
          if (usage) report(usage);
        }
        return parse(wire);
      })()]);
    } catch (error) {
      if (error instanceof AiDisabledError) throw error;
      throw new Error('RAG request failed without automatic retry');
    } finally { signal.removeEventListener('abort', cancel); }
    };
    return this.options.observability
      ? this.options.observability.observe(kind, model, context, execute, prompt)
      : execute(() => {});
  }
  async embed(kind: 'document' | 'query', text: string, context?: AIObservabilityContext): Promise<number[]> {
    if (!['document', 'query'].includes(kind) || typeof text !== 'string' || !text.trim() || Buffer.byteLength(text.trim(), 'utf8') > 1000) invalid();
    const body = { model: 'models/' + EMBEDDING_MODEL, outputDimensionality: 768,
      taskType: kind === 'document' ? 'RETRIEVAL_DOCUMENT' : 'RETRIEVAL_QUERY', content: { parts: [{ text: text.trim() }] } };
    return this.request('embedding-' + kind as RagRequestKind, EMBEDDING_MODEL, 'embedContent', body, EMBEDDING_RESERVATION, wire => {
      if (!record(wire) || !record(wire.embedding)) invalid();
      embeddingUsage(wire.usageMetadata);
      const values = wire.embedding.values;
      if (!Array.isArray(values) || values.length !== 768 || values.some(value => typeof value !== 'number' || !Number.isFinite(value))) invalid();
      const norm = Math.hypot(...values); if (!Number.isFinite(norm) || norm === 0) invalid();
      const normalized = values.map(value => Math.fround(value / norm));
      if (normalized.some(value => !Number.isFinite(value)) || Math.abs(Math.hypot(...normalized) - 1) > 0.00001) invalid();
      return normalized;
    }, undefined, context) as Promise<number[]>;
  }
  async generate(stage: EvidenceGenerationStage, payload: EvidenceGenerationPayload, signal?: AbortSignal): Promise<unknown> {
    if (!['proposal', 'verification'].includes(stage) || !record(payload) || Object.keys(payload).sort().join(',') !== 'input,systemInstruction' || (payload.systemInstruction !== EVIDENCE_PROMPTS[stage] && !(stage === 'proposal' && (payload.systemInstruction === PASSAGE_EVIDENCE_PROMPTS.proposal || payload.systemInstruction === SENTENCE_EVIDENCE_PROMPTS.proposal)))) invalid();
    const input = JSON.stringify(payload.input), system = payload.systemInstruction;
    if (typeof input !== 'string' || typeof system !== 'string' || !system || Buffer.byteLength(system + input, 'utf8') > INPUT_TOKENS - 1024) invalid();
    const body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: input }] }],
      generationConfig: { temperature: 0, candidateCount: 1, maxOutputTokens: OUTPUT_TOKENS, responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } } };
    return this.request('evidence-' + stage as RagRequestKind, GENERATION_MODEL, 'generateContent', body, GENERATION_RESERVATION, wire => {
      if (!record(wire) || (record(wire.promptFeedback) && wire.promptFeedback.blockReason) || !Array.isArray(wire.candidates) || wire.candidates.length !== 1) invalid();
      const candidate: unknown = wire.candidates[0];
      if (!record(candidate) || candidate.finishReason !== 'STOP' || !record(candidate.content) || !Array.isArray(candidate.content.parts) || candidate.content.parts.length !== 1) invalid();
      const part: unknown = candidate.content.parts[0];
      if (!record(part) || Object.keys(part).join(',') !== 'text' || typeof part.text !== 'string') invalid();
      const value: unknown = JSON.parse(part.text);
      const drift = record(wire.usageMetadata) && (counter(wire.usageMetadata, 'thoughtsTokenCount') ?? 0) > 0;
      if (drift) try { this.options.onUsageWarning?.('thinking_budget_zero_drift'); } catch { /* diagnostics never buy a retry */ }
      return value;
    }, signal, undefined, { version: system === SENTENCE_EVIDENCE_PROMPTS.proposal ? SENTENCE_EVIDENCE_PROMPTS.version : system === PASSAGE_EVIDENCE_PROMPTS.proposal ? PASSAGE_EVIDENCE_PROMPTS.version : EVIDENCE_PROMPTS.version, template: system,
      sourceFile: system === SENTENCE_EVIDENCE_PROMPTS.proposal ? 'backend/src/infrastructure/external/gemini-sentence-evidence.adapter.ts' : system === PASSAGE_EVIDENCE_PROMPTS.proposal ? 'backend/src/infrastructure/external/gemini-passage-evidence.adapter.ts' : 'backend/src/infrastructure/external/gemini-evidence.adapter.ts' });
  }
}
