import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient } from '../../../src/infrastructure/external/gemini.client';
import { TokenTaximeter } from '../../../src/infrastructure/monitoring/token-taximeter';
import { buildEvidenceCatalog } from '../../../src/infrastructure/external/source-evidence';
const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock('@google/generative-ai', () => ({ GoogleGenerativeAI: class { getGenerativeModel() { return { generateContent: generate, embedContent: vi.fn() }; } } }));
const title = 'Informe de una prueba sintetica';
const content = 'Una ventaja decisiva, segun el informe. El resultado requiere cautela. La directora conserva su cargo. ' + 'El documento presenta limites observables. '.repeat(12);
const input = { title, source: 'Fuente de prueba', content, language: 'es', analysisMode: 'deep' as const };
const base = { summary: 'El informe describe el resultado y sus limites.', biasRaw: 5, articleLeaning: 'indeterminada', factualityStatus: 'no_determinable', deep: { sections: { known: ['El texto presenta un informe.'], unknown: ['Sin contraste externo.'], risks: ['Confundir el texto con verdad externa.'] } } };
const reply = (payload: unknown) => ({ response: { text: () => JSON.stringify(payload), usageMetadata: null } });
const catalogFrom = (request: { contents: { parts: { text: string }[] }[] }): { id: string; text: string }[] => JSON.parse(request.contents[0].parts[0].text.split('SOURCE_EVIDENCE_CATALOG=')[1]);
beforeEach(() => { generate.mockReset(); });

describe('structured evidence via the public Gemini client', () => {
  it.each(['low_cost', 'moderate', 'standard', 'deep'] as const)('reconstructs exact source spans in %s with one request and no internal IDs in the public result', async analysisMode => {
    let selected: { id: string; text: string } | undefined;
    generate.mockImplementation(async request => {
      selected = catalogFrom(request).find(x => x.text.includes('Una ventaja decisiva,'));
      expect(selected).toBeDefined();
      return reply({ ...base, evidenceProtocol: 'source-spans-v1', biasEvidence: [{ evidenceId: selected!.id, explanation: 'Encuadre favorable' }], biasIndicators: ['Una cita libre inventada'], deep: { sections: { ...base.deep.sections, quoteEvidenceIds: [selected!.id], quotes: ['Texto que no aparece en la fuente.'] } } });
    });
    const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({ ...input, analysisMode });
    expect(result.biasIndicators).toEqual(['Encuadre favorable: «' + selected!.text + '»']);
    expect(result.deep?.sections.quotes).toEqual([selected!.text]);
    expect(content).toContain(selected!.text);
    expect(result.should_escalate).toBe(false);
    expect(result.formatError).toBe(false);
    expect(result).not.toHaveProperty('evidenceProtocol');
    expect(result).not.toHaveProperty('biasEvidence');
    expect(result.deep?.sections).not.toHaveProperty('quoteEvidenceIds');
    expect(generate).toHaveBeenCalledOnce();
  });
  it('rejects IDs from another article, removes accompanying legacy strings and requests review without a repair request', async () => {
    const foreign = buildEvidenceCatalog(title + '\nOtro documento completamente diferente.')[0].id;
    generate.mockResolvedValue(reply({ ...base, evidenceProtocol: 'source-spans-v1', biasEvidence: [{ evidenceId: foreign, explanation: 'Encuadre' }], biasIndicators: ['Encuadre: "La directora conserva su cargo."'], deep: { sections: { ...base.deep.sections, quoteEvidenceIds: [foreign], quotes: ['La directora conserva su cargo.'] } } }));
    const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle(input);
    expect(result.biasIndicators).toEqual([]);
    expect(result.deep?.sections.quotes).toEqual([]);
    expect(result.biasRaw).toBe(0);
    expect(result.should_escalate).toBe(true);
    expect(result.qualityNotice).toContain('referencias de evidencia invalidas');
    expect(result.formatError).toBe(false);
    expect(generate).toHaveBeenCalledOnce();
  });
  it('treats explicit empty selections as authoritative instead of reusing free citations', async () => {
    generate.mockResolvedValue(reply({ ...base, evidenceProtocol: 'source-spans-v1', biasEvidence: [], biasIndicators: ['Encuadre: "La directora conserva su cargo."'], deep: { sections: { ...base.deep.sections, quoteEvidenceIds: [], quotes: ['La directora conserva su cargo.'] } } }));
    const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle(input);
    expect(result.biasIndicators).toEqual([]);
    expect(result.deep?.sections.quotes).toEqual([]);
    expect(result.should_escalate).toBe(false);
    expect(generate).toHaveBeenCalledOnce();
  });
  it.each([{}, { evidenceProtocol: 'unknown' }, { evidenceProtocol: 'source-spans-v1', biasEvidence: 'wrong' }])('does not fall back to free citations with malformed protocol %j', async extra => {
    generate.mockResolvedValue(reply({ ...base, biasEvidence: [{ evidenceId: 7, explanation: 'Encuadre' }], ...extra, biasIndicators: ['Encuadre: "La directora conserva su cargo."'], deep: { sections: { ...base.deep.sections, quoteEvidenceIds: ['missing'], quotes: ['La directora conserva su cargo.'] } } }));
    const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle(input);
    expect(result.biasIndicators).toEqual([]);
    expect(result.deep?.sections.quotes).toEqual([]);
    expect(result.should_escalate).toBe(true);
    expect(generate).toHaveBeenCalledOnce();
  });
  it('keeps literal legacy responses compatible without passing them off as structured evidence', async () => {
    generate.mockResolvedValue(reply({ ...base, biasIndicators: ['Encuadre: "La directora conserva su cargo."'], deep: { sections: { ...base.deep.sections, quotes: ['La directora conserva su cargo.'] } } }));
    const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle(input);
    expect(result.deep?.sections.quotes).toEqual(['La directora conserva su cargo.']);
    expect(result.biasIndicators).toHaveLength(1);
    expect(generate).toHaveBeenCalledOnce();
  });
  it('never offers excluded source text or selection metadata as evidence and rejects a full-body reference', async () => {
    const longContent = 'Texto de contexto sin cifras. '.repeat(350) + 'ESTA EVIDENCIA SOLO ESTA EN EL CENTRO OMITIDO. ' + 'Texto final de contexto. '.repeat(350);
    const fullId = buildEvidenceCatalog(title + '\n' + longContent).find(x => x.text.includes('CENTRO OMITIDO'))!.id;
    generate.mockImplementation(async request => {
      const catalog = catalogFrom(request);
      expect(catalog.some(x => x.text.includes('CENTRO OMITIDO'))).toBe(false);
      expect(catalog.some(x => /original_length_chars|selection=HEAD|\[HEAD\]|\[TAIL\]|\[META\]|\[QUOTES_DATA\]/.test(x.text))).toBe(false);
      return reply({ ...base, evidenceProtocol: 'source-spans-v1', biasEvidence: [{ evidenceId: fullId, explanation: 'Encuadre' }], deep: { sections: { ...base.deep.sections, quoteEvidenceIds: [fullId] } } });
    });
    const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({ ...input, content: longContent });
    expect(result.biasIndicators).toEqual([]);
    expect(result.deep?.sections.quotes).toEqual([]);
    expect(result.should_escalate).toBe(true);
    expect(generate).toHaveBeenCalledOnce();
  });
});


it('preserves source spacing, Unicode composition and punctuation through resolution, repair and public projection', async () => {
  const literal = 'Una  ventaja\tdecisiva de la comisio\u0301n, con cautela.';
  generate.mockImplementation(async request => {
    const selected = catalogFrom(request).find(x => x.text === literal)!;
    expect(selected).toBeDefined();
    return reply({ ...base, evidenceProtocol: 'source-spans-v1', biasEvidence: [{ evidenceId: selected.id, explanation: 'Encuadre favorable' }], deep: { sections: { ...base.deep.sections, quoteEvidenceIds: [selected.id] } } });
  });
  const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({ ...input, content:literal + ' Contexto adicional del informe. '.repeat(12) });
  expect(result.biasIndicators).toEqual(['Encuadre favorable: «' + literal + '»']);
  expect(result.deep?.sections.quotes).toEqual([literal]);
  expect(generate).toHaveBeenCalledOnce();
});


it('versions the changed repair prompt independently and preserves IDs across a simulated repair', async () => {
  let selected: { id: string; text: string };
  generate.mockImplementationOnce(async request => {
    selected = catalogFrom(request)[1];
    return { response: { text: () => '{"summary":', usageMetadata: null } };
  }).mockImplementationOnce(async request => {
    const prompt = request.contents[0].parts[0].text;
    expect(prompt).toContain('Conserva evidenceProtocol, biasEvidence y quoteEvidenceIds');
    return reply({ ...base, evidenceProtocol: 'source-spans-v1', biasEvidence: [], deep: { sections: { ...base.deep.sections, quoteEvidenceIds: [selected.id] } } });
  });
  const observer = { startRun: vi.fn().mockResolvedValue('offline-observer-run'), completeRun: vi.fn().mockResolvedValue(undefined), failRun: vi.fn().mockResolvedValue(undefined) };
  const result = await new GeminiClient('offline-key', new TokenTaximeter(), { aiObservabilityService: observer as never }).analyzeArticle(input);
  expect(result.deep?.sections.quotes).toEqual([selected!.text]);
  expect(observer.startRun).toHaveBeenCalledWith(expect.objectContaining({ metadataJson: expect.objectContaining({ promptVersion: '1.1.0' }) }));
  expect(generate).toHaveBeenCalledTimes(2);
});
