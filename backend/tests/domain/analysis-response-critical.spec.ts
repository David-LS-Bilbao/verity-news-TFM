import { describe, expect, it } from 'vitest';
import { analysisResponseSchema } from '../../src/infrastructure/external/schemas/analysis-response.schema';

describe('LLM fact-check verdict schema boundary', () => {
 it.each([
  ['Verified', 'SupportedByArticle'],
  ['False', 'NotSupportedByArticle'],
  ['Mixed', 'InsufficientEvidenceInArticle'],
  ['Unproven', 'InsufficientEvidenceInArticle'],
 ])('normalizes legacy %s before validating the canonical enum', (verdict, expected) => {
  const parsed=analysisResponseSchema.parse({summary:'Resumen ficticio',factCheck:{claims:['Hecho declarado'],verdict:' '+verdict+' '}});
  expect(parsed.factCheck?.verdict).toBe(expected);
 });
 it.each(['SupportedByArticle','NotSupportedByArticle','InsufficientEvidenceInArticle'])('preserves canonical %s after trimming', verdict => {
  expect(analysisResponseSchema.parse({summary:'Resumen ficticio',factCheck:{verdict:' '+verdict+' '}}).factCheck?.verdict).toBe(verdict);
 });
 it.each([null,42,true,{},[],'unsupported-provider-value'])('rejects malformed verdict %j instead of promoting it to a supported claim', verdict => {
  expect(analysisResponseSchema.safeParse({summary:'Resumen ficticio',factCheck:{claims:['Hecho declarado'],verdict}}).success).toBe(false);
 });
 it('keeps the optional missing verdict unavailable for downstream insufficient-evidence handling', () => {
  expect(analysisResponseSchema.parse({summary:'Resumen ficticio',factCheck:{claims:['Hecho declarado']}}).factCheck?.verdict).toBeUndefined();
 });
});
