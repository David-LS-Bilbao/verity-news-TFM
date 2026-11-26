import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_PROMPT,
  ANALYSIS_PROMPT_DEEP,
  ANALYSIS_PROMPT_LOW_COST,
  ANALYSIS_PROMPT_MODERATE,
} from '../../../../src/infrastructure/external/prompts/analysis.prompt';

// These are offline prompt-contract checks, not evidence of model compliance.
const variants = [
  ['standard', ANALYSIS_PROMPT],
  ['low_cost', ANALYSIS_PROMPT_LOW_COST],
  ['moderate', ANALYSIS_PROMPT_MODERATE],
  ['deep', ANALYSIS_PROMPT_DEEP],
] as const;

describe.each(variants)('editorial fidelity contract: %s', (_mode, prompt) => {
  it('preserves tentative identification, negation and conditions in summaries and claims', () => {
    expect(prompt).toContain('summary y factCheck.claims deben preservar');
    expect(prompt).toContain('negacion, modalidad, condicion y alcance temporal');
    expect(prompt).toContain('el objeto parece ser un satelite');
    expect(prompt).toContain('no ha decidido actuar');
    expect(prompt).toContain('contrapuntos esenciales');
  });

  it('does not turn explanatory mechanisms into author recommendations', () => {
    expect(prompt).toContain('Una explicacion causal NO equivale a una recomendacion');
    expect(prompt).toContain('sin crear propuestas nuevas ni atribuir soluciones');
    expect(prompt).toContain('NO significa proponer interrumpir el transporte');
  });

  it('restricts reliability to internal evidence without publisher reputation', () => {
    expect(prompt).toContain('reliabilityScore, traceabilityScore y reliabilityComment se basan SOLO en evidencia interna');
    expect(prompt).toContain('NO uses reputacion, prestigio, popularidad o confianza previa');
    expect(prompt).toContain('Mencionar un documento no demuestra que lo hayas consultado');
  });

  it('separates evaluative author voice from unsupported political inference', () => {
    expect(prompt).toContain('puede haber elogio, critica, humor o encuadre favorable sin evidencia de orientacion politica');
    expect(prompt).toContain('No afirmes "ausencia de juicios de valor" si el narrador valora');
    expect(prompt).toContain('No trates una cita de un protagonista como indicador de voz editorial');
  });

  it('requires literal spans, labels paraphrases and chooses short complete excerpts', () => {
    expect(prompt).toContain('tambien en analysis.explanation y biasComment');
    expect(prompt).toContain('fragmento continuo EXACTO del TITLE o CONTENT');
    expect(prompt).toContain('Una parafrasis debe identificarse como tal');
    expect(prompt).toContain('hasta 24 palabras');
    expect(prompt).toContain('No cortes una cita a mitad de expresion');
  });

  it('preserves all qualifiers attached to identifiers and quantities or omits the detail', () => {
    expect(prompt).toContain('cada identificador concreto y cada cifra');
    expect(prompt).toContain('conserva TODOS esos calificadores vinculados al dato o elimina ese detalle');
    expect(prompt).toContain('un claim conserve la reserva NO corrige un summary');
  });

  it('requires original punctuation inside continuous literal spans', () => {
    expect(prompt).toContain('no sustituyas una coma por un punto');
    expect(prompt).toContain('no añadas un punto final y no unas fragmentos');
    expect(prompt).toContain('elige otra subcadena corta sin repuntuarla');
  });

  it('does not label a first step or explanation as a proposed solution', () => {
    expect(prompt).toContain('describe lo que el lector NO puede concluir');
    expect(prompt).toContain('No llames "solucion propuesta" a una explicacion');
    expect(prompt).toContain('si no hay una recomendacion expresa');
  });

  it('keeps extraction noise and unverified completeness outside article conclusions', () => {
    expect(prompt).toContain('No incorpores titulares relacionados, promociones, cookies o creditos');
    expect(prompt).toContain('NO acredita el articulo completo ni verificacion externa');
  });
});
