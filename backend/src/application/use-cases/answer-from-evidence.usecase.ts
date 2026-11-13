import { ValidationError } from '../../domain/errors/domain.error';
import {
  AnswerFromEvidenceInput, AnswerFromEvidenceOutput, EvidenceAbstentionReason, EvidenceSpan,
  EvidenceSourceSnapshot, EvidenceSupportRequest, IAnswerSupportVerifier, IEvidenceAnswerProvider,
  IEvidenceFingerprinter, EVIDENCE_ANSWER_VERSION, EVIDENCE_SUPPORT_VERSION,
} from '../../domain/services/evidence-answer.interface';

const HASH = /^[0-9a-f]{64}$/;
const PROPOSED_ABSTENTIONS = ['insufficient_evidence', 'ambiguous_evidence', 'out_of_scope'] as const;
const MAX_SOURCES = 3;
const MAX_TEXT_CHARS = 2000;
const MAX_SPANS = 3;
const MAX_QUOTED_CHARS = 1000;

function exactRecord(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  const names = Object.getOwnPropertyNames(value);
  return !Object.getOwnPropertySymbols(value).length && names.length === keys.length &&
    names.every((key) => keys.includes(key) && Object.hasOwn(Object.getOwnPropertyDescriptor(value, key)!, 'value'));
}

function denseArray(value: unknown, maximum: number): value is unknown[] {
  return Array.isArray(value) && value.length <= maximum && !Object.getOwnPropertySymbols(value).length &&
    Object.getOwnPropertyNames(value).length === value.length + 1 &&
    Array.from({ length: value.length }, (_, index) => Object.getOwnPropertyDescriptor(value, String(index)))
      .every((descriptor) => descriptor && Object.hasOwn(descriptor, 'value'));
}

function highSurrogate(code: number): boolean { return code >= 0xd800 && code <= 0xdbff; }
function lowSurrogate(code: number): boolean { return code >= 0xdc00 && code <= 0xdfff; }
function wellFormed(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (highSurrogate(value.charCodeAt(index))) {
      if (!lowSurrogate(value.charCodeAt(index + 1))) return false;
      index += 1;
    } else if (lowSurrogate(value.charCodeAt(index))) return false;
  }
  return true;
}
function validText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT_CHARS && !!value.trim() && wellFormed(value);
}
function boundary(text: string, offset: number): boolean {
  return !(highSurrogate(text.charCodeAt(offset - 1)) && lowSurrogate(text.charCodeAt(offset)));
}

/** Copy primitives before any await, so mutations of caller-owned objects cannot change the evidence. */
function snapshotInput(input: AnswerFromEvidenceInput): AnswerFromEvidenceInput {
  if (!exactRecord(input, ['question', 'sources']) || !validText(input.question) || !denseArray(input.sources, MAX_SOURCES)) {
    throw new ValidationError('Invalid evidence request');
  }
  const seen = new Set<string>();
  const sources: EvidenceSourceSnapshot[] = [];
  for (const source of input.sources) {
    if (!exactRecord(source, ['id', 'text', 'sourceHash']) || typeof source.id !== 'string' ||
        !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(source.id) || seen.has(source.id) ||
        !validText(source.text) || typeof source.sourceHash !== 'string' || !HASH.test(source.sourceHash)) {
      throw new ValidationError('Invalid evidence source');
    }
    seen.add(source.id);
    sources.push(Object.freeze({ id: source.id, text: source.text, sourceHash: source.sourceHash }));
  }
  return Object.freeze({ question: input.question, sources: Object.freeze(sources) });
}

interface SpanProposal { readonly answerEvidenceIndex: number; readonly evidence: readonly EvidenceSpan[] }
function validatedSpans(proposal: unknown, sources: readonly EvidenceSourceSnapshot[]): SpanProposal | null {
  if (!exactRecord(proposal, ['version', 'decision', 'answerEvidenceIndex', 'evidence']) ||
      proposal.version !== EVIDENCE_ANSWER_VERSION || proposal.decision !== 'answer' ||
      !Number.isSafeInteger(proposal.answerEvidenceIndex) || !denseArray(proposal.evidence, MAX_SPANS) ||
      !proposal.evidence.length || (proposal.answerEvidenceIndex as number) < 0 ||
      (proposal.answerEvidenceIndex as number) >= proposal.evidence.length) return null;
  const whitelist = new Map(sources.map((source) => [source.id, source]));
  const spans: EvidenceSpan[] = [];
  const seen = new Set<string>();
  let quotedChars = 0;
  for (const span of proposal.evidence) {
    if (!exactRecord(span, ['sourceId', 'sourceHash', 'start', 'end']) || typeof span.sourceId !== 'string' ||
        typeof span.sourceHash !== 'string' || !Number.isSafeInteger(span.start) || !Number.isSafeInteger(span.end)) return null;
    const source = whitelist.get(span.sourceId);
    const start = span.start as number; const end = span.end as number;
    if (!source || span.sourceHash !== source.sourceHash || start < 0 || end <= start || end > source.text.length ||
        !boundary(source.text, start) || !boundary(source.text, end) || !source.text.slice(start, end).trim()) return null;
    quotedChars += end - start;
    const key = JSON.stringify([span.sourceId, start, end]);
    if (quotedChars > MAX_QUOTED_CHARS || seen.has(key)) return null;
    seen.add(key);
    spans.push(Object.freeze({ sourceId: span.sourceId, sourceHash: span.sourceHash, start, end }));
  }
  return Object.freeze({ answerEvidenceIndex: proposal.answerEvidenceIndex as number, evidence: Object.freeze(spans) });
}

class EvidenceTimeout extends Error {}
async function bounded(action: (signal: AbortSignal) => Promise<unknown>, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => { reject(new EvidenceTimeout()); controller.abort(); }, timeoutMs);
  });
  try { return await Promise.race([Promise.resolve().then(() => action(controller.signal)), timeout]); }
  finally { clearTimeout(timer); }
  // An adapter may ignore abort and still incur cost. No retry or claim of billing cancellation is made.
}

/**
 * Inactive local prototype. Exact quotation is a structural safeguard, NEVER proof of semantic support.
 * The verifier is mandatory; only a separately evaluated real adapter could validate groundedness.
 */
export class AnswerFromEvidenceUseCase {
  constructor(
    private readonly provider: IEvidenceAnswerProvider,
    private readonly verifier: IAnswerSupportVerifier,
    private readonly fingerprinter: IEvidenceFingerprinter,
    private readonly timeoutMs = 5000
  ) {
    if (typeof provider?.propose !== 'function' || typeof verifier?.verify !== 'function' ||
        typeof fingerprinter?.fingerprint !== 'function' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000) {
      throw new ValidationError('Evidence dependencies and bounded timeout are required');
    }
  }

  async execute(input: AnswerFromEvidenceInput): Promise<AnswerFromEvidenceOutput> {
    let snapshot: AnswerFromEvidenceInput;
    try { snapshot = snapshotInput(input); }
    catch { throw new ValidationError('Invalid evidence request'); }
    if (!snapshot.sources.length) return this.abstain('no_sources');
    for (const source of snapshot.sources) {
      let actual: string;
      try { actual = this.fingerprint(source.text); }
      catch { return this.unavailable('fingerprint_unavailable'); }
      if (actual !== source.sourceHash) throw new ValidationError('Evidence source hash does not match its snapshot');
    }
    // Do not expose corpus labels, split names or caller metadata through source identifiers.
    const aliasedSources = Object.freeze(snapshot.sources.map((source, index) =>
      Object.freeze({ ...source, id: `s${index + 1}` })));
    let proposal: unknown;
    try {
      proposal = await bounded((signal) => this.provider.propose(Object.freeze({
        version: EVIDENCE_ANSWER_VERSION, question: snapshot.question, sources: aliasedSources,
      }), signal), this.timeoutMs);
    } catch (error) {
      return this.unavailable(error instanceof EvidenceTimeout ? 'proposal_timeout' : 'proposal_unavailable');
    }

    let spans: SpanProposal | null;
    try {
      if (exactRecord(proposal, ['version', 'decision', 'reason']) && proposal.version === EVIDENCE_ANSWER_VERSION &&
          proposal.decision === 'abstain' && PROPOSED_ABSTENTIONS.includes(proposal.reason as typeof PROPOSED_ABSTENTIONS[number])) {
        return this.abstain(proposal.reason as EvidenceAbstentionReason);
      }
      spans = validatedSpans(proposal, aliasedSources);
    } catch { spans = null; }
    if (!spans) return this.unavailable('invalid_proposal');

    const bound = Object.freeze({ version: EVIDENCE_SUPPORT_VERSION, proposalVersion: EVIDENCE_ANSWER_VERSION,
      question: snapshot.question, sources: aliasedSources, evidence: spans.evidence, answerEvidenceIndex: spans.answerEvidenceIndex });
    let requestDigest: string;
    try { requestDigest = this.fingerprint(JSON.stringify({ ...bound,
      originBinding: snapshot.sources.map((source) => ({ id: source.id, sourceHash: source.sourceHash })),
    })); }
    catch { return this.unavailable('fingerprint_unavailable'); }
    const verificationRequest: EvidenceSupportRequest = Object.freeze({ ...bound, requestDigest });
    let verdict: unknown;
    try { verdict = await bounded((signal) => this.verifier.verify(verificationRequest, signal), this.timeoutMs); }
    catch (error) { return this.unavailable(error instanceof EvidenceTimeout ? 'verification_timeout' : 'verification_unavailable'); }
    try {
      if (!exactRecord(verdict, ['version', 'decision', 'requestDigest']) || verdict.version !== EVIDENCE_SUPPORT_VERSION ||
          verdict.requestDigest !== requestDigest || !['supported', 'not_supported', 'uncertain'].includes(verdict.decision as string)) {
        return this.unavailable('invalid_verification');
      }
      if (verdict.decision !== 'supported') return this.abstain(verdict.decision as 'not_supported' | 'uncertain');
    } catch { return this.unavailable('invalid_verification'); }

    const sources = new Map<string, EvidenceSourceSnapshot>(aliasedSources.map((source, index) => [source.id, snapshot.sources[index]]));
    const citations = Object.freeze(spans.evidence.map((span) => Object.freeze({
      ...span, sourceId: sources.get(span.sourceId)!.id,
      quote: sources.get(span.sourceId)!.text.slice(span.start, span.end),
    })));
    return Object.freeze({ version: EVIDENCE_ANSWER_VERSION, decision: 'answer',
      answer: citations[spans.answerEvidenceIndex].quote, citations, requestDigest });
  }

  private fingerprint(text: string): string {
    const result = this.fingerprinter.fingerprint(text);
    if (typeof result !== 'string' || !HASH.test(result)) throw new Error('Invalid evidence fingerprint');
    return result;
  }
  private abstain(reason: EvidenceAbstentionReason): AnswerFromEvidenceOutput {
    return Object.freeze({ version: EVIDENCE_ANSWER_VERSION, decision: 'abstain', reason });
  }
  private unavailable(reason: Extract<AnswerFromEvidenceOutput, { decision: 'unavailable' }>['reason']): AnswerFromEvidenceOutput {
    return Object.freeze({ version: EVIDENCE_ANSWER_VERSION, decision: 'unavailable', reason });
  }
}
