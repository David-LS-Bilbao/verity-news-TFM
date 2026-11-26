import { describe, expect, it } from 'vitest';
import { ARTICLE_BIAS_PROMPT_VERSION, buildArticleBiasInstructions, buildArticleBiasInputContext, buildArticleBiasPrompt } from '../../src/infrastructure/ai/articleBiasPrompt';

const input = { articleId: 'offline-fixture', title: 'La portavoz afirma: "Debemos revisar los horarios"', url: 'https://fixture.example.invalid/noticia', publishedAt: '2026-11-14T10:00:00Z' };
describe('MBA editorial voice prompt policy', () => {
 it('versions the candidate and distinguishes reported speech from editorial endorsement', () => {
  expect(ARTICLE_BIAS_PROMPT_VERSION).toBe('1.1.1');
  const instructions = buildArticleBiasInstructions();
  expect(instructions).toContain('declaraciones atribuidas a protagonistas');
  expect(instructions).toContain('no demuestra por si solo que el autor o el medio comparta');
  expect(instructions).toContain('por si sola no es una senal de sesgo ideologico');
  expect(instructions).toContain('no hay evidencia editorial suficiente, usa UNCLEAR');
 });
 it('retains the possibility of genuine editorial evidence without assuming party or publisher ground truth', () => {
  const instructions = buildArticleBiasInstructions();
  expect(instructions).toContain('un texto marcado Editorial:');
  expect(instructions).toContain('no todos los titulares politicos son indeterminados');
  expect(instructions).toContain('No deduzcas la etiqueta por el nombre del protagonista, su partido, el dominio ni la reputacion del medio');
  expect(instructions).toContain('LEFT|CENTER_LEFT|CENTER|CENTER_RIGHT|RIGHT|UNCLEAR');
 });
 it('does not infer an interview or meeting from an ambiguous attribution headline', () => {
  const title = 'Persona A, a Persona B: "Hay que revisar los horarios"';
  const prompt = buildArticleBiasPrompt({ ...input, title });
  expect(prompt).toContain('title: ' + title);
  expect(prompt).toContain('No inventes entrevistas, reuniones, debates, mitines, lugares ni circunstancias');
  expect(prompt).toContain('conserva solo quien afirma que');
  expect(prompt).toContain('no supongas que hablaron en una entrevista ni que estuvieron juntos');
 });
 it('keeps the supplied headline and metadata intact and does not assert body or URL retrieval', () => {
  const context = buildArticleBiasInputContext(input), prompt = buildArticleBiasPrompt(input);
  expect(prompt).toContain(context);
  expect(context).toContain(input.title);
  expect(context).toContain(input.url);
  expect(context).not.toContain('content:');
  expect(prompt).toContain('no has leido el cuerpo ni accedido a la URL');
  expect(prompt).toContain('Conserva las atribuciones en el resumen');
 });
});
