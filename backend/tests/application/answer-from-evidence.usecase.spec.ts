import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswerFromEvidenceUseCase } from '../../src/application/use-cases/answer-from-evidence.usecase';
import { ValidationError } from '../../src/domain/errors/domain.error';
import { EVIDENCE_ANSWER_VERSION, EVIDENCE_SUPPORT_VERSION, EvidenceSupportRequest } from '../../src/domain/services/evidence-answer.interface';
import { Sha256EvidenceFingerprinter } from '../../src/infrastructure/security/sha256-evidence-fingerprinter';

// These stubs test the mandatory decision boundary, not actual semantic reasoning or groundedness.
const hasher = new Sha256EvidenceFingerprinter();
const text = 'El viaje dura 70 minutos. No se han anunciado plazas nuevas.';
const source = (content = text, id = 'cal-foo-unknown') => ({ id, text: content, sourceHash: hasher.fingerprint(content) });
const input = () => ({ question: 'Cuanto dura el viaje?', sources: [source()] });
const proposal = (content = text, selected = '70 minutos') => {
  const start = content.indexOf(selected);
  return { version: EVIDENCE_ANSWER_VERSION, decision: 'answer', answerEvidenceIndex: 0,
    evidence: [{ sourceId: 's1', sourceHash: hasher.fingerprint(content), start, end: start + selected.length }] };
};
const supported = (request: EvidenceSupportRequest) => ({ version: EVIDENCE_SUPPORT_VERSION, decision: 'supported', requestDigest: request.requestDigest });

describe('AnswerFromEvidenceUseCase inactive local prototype', () => {
  const provider = { propose: vi.fn() };
  const verifier = { verify: vi.fn() };
  let service: AnswerFromEvidenceUseCase;
  beforeEach(() => {
    vi.resetAllMocks(); provider.propose.mockResolvedValue(proposal()); verifier.verify.mockImplementation(async (request) => supported(request));
    service = new AnswerFromEvidenceUseCase(provider, verifier, hasher);
  });
  afterEach(() => vi.useRealTimers());

  it('derives answer and citations from the exact snapshot only after a bound semantic approval', async () => {
    const result = await service.execute(input());
    expect(result).toMatchObject({ version: EVIDENCE_ANSWER_VERSION, decision: 'answer', answer: '70 minutos',
      citations: [{ sourceId: 'cal-foo-unknown', sourceHash: hasher.fingerprint(text), quote: '70 minutos' }] });
    expect(provider.propose).toHaveBeenCalledOnce(); expect(verifier.verify).toHaveBeenCalledOnce();
    const check = verifier.verify.mock.calls[0][0];
    expect(check).toMatchObject({ version: EVIDENCE_SUPPORT_VERSION, question: input().question, answerEvidenceIndex: 0 });
    expect(check.requestDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.isFrozen(check)).toBe(true); expect(Object.isFrozen(check.sources[0])).toBe(true); expect(Object.isFrozen(check.evidence[0])).toBe(true);
  });

  it('does not leak query/corpus labels through original source IDs to either port', async () => {
    const result = await service.execute(input());
    for (const request of [provider.propose.mock.calls[0][0], verifier.verify.mock.calls[0][0]]) {
      expect(JSON.stringify(request)).not.toContain('cal-foo-unknown');
      expect(request.sources[0].id).toBe('s1'); expect(request).not.toHaveProperty('queryId'); expect(request).not.toHaveProperty('goldLabels');
    }
    expect(result).toMatchObject({ citations: [{ sourceId: 'cal-foo-unknown' }] });
  });

  it('selects a non-first quote across three source aliases and remaps every citation', async () => {
    const sources = [source('Primera evidencia.', 'origin-a'), source('No hay plazas nuevas.', 'origin-b'), source('Tercera evidencia.', 'origin-c')];
    provider.propose.mockResolvedValue({ version: EVIDENCE_ANSWER_VERSION, decision: 'answer', answerEvidenceIndex: 1,
      evidence: sources.map((value, index) => ({ sourceId: `s${index + 1}`, sourceHash: value.sourceHash, start: 0, end: value.text.length })) });
    const result = await service.execute({ question: 'Hay plazas nuevas?', sources });
    expect(result).toMatchObject({ decision: 'answer', answer: sources[1].text,
      citations: sources.map((value) => ({ sourceId: value.id, quote: value.text })) });
    expect(provider.propose.mock.calls[0][0].sources.map((value: { id: string }) => value.id)).toEqual(['s1', 's2', 's3']);
  });

  it('accepts the exact allowed question and quote size boundaries', async () => {
    const content = 'x'.repeat(1000); provider.propose.mockResolvedValue(proposal(content, content));
    expect(await service.execute({ question: 'q'.repeat(2000), sources: [source(content)] })).toMatchObject({ decision: 'answer', answer: content });
  });

  it('requires a semantic verifier and never falls back to structural quotation alone', () => {
    expect(() => new AnswerFromEvidenceUseCase(provider, undefined as any, hasher)).toThrow(ValidationError);
    expect(provider.propose).not.toHaveBeenCalled();
  });

  it('abstains on an empty whitelist without invoking either dependency', async () => {
    expect(await service.execute({ question: 'Una pregunta', sources: [] })).toEqual({ version: EVIDENCE_ANSWER_VERSION, decision: 'abstain', reason: 'no_sources' });
    expect(provider.propose).not.toHaveBeenCalled(); expect(verifier.verify).not.toHaveBeenCalled();
  });

  const invalidInputs: Array<[string, () => unknown]> = [
    ['missing input', () => null], ['empty question', () => ({ ...input(), question: '  ' })],
    ['long question', () => ({ ...input(), question: 'q'.repeat(2001) })],
    ['metadata or gold labels', () => ({ ...input(), goldLabels: ['answer'] })],
    ['too many sources', () => ({ ...input(), sources: Array.from({ length: 4 }, (_, index) => source(text, 'doc' + index)) })],
    ['duplicate source IDs', () => ({ ...input(), sources: [source(), source()] })],
    ['blank source', () => ({ ...input(), sources: [source('  ')] })],
    ['long source', () => ({ ...input(), sources: [source('x'.repeat(2001))] })],
    ['malformed hash', () => ({ ...input(), sources: [{ ...source(), sourceHash: 'wrong' }] })],
    ['stale source hash', () => ({ ...input(), sources: [{ ...source(), sourceHash: hasher.fingerprint('old content') }] })],
    ['source metadata', () => ({ ...input(), sources: [{ ...source(), relevant: true }] })],
    ['source URL as ID', () => ({ ...input(), sources: [source(text, 'https://not-an-id')] })],
    ['sparse array', () => ({ ...input(), sources: Array(1) })],
    ['nonplain object', () => Object.assign(new Date(), input())],
    ['getter property', () => ({ sources: [source()], get question() { throw new Error('must not run'); } })],
    ['unpaired source surrogate', () => ({ ...input(), sources: [source('bad \ud800')] })],
    ['unpaired question surrogate', () => ({ ...input(), question: '\udc00' })],
  ];
  it.each(invalidInputs)('rejects %s before either port is invoked', async (_name, create) => {
    await expect(service.execute(create() as any)).rejects.toBeInstanceOf(ValidationError);
    expect(provider.propose).not.toHaveBeenCalled(); expect(verifier.verify).not.toHaveBeenCalled();
  });

  const malformedProposals: Array<[string, () => unknown]> = [
    ['freeform answer', () => ({ ...proposal(), answer: '500 plazas' })],
    ['wrong version', () => ({ ...proposal(), version: 'evidence-answer/v0' })],
    ['no quote', () => ({ ...proposal(), evidence: [] })],
    ['unknown source', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], sourceId: 's99' }] })],
    ['unaliased source', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], sourceId: 'cal-foo-unknown' }] })],
    ['forged hash', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], sourceHash: '0'.repeat(64) }] })],
    ['negative start', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], start: -1 }] })],
    ['fractional offset', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], start: 0.5 }] })],
    ['nonfinite offset', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], end: Infinity }] })],
    ['outside text', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], end: 2000 }] })],
    ['reversed span', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], start: 15, end: 10 }] })],
    ['missing selected span', () => ({ ...proposal(), answerEvidenceIndex: 1 })],
    ['duplicate spans', () => ({ ...proposal(), evidence: [proposal().evidence[0], proposal().evidence[0]] })],
    ['too many spans', () => ({ ...proposal(), evidence: Array(4).fill(proposal().evidence[0]) })],
    ['model-supplied quote', () => ({ ...proposal(), evidence: [{ ...proposal().evidence[0], quote: 'invented' }] })],
    ['contradictory abstention', () => ({ ...proposal(), decision: 'abstain', reason: 'insufficient_evidence' })],
    ['freeform abstention reason', () => ({ version: EVIDENCE_ANSWER_VERSION, decision: 'abstain', reason: 'private provider text' })],
  ];
  it.each(malformedProposals)('refuses %s before semantic verification', async (_name, create) => {
    provider.propose.mockResolvedValue(create());
    expect(await service.execute(input())).toEqual({ version: EVIDENCE_ANSWER_VERSION, decision: 'unavailable', reason: 'invalid_proposal' });
    expect(verifier.verify).not.toHaveBeenCalled();
  });

  it('rejects a forged cross-source span even when both sources are whitelisted', async () => {
    provider.propose.mockResolvedValue({ ...proposal(), evidence: [{ ...proposal().evidence[0], sourceId: 's2' }] });
    expect(await service.execute({ ...input(), sources: [source(), source('Otro texto diferente', 'another')] })).toMatchObject({ decision: 'unavailable', reason: 'invalid_proposal' });
    expect(verifier.verify).not.toHaveBeenCalled();
  });

  it.each(['start', 'end'])('rejects an offset cutting a surrogate pair at its %s boundary', async (offset) => {
    const emojiText = 'A \ud83d\ude82 B';
    const span = { sourceId: 's1', sourceHash: hasher.fingerprint(emojiText), start: offset === 'start' ? 3 : 2, end: offset === 'start' ? 4 : 3 };
    provider.propose.mockResolvedValue({ ...proposal(), evidence: [span] });
    expect(await service.execute({ ...input(), sources: [source(emojiText)] })).toMatchObject({ decision: 'unavailable' });
    expect(verifier.verify).not.toHaveBeenCalled();
  });

  it('accepts intact surrogate pairs and derives the complete quote', async () => {
    const content = 'A \ud83d\ude82 B'; provider.propose.mockResolvedValue(proposal(content, '\ud83d\ude82'));
    expect(await service.execute({ ...input(), sources: [source(content)] })).toMatchObject({ decision: 'answer', answer: '\ud83d\ude82' });
  });

  it('rejects whitespace-only quotes and a total quoted length exceeding 1000 UTF-16 units', async () => {
    for (const [content, spans] of [
      ['word   next', [{ start: 4, end: 7 }]],
      ['a'.repeat(1500), [{ start: 0, end: 600 }, { start: 600, end: 1200 }]],
    ] as Array<[string, Array<{ start: number; end: number }>]>) {
      provider.propose.mockResolvedValue({ ...proposal(), evidence: spans.map((span) => ({ ...span, sourceId: 's1', sourceHash: hasher.fingerprint(content) })) });
      expect(await service.execute({ ...input(), sources: [source(content)] })).toMatchObject({ decision: 'unavailable', reason: 'invalid_proposal' });
    }
    expect(verifier.verify).not.toHaveBeenCalled();
  });

  it.each(['insufficient_evidence', 'ambiguous_evidence', 'out_of_scope'])('preserves a bounded %s abstention without verification', async (reason) => {
    provider.propose.mockResolvedValue({ version: EVIDENCE_ANSWER_VERSION, decision: 'abstain', reason });
    expect(await service.execute(input())).toEqual({ version: EVIDENCE_ANSWER_VERSION, decision: 'abstain', reason });
    expect(verifier.verify).not.toHaveBeenCalled();
  });

  it('does not equate a correct 70-minute quote with support for a question about places', async () => {
    verifier.verify.mockImplementation(async (request) => ({ ...supported(request), decision: 'not_supported' }));
    const result = await service.execute({ ...input(), question: 'Cuantas plazas nuevas hay?' });
    expect(verifier.verify.mock.calls[0][0].question).toBe('Cuantas plazas nuevas hay?');
    expect(result).toEqual({ version: EVIDENCE_ANSWER_VERSION, decision: 'abstain', reason: 'not_supported' });
    expect(result).not.toHaveProperty('answer'); expect(result).not.toHaveProperty('citations');
  });

  it('allows an explicit negative fact when the semantic verifier supports that exact question', async () => {
    const content = 'No. No se han anunciado plazas nuevas.';
    provider.propose.mockResolvedValue(proposal(content, content));
    expect(await service.execute({ question: 'Se han anunciado plazas nuevas?', sources: [source(content)] })).toMatchObject({ decision: 'answer', answer: content });
  });

  it('abstains when semantic support is uncertain, despite a structurally correct quote', async () => {
    verifier.verify.mockImplementation(async (request) => ({ ...supported(request), decision: 'uncertain' }));
    expect(await service.execute(input())).toEqual({ version: EVIDENCE_ANSWER_VERSION, decision: 'abstain', reason: 'uncertain' });
  });

  it.each([
    ['unknown decision', (request: EvidenceSupportRequest) => ({ ...supported(request), decision: 'maybe' })],
    ['wrong version', (request: EvidenceSupportRequest) => ({ ...supported(request), version: 'evidence-support/v0' })],
    ['wrong digest', (request: EvidenceSupportRequest) => ({ ...supported(request), requestDigest: '0'.repeat(64) })],
    ['unbound verdict', () => ({ version: EVIDENCE_SUPPORT_VERSION, decision: 'supported' })],
    ['contradictory verdict', (request: EvidenceSupportRequest) => ({ ...supported(request), supported: false })],
    ['model answer', (request: EvidenceSupportRequest) => ({ ...supported(request), answer: 'invented answer' })],
    ['null verdict', () => null],
  ])('fails closed for %s', async (_name, verdict) => {
    verifier.verify.mockImplementation(async (request) => verdict(request));
    expect(await service.execute(input())).toEqual({ version: EVIDENCE_ANSWER_VERSION, decision: 'unavailable', reason: 'invalid_verification' });
  });

  it('denies a semantic verdict replayed for a different question', async () => {
    const first = await service.execute(input()); expect(first.decision).toBe('answer');
    const old = verifier.verify.mock.calls[0][0].requestDigest;
    verifier.verify.mockResolvedValue({ version: EVIDENCE_SUPPORT_VERSION, decision: 'supported', requestDigest: old });
    expect(await service.execute({ ...input(), question: 'Cuantas plazas hay?' })).toMatchObject({ decision: 'unavailable', reason: 'invalid_verification' });
    expect(verifier.verify.mock.calls[1][0].requestDigest).not.toBe(old);
  });

  it('binds the digest to the selected span and original source identity while ports receive opaque aliases', async () => {
    const evidence = [proposal().evidence[0], { ...proposal().evidence[0], start: 0, end: 8 }];
    provider.propose.mockResolvedValue({ ...proposal(), evidence, answerEvidenceIndex: 0 });
    await service.execute(input()); const first = verifier.verify.mock.calls[0][0].requestDigest;
    provider.propose.mockResolvedValue({ ...proposal(), evidence, answerEvidenceIndex: 1 });
    await service.execute(input()); expect(verifier.verify.mock.calls[1][0].requestDigest).not.toBe(first);
    await service.execute({ ...input(), sources: [source(text, 'different-origin')] });
    expect(verifier.verify.mock.calls[2][0].requestDigest).not.toBe(verifier.verify.mock.calls[1][0].requestDigest);
  });

  it('cannot alter the quoted answer by mutating caller input while the proposal is pending', async () => {
    const original = input(); const proposed = proposal(); let release!: (value: unknown) => void;
    provider.propose.mockReturnValue(new Promise((resolve) => { release = resolve; }));
    const pending = service.execute(original); await Promise.resolve();
    original.question = 'Changed question'; original.sources[0].text = 'Changed content'; original.sources[0].id = 'changed-id'; original.sources[0].sourceHash = hasher.fingerprint('Changed content');
    release(proposed); const result = await pending;
    expect(result).toMatchObject({ decision: 'answer', answer: '70 minutos', citations: [{ sourceId: 'cal-foo-unknown', quote: '70 minutos' }] });
    expect(verifier.verify.mock.calls[0][0].question).toBe('Cuanto dura el viaje?');
    expect(verifier.verify.mock.calls[0][0].sources[0].text).toBe(text);
  });

  it('cannot alter copied evidence spans while semantic verification is pending', async () => {
    const proposed = proposal(); let release!: (value: unknown) => void; let request!: EvidenceSupportRequest;
    let notifyStarted!: () => void; const started = new Promise<void>((resolve) => { notifyStarted = resolve; });
    provider.propose.mockResolvedValue(proposed);
    verifier.verify.mockImplementation((bound) => { request = bound; notifyStarted(); return new Promise((resolve) => { release = resolve; }); });
    const pending = service.execute(input());
    await started;
    proposed.evidence[0].start = 0; proposed.evidence[0].end = 2;
    release(supported(request)); expect(await pending).toMatchObject({ decision: 'answer', answer: '70 minutos' });
  });

  it.each(['provider', 'verifier'])('reports %s outages without exposing raw errors or inventing an answer', async (stage) => {
    const sensitive = 'private-key and personal@example.test';
    (stage === 'provider' ? provider.propose : verifier.verify).mockRejectedValue(new Error(sensitive));
    const result = await service.execute(input());
    expect(result).toMatchObject({ decision: 'unavailable', reason: stage === 'provider' ? 'proposal_unavailable' : 'verification_unavailable' });
    expect(JSON.stringify(result)).not.toContain(sensitive); expect(result).not.toHaveProperty('answer');
    expect(provider.propose).toHaveBeenCalledOnce(); expect(verifier.verify).toHaveBeenCalledTimes(stage === 'provider' ? 0 : 1);
  });

  it.each(['provider', 'verifier'])('bounds %s timeout, signals abort and never retries or accepts a late response', async (stage) => {
    vi.useFakeTimers(); let release!: (value: unknown) => void;
    const port = stage === 'provider' ? provider.propose : verifier.verify;
    port.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    const pending = service.execute(input()); await vi.advanceTimersByTimeAsync(5000);
    const result = await pending;
    expect(result).toMatchObject({ decision: 'unavailable', reason: stage === 'provider' ? 'proposal_timeout' : 'verification_timeout' });
    expect(port.mock.calls[0][1].aborted).toBe(true); expect(port).toHaveBeenCalledOnce();
    release(stage === 'provider' ? proposal() : supported(verifier.verify.mock.calls[0][0]));
    await Promise.resolve();
    expect(provider.propose).toHaveBeenCalledOnce(); expect(verifier.verify).toHaveBeenCalledTimes(stage === 'provider' ? 0 : 1);
  });

  it('fails closed when the fingerprint dependency is unavailable or returns an invalid digest', async () => {
    for (const fingerprint of [() => { throw new Error('private dependency error'); }, () => 'bad']) {
      const isolated = new AnswerFromEvidenceUseCase(provider, verifier, { fingerprint });
      expect(await isolated.execute(input())).toMatchObject({ decision: 'unavailable', reason: 'fingerprint_unavailable' });
    }
    expect(provider.propose).not.toHaveBeenCalled(); expect(verifier.verify).not.toHaveBeenCalled();
  });

  it.each([0, -1, 0.5, 10001, Infinity])('rejects unsafe timeout configuration %s', (timeout) => {
    expect(() => new AnswerFromEvidenceUseCase(provider, verifier, hasher, timeout)).toThrow(ValidationError);
  });
});
