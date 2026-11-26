import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient } from '../../../src/infrastructure/external/gemini.client';
import { TokenTaximeter } from '../../../src/infrastructure/monitoring/token-taximeter';
import type { ArticleAnalysis } from '../../../src/domain/entities/news-article.entity';
import type { AnalysisMode } from '../../../src/domain/services/gemini-client.interface';
import { ANALYSIS_PROMPT, ANALYSIS_PROMPT_DEEP, ANALYSIS_PROMPT_LOW_COST, ANALYSIS_PROMPT_MODERATE } from '../../../src/infrastructure/external/prompts/analysis.prompt';
import { analysisResponseSchema } from '../../../src/infrastructure/external/schemas/analysis-response.schema';
const generate = vi.hoisted(() => vi.fn());
vi.mock('@google/generative-ai', () => ({ GoogleGenerativeAI: class { getGenerativeModel() { return { generateContent: generate, embedContent: vi.fn() }; } } }));
type Parser = { parseAnalysisResponse(text: string, usage?: undefined, content?: string, mode?: AnalysisMode, evidenceText?: string): ArticleAnalysis };
const source = 'La comisión publica una revisión del horario del café municipal. El informe indica nuevo horario, consulta vecinal y acceso gratuito.';
const signals = ['Horario: "nuevo horario"', 'Participación: "consulta vecinal"', 'Acceso: "acceso gratuito"'];
const response = (body: unknown) => ({ response: { text: () => JSON.stringify(body), usageMetadata: null } });
function client() { return new GeminiClient('offline-fixture-key', new TokenTaximeter()); }
function parse(body: unknown, content = source, evidenceText = content) { return (client() as unknown as Parser).parseAnalysisResponse(JSON.stringify(body), undefined, content, 'standard', evidenceText); }
const baseline = { summary: 'El centro publica horarios y condiciones de acceso.', biasRaw: 4, biasIndicators: signals, articleLeaning: 'indeterminada', factCheck: { claims: ['Se publica un nuevo horario'], verdict: 'SupportedByArticle' } };
beforeEach(() => { generate.mockReset(); });
describe('Analysis method hard contracts without a provider', () => {
 it('rejects three fabricated quotations instead of treating them as supported evidence', () => {
  const result = parse({ ...baseline, biasRaw: 9, biasIndicators: ['Dato: "inventado alfa"', 'Dato: "inventado beta"', 'Dato: "inventado gamma"'] });
  expect(result.biasIndicators).toEqual([]); expect(result.biasRaw).toBe(0); expect(result.biasScoreNormalized).toBe(0); expect(result.articleLeaning).toBe('indeterminada'); expect(generate).not.toHaveBeenCalled();
 });
 it('cannot inflate one quotation by duplicating or rephrasing its indicator', () => {
  const result = parse({ ...baseline, biasRaw: 8, biasIndicators: ['Uno: "nuevo horario"', 'Dos: "NUEVO   HORARIO"', 'Tres: (nuevo horario)'] });
  expect(result.biasIndicators).toEqual(['Uno: "nuevo horario"']); expect(result.biasRaw).toBe(0);
 });
 it('requires every quotation in a retained indicator to occur in the source', () => {
  const result = parse({ ...baseline, biasIndicators: [...signals.slice(0, 2), 'Mixto: "acceso gratuito" y "dato inventado"'] });
  expect(result.biasIndicators).toEqual(signals.slice(0, 2)); expect(result.biasRaw).toBe(0);
 });
 it('matches Unicode composition and whitespace while preserving case and meaningful accents', () => {
  const result = parse({ ...baseline, biasIndicators: ['Una: “comisión”', 'Otra: «revisión   del horario»', 'Tercera: "café municipal"'] });
  expect(result.biasIndicators).toHaveLength(3); expect(result.biasRaw).toBe(4); expect(parse({ ...baseline, biasIndicators: ['Sin acento: "cafe municipal"'] }).biasIndicators).toEqual([]);
 });
 it.each([-12, -4, 4, 12])('derives normalized magnitude from clamped raw bias %s', raw => {
  const result = parse({ ...baseline, biasRaw: raw, biasScoreNormalized: 0.01 }); expect(result.biasRaw).toBe(Math.max(-10, Math.min(10, raw))); expect(result.biasScoreNormalized).toBe(Math.abs(result.biasRaw!) / 10); expect(result.biasScore).toBe(result.biasScoreNormalized);
 });
 it('does not accept quotations from article material excluded from model input', () => {
  const result = parse(baseline, source, 'Solo se ha enviado un extracto sin las citas.'); expect(result.biasIndicators).toEqual([]); expect(result.biasRaw).toBe(0);
 });
 it('does not assume quoted evidence when no source context is supplied', () => { expect(parse(baseline, '').biasIndicators).toEqual([]); });
 it('allows title evidence together with selected body through the public analysis boundary', async () => {
  generate.mockResolvedValue(response({ ...baseline, biasIndicators: ['Titular: "Acuerdo municipal"', ...signals.slice(0, 2)] }));
  const result = await client().analyzeArticle({ title: 'Acuerdo municipal', content: source.repeat(10), source: 'Fuente de pruebas', analysisMode: 'standard' }); expect(result.biasIndicators).toHaveLength(3); expect(result.biasRaw).toBe(4); expect(generate).toHaveBeenCalledOnce();
 });
 it('keeps title and selected-body evidence validation after a JSON repair', async () => {
  generate.mockResolvedValueOnce({ response: { text: () => 'not JSON', usageMetadata: null } }).mockResolvedValueOnce(response({ ...baseline, biasIndicators: ['Titular: "Acuerdo municipal"', ...signals.slice(0, 2)] }));
  const result = await client().analyzeArticle({ title: 'Acuerdo municipal', content: source.repeat(10), source: 'Fuente de pruebas', analysisMode: 'standard' });
  expect(result.formatError).toBe(false); expect(result.biasIndicators).toHaveLength(3); expect(result.biasRaw).toBe(4); expect(generate).toHaveBeenCalledTimes(2);
 });
 it.each(['standard', 'low_cost', 'moderate', 'deep'] as const)('includes actual quality metadata in the %s request', async mode => {
  generate.mockResolvedValue(response(baseline)); const content = source.repeat(10);
  await client().analyzeArticle({ title: 'Horario municipal', content, source: 'Fuente de pruebas', analysisMode: mode, inputQuality: 'snippet_rss', contentChars: content.length, textSource: 'rss_snippet' });
  const request = generate.mock.calls[0][0].contents[0].parts[0].text; expect(request).toContain('INPUT_QUALITY: snippet_rss'); expect(request).toContain('CONTENT_CHARS: ' + content.length); expect(request).toContain('TEXT_SOURCE: rss_snippet'); expect(generate).toHaveBeenCalledOnce();
 });
 it('keeps the deep prompt specimen compatible with the consumed top-level schema', () => {
  const block = ANALYSIS_PROMPT_DEEP.slice(ANALYSIS_PROMPT_DEEP.indexOf('JSON esperado')); const specimen = JSON.parse(block.slice(block.indexOf('{')));
  expect(analysisResponseSchema.safeParse(specimen).success).toBe(true); expect(specimen).toHaveProperty('biasRaw'); expect(specimen).toHaveProperty('reliabilityScore'); expect(specimen).toHaveProperty('factCheck.claims'); expect(specimen).toHaveProperty('deep.sections'); expect(specimen).not.toHaveProperty('verity'); expect(specimen).not.toHaveProperty('audit.retrieval_used');
 });
 it('preserves a deep response instead of silently losing its evidence', async () => {
  generate.mockResolvedValue(response({ ...baseline, deep: { sections: { known: ['Nuevo horario municipal'], unknown: ['Sin contraste externo'], quotes: ['nuevo horario'], risks: ['Entrada limitada'] } } }));
  const result = await client().analyzeArticle({ title: 'Horario municipal', content: source.repeat(10), source: 'Fuente de pruebas', analysisMode: 'deep' }); expect(result.formatError).toBe(false); expect(result.factCheck.claims).toEqual(baseline.factCheck.claims); expect(result.biasIndicators).toEqual(signals); expect(result.biasRaw).toBe(4); expect(result.deep?.sections.known).toEqual(['Nuevo horario municipal']); expect(generate).toHaveBeenCalledOnce();
 });
 it.each(['standard', 'low_cost', 'moderate', 'deep'] as const)('delivers editorial-voice policy and original article input to the %s request', async mode => {
  generate.mockResolvedValue(response(baseline)); const content = source.repeat(10);
  await client().analyzeArticle({ title: 'Editorial: horarios municipales', content, source: 'Fuente de pruebas', analysisMode: mode });
  const request = generate.mock.calls[0][0].contents[0].parts[0].text;
  expect(request).toContain('Distingue la voz editorial del autor');
  expect(request).toContain('por si sola no demuestra que el autor la comparta');
  expect(request).toContain('por si sola NO es un indicador de sesgo');
  expect(request).toContain('no lo ignores por tratar un tema politico');
  expect(request).toContain('No deduzcas ideologia');
  expect(request).toContain('biasEvidence=[] es valido');
  expect(request).toContain('aunque el texto sea largo');
  expect(request).toContain(content);
  expect(request).not.toContain('indeterminada" SOLO');
  expect(generate).toHaveBeenCalledOnce();
 });
 it('does not teach the model to manufacture evidence IDs from attribution', () => {
  expect(ANALYSIS_PROMPT).toContain('Una atribucion informativa no implica sesgo');
  expect(ANALYSIS_PROMPT).toContain('biasEvidence=[]');
  expect(ANALYSIS_PROMPT).toContain('No fabriques IDs para obtener tres indicadores');
  expect(ANALYSIS_PROMPT).not.toContain('FEW-SHOT 2');
 });
 it('requires nonempty deep limitations and interpretation risks without inventing dangers', () => {
  expect(ANALYSIS_PROMPT_DEEP).toContain('deep.sections.unknown: OBLIGATORIO al menos 1');
  expect(ANALYSIS_PROMPT_DEEP).toContain('deep.sections.risks: OBLIGATORIO al menos 1');
  expect(ANALYSIS_PROMPT_DEEP).toContain('no inventes amenazas, consecuencias ni incidentes');
  const block = ANALYSIS_PROMPT_DEEP.slice(ANALYSIS_PROMPT_DEEP.indexOf('JSON esperado'));
  const sample = JSON.parse(block.slice(block.indexOf('{')));
  expect(sample.deep.sections.unknown.length).toBeGreaterThanOrEqual(1);
  expect(sample.deep.sections.risks.length).toBeGreaterThanOrEqual(1);
  expect(sample.deep.sections.unknown[0]).toContain('contraste externo');
  expect(sample.deep.sections.risks[0]).toContain('Confundir las afirmaciones');
 });
 it('keeps internal support distinct from absence of external verification in all templates', () => {
  for (const prompt of [ANALYSIS_PROMPT, ANALYSIS_PROMPT_LOW_COST, ANALYSIS_PROMPT_MODERATE, ANALYSIS_PROMPT_DEEP]) { expect(prompt).toContain('SupportedByArticle'); expect(prompt).toContain('sin verificacion externa'); }
  expect(ANALYSIS_PROMPT).not.toContain('incluye literalmente: "no verificable con fuentes internas"');
 });
});
