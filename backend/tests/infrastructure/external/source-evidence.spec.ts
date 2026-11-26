import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildEvidenceCatalog, resolveStructuredEvidence, SOURCE_EVIDENCE_PROTOCOL } from '../../../src/infrastructure/external/source-evidence';
const protocol = SOURCE_EVIDENCE_PROTOCOL;
const source = 'Una ventaja decisiva. La directora lleva 18 anos en el puesto. Otra conclusion.';
const catalog = buildEvidenceCatalog(source);
const evidence = (index = 0, explanation = 'Encuadre favorable') => ({ evidenceId: catalog[index].id, explanation });
const payload = () => ({ summary: 'Resumen existente', evidenceProtocol: protocol, biasEvidence: [evidence()], deep: { sections: { known: ['Conocido'], unknown: ['Limite'], quoteEvidenceIds: [catalog[1].id], quotes: ['Texto falso'] } }, biasIndicators: ['Texto falso'] });
const resolve = (input: Record<string, unknown>, text = source, maximum = 5) => resolveStructuredEvidence(input, text, maximum);

describe('source evidence catalog', () => {
  it('returns no artificial span for whitespace', () => {
    expect(buildEvidenceCatalog('')).toEqual([]); expect(buildEvidenceCatalog(' \n\t ')).toEqual([]);
  });
  it('keeps exact punctuation, whitespace and UTF-16 offsets', () => {
    const text = '  Un avance \t importante.\r\nUna conclusion  distinta!  ';
    const spans = buildEvidenceCatalog(text);
    expect(spans.map(x => x.text)).toEqual(['Un avance \t importante.', 'Una conclusion  distinta!']);
    for (const span of spans) expect(text.slice(span.start, span.end)).toBe(span.text);
    expect(spans[0].start).toBe(2); expect(spans[1].end).toBe(text.length - 2);
  });
  it('does not split surrogates or normalize decomposed source Unicode', () => {
    const text = '\u{1F680} cafe\u0301 municipal.\n\u{1F9ED} Otra observacion'; const spans = buildEvidenceCatalog(text);
    expect(spans[0].text).toBe('\u{1F680} cafe\u0301 municipal.'); expect(spans[1].start).toBe(text.indexOf('\u{1F9ED}'));
    expect(spans.every(x => text.slice(x.start, x.end) === x.text)).toBe(true);
  });
  it('abstains on a long sentence without a usable boundary and retains surrounding units', () => {
    const longSentence = Array.from({ length: 53 }, (_, index) => 'palabra' + index).join('  ');
    const text = `Un comienzo claro.\n${longSentence}.\nOtro párrafo sin punto`;

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual([
      'Un comienzo claro.',
      'Otro párrafo sin punto',
    ]);
  });
  it('prefers whole sentences and lines that fit, including one at the 24-word limit', () => {
    const clause = 'Una frase, con una aclaración; después, la precisión que permite entender mejor la noticia y valorar sus consecuencias en los próximos meses y años.';
    expect(clause.split(/\s+/u)).toHaveLength(24);
    const text = `${clause} ¿Otro dato?\r\nOtra línea: sin punto`;

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual([
      clause,
      '¿Otro dato?',
      'Otra línea: sin punto',
    ]);
  });
  it('groups clauses for context and preserves the literal text and offsets', () => {
    const statement = '🚀 La gestora mantuvo el objetivo del 3,5 % para el próximo año,';
    const condition = 'siempre que los salarios conserven su poder adquisitivo;';
    const update = 'el comité publicará la previsión definitiva antes de la próxima reunión.';
    const text = `  ${statement}  ${condition}\t${update}  `;
    const spans = buildEvidenceCatalog(text);

    expect(spans.map(span => span.text)).toEqual([`${statement}  ${condition}`, update]);
    for (const span of spans) {
      expect(text.slice(span.start, span.end)).toBe(span.text);
      expect(span.text.split(/\s+/u).length).toBeLessThanOrEqual(24);
    }
    expect(spans[0].start).toBe(2);
    expect(spans[1].start).toBe(text.indexOf(update));
  });
  it.each([',', ';', ':', '—'])('uses %s as an explicit clause boundary when a sentence exceeds 24 words', separator => {
    const main = `El informe distingue el objetivo de inflación del 3,5 % de las proyecciones anteriores y mantiene su previsión para el próximo trimestre${separator}`;
    const update = 'la autoridad estima que 3.5 millones de usuarios conservarán la tarifa actual.';
    const text = `${main} ${update}`;

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual([main, update]);
  });
  it('keeps decimal numbers, numeric ranges and times from creating clause boundaries', () => {
    const text = 'El informe publicado a las 10:30 registra 3,5 millones de casos en el primer tramo y 3.5 millones de euros de gasto para 15–20 municipios en el periodo más reciente.';

    expect(buildEvidenceCatalog(text)).toEqual([]);
  });
  it.each(['por la', 'de las', 'dos tiros libres de', 'y', 'SEGU\u0301N'])('skips a cut after the pending ending %s even with source punctuation', ending => {
    const lead = 'El equipo defendió su ventaja durante el último cuarto frente al rival que había dominado el primer tramo del encuentro';
    const unfinished = `«${lead} ${ending},»`;
    const completion = 'una intervención decisiva durante los minutos finales;';
    const independent = 'el marcador reflejó una diferencia mínima.';
    const text = `${unfinished} ${completion} ${independent}`;

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual([independent]);
  });
  it('retains a following clause after a standalone dash when the previous clause exceeds the word limit', () => {
    const longClause = Array.from({ length: 25 }, (_, index) => 'palabra' + index).join(' ');
    const followUp = 'el consejo actualizará las cifras más adelante.';

    expect(buildEvidenceCatalog(`${longClause} - ${followUp}`).map(span => span.text)).toEqual([followUp]);
  });
  it('also omits a short sentence that ends in a pending word', () => {
    const text = 'La crónica quedó en: «dos tiros libres de.»\nEl partido terminó con empate.';

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual(['El partido terminó con empate.']);
  });
  it('excludes credits and related-story labels while keeping surrounding source sentences', () => {
    const report = 'Ana Ruiz confirmó que el estudio encontró una subida del 12,5 %.';
    const update = 'Irene Núñez mantuvo la previsión del 4 % para abril.';
    const relatedProse = 'Noticias relacionadas con la reforma ocuparon la portada.';
    const text = [
      '  / Álvaro Martín Ana Ruiz El equipo logró una victoria decisiva.',
      report + ' / Álvaro Martín Ana Ruiz Difícilmente se olvidará la jornada. ' + update,
      'FOTO: Archivo regional, con licencia para la edición.',
      'Cre\u0301dito: Hemeroteca municipal.',
      'Noticias relacionadas una selección de artículos sobre la competición.',
      'El pie contiene metadatos — Fotografía: Archivo regional.',
      relatedProse,
    ].join('\r\n');

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual([report, update, relatedProse]);
  });
  it.each([
    'lo que le permitió imponerse en la final.',
    'Lo que les permitio\u0301 mantener la ventaja.',
    'Lo que provocó retrasos y fue motivo de protestas.',
    '«Lo cual sorprendió a los asistentes».',
    'por la cual cambió la programación.',
    'del cual salieron tres propuestas.',
    'cuyas estimaciones se publicaron después.',
  ])('omits a clearly dependent relative opening %s', fragment => {
    const sentence = 'La organización publicó el resultado.';
    expect(buildEvidenceCatalog(fragment + '\n' + sentence).map(span => span.text)).toEqual([sentence]);
  });
  it('keeps self-contained uses of lo que and restores no text from outside the source', () => {
    const first = 'Lo que faltaba era confirmar la cifra del 2 %.';
    const second = 'Lo que le permitió participar fue su acreditación.';
    const attached = 'La corredora recortó  \t la distancia, lo que le permitió imponerse en la última vuelta.';
    const text = first + '\n' + second + '\r\n  ' + attached + '  ';
    const spans = buildEvidenceCatalog(text);

    expect(spans.map(span => span.text)).toEqual([first, second, attached]);
    expect(spans[2].start).toBe(text.indexOf(attached));
    expect(text.slice(spans[2].start, spans[2].end)).toBe(attached);
  });
  it('keeps the antecedent and the relative together when shifting a cut makes them fit', () => {
    const first = 'El comité publicó el informe anual con cada uno de los resultados parciales;';
    const antecedent = 'la corredora recortó la distancia a falta de dos vueltas,';
    const relative = 'lo que le permitió imponerse con claridad.';
    const text = first + ' ' + antecedent + '  ' + relative;

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual([
      first,
      antecedent + '  ' + relative,
    ]);
  });
  it('omits a relative tail that cannot fit with its antecedent and keeps the independent follow-up', () => {
    const antecedent = 'La corredora redujo con decisión la distancia frente a la rival en la última vuelta,';
    const tail = 'lo que le permitió imponerse en una final que había sido muy disputada;';
    const independent = 'el jurado publicó el resultado definitivo.';
    const text = antecedent + '  ' + tail + ' ' + independent;

    expect(buildEvidenceCatalog(text).map(span => span.text)).toEqual([antecedent, independent]);
  });
  it('binds stable IDs to the exact complete input and individual offsets', () => {
    const a = buildEvidenceCatalog('Igual. Igual.'); const b = buildEvidenceCatalog('Igual. Otro.');
    expect(a).toEqual(buildEvidenceCatalog('Igual. Igual.')); expect(a[0].id).not.toBe(a[1].id); expect(a[0].id).not.toBe(b[0].id); expect(a[0].id).not.toBe(buildEvidenceCatalog(' Igual. Igual.')[0].id);
  });
});

describe('structured evidence resolution', () => {
  it('keeps legacy responses unchanged', () => {
    const input = { summary: 'Resumen', biasIndicators: ['Legacy'], deep: { sections: { quotes: ['Legacy'] } } };
    expect(resolve(input)).toEqual({ payload: input, used: false, rejected: false });
  });
  it.each([null, [], 1, 'value', false])('tolerates malformed root payload %s', input => {
    expect(resolve(input as never)).toEqual({ payload: {}, used: false, rejected: false });
  });
  it('reconstructs only source slices and clones nested objects', () => {
    const input = payload(); const before = JSON.stringify(input); const result = resolve(input);
    expect(result.used).toBe(true); expect(result.rejected).toBe(false);
    expect(result.payload.biasIndicators).toEqual(['Encuadre favorable: \u00abUna ventaja decisiva.\u00bb']);
    expect((result.payload.deep as any).sections).toEqual({ known: ['Conocido'], unknown: ['Limite'], quotes: ['La directora lleva 18 anos en el puesto.'] });
    expect(result.payload.summary).toBe('Resumen existente'); expect(result.payload).not.toHaveProperty('biasEvidence'); expect(result.payload).not.toHaveProperty('evidenceProtocol');
    expect(JSON.stringify(input)).toBe(before); expect(result.payload.deep).not.toBe(input.deep);
  });
  it('treats empty structured arrays as authoritative over legacy', () => {
    const result = resolve({ ...payload(), biasEvidence: [], deep: { sections: { quoteEvidenceIds: [], quotes: ['Inventado'] } } });
    expect(result.rejected).toBe(false); expect(result.payload.biasIndicators).toEqual([]); expect((result.payload.deep as any).sections.quotes).toEqual([]);
  });
  it.each([undefined, null, 'source-spans-v0', 1])('rejects mismatched protocol %s', evidenceProtocol => {
    const input: Record<string, unknown> = { ...payload(), evidenceProtocol }; if (evidenceProtocol === undefined) delete input.evidenceProtocol;
    const result = resolve(input); expect(result.used).toBe(true); expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toEqual([]); expect((result.payload.deep as any).sections.quotes).toEqual([]);
  });
  it('recognizes quote IDs alone as an incomplete structured protocol', () => {
    const result = resolve({ deep: { sections: { quoteEvidenceIds: [catalog[0].id], quotes: ['Legacy'] } } });
    expect(result.used).toBe(true); expect(result.rejected).toBe(true); expect((result.payload.deep as any).sections.quotes).toEqual([]);
  });
  it.each([undefined, null, {}, 'not-array'])('rejects malformed bias references %s', biasEvidence => {
    const result = resolve({ evidenceProtocol: protocol, biasEvidence, biasIndicators: ['Legacy'] });
    expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toEqual([]); expect(result.payload).not.toHaveProperty('deep');
  });
  it('rejects IDs of filtered fragments for both indicators and deep quotes', () => {
    const credit = '/ Marta Pérez Diana Ruiz El equipo logró una victoria decisiva.';
    const detached = 'lo que le permitió imponerse en la final.';
    const independent = '🚀 El equipo anotó dos tantos.';
    const text = '  ' + [credit, detached, independent].join('\n  ');
    const sha = createHash('sha256').update(text).digest('hex').slice(0, 20);
    const ids = [credit, detached, independent].map(fragment => {
      const start = text.indexOf(fragment);
      return 's_' + sha + '_' + start + '_' + (start + fragment.length);
    });
    const result = resolve({
      evidenceProtocol: protocol,
      biasEvidence: ids.map(evidenceId => ({ evidenceId, explanation: 'Encuadre' })),
      deep: { sections: { quoteEvidenceIds: ids } },
    }, text);

    expect(protocol).toBe('source-spans-v1');
    expect(result.rejected).toBe(true);
    expect(result.payload).toEqual({
      biasIndicators: ['Encuadre: «' + independent + '»'],
      deep: { sections: { quotes: [independent] } },
    });
  });
  it('rejects unknown, fractional or cross-input IDs', () => {
    const other = buildEvidenceCatalog(source + ' Different.')[0].id;
    for (const evidenceId of ['unknown', other, 0.5, 1, null]) {
      const result = resolve({ evidenceProtocol: protocol, biasEvidence: [{ evidenceId, explanation: 'Encuadre' }] });
      expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toEqual([]);
    }
  });
  it.each([{ ...evidence(), text: 'Inventado' }, { ...evidence(), start: 0, end: 5 }, { evidenceId: catalog[0].id }, null, 'value'])('rejects extra/missing evidence fields %s', item => {
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: [item] }); expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toEqual([]);
  });
  it.each(['', '  ', 'x'.repeat(281), 'Una "cita"', 'Una \u00abcita\u00bb', 'Una \u201ccita\u201d', 'Linea\nNueva', 'Control\u0000'])('rejects invalid explanation %s', explanation => {
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: [evidence(0, explanation)] }); expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toEqual([]);
  });
  it('allows ordinary apostrophes in explanation', () => {
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: [evidence(0, " L'auteur valora el avance ")] });
    expect(result.rejected).toBe(false); expect(result.payload.biasIndicators).toEqual(["L'auteur valora el avance: \u00abUna ventaja decisiva.\u00bb"]);
  });
  it('deduplicates identical evidence at different offsets including Unicode/space equivalents', () => {
    const text = 'cafe\u0301 municipal. caf\u00e9   municipal.'; const spans = buildEvidenceCatalog(text);
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: spans.map(x => ({ evidenceId: x.id, explanation: 'Observacion' })), deep: { sections: { quoteEvidenceIds: spans.map(x => x.id) } } }, text);
    expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toHaveLength(1); expect((result.payload.deep as any).sections.quotes).toEqual([spans[0].text]);
  });
  it('does not count repeated IDs as additional indicators', () => {
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: [evidence(), evidence(0, 'Otro texto')] }); expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toHaveLength(1);
  });
  it('keeps valid siblings but never falls back for invalid ones', () => {
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: [evidence(), { evidenceId: 'unknown', explanation: 'Inventado' }], deep: { sections: { quoteEvidenceIds: [catalog[2].id, 1.5, 'unknown'], quotes: ['Legacy'] } } });
    expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toHaveLength(1); expect((result.payload.deep as any).sections.quotes).toEqual([catalog[2].text]);
  });
  it('enforces indicator and deep quote limits', () => {
    const text = Array.from({ length: 10 }, (_, i) => `Frase ${i}.`).join(' '); const spans = buildEvidenceCatalog(text);
    const input = { evidenceProtocol: protocol, biasEvidence: spans.map(x => ({ evidenceId: x.id, explanation: 'Encuadre' })), deep: { sections: { quoteEvidenceIds: spans.map(x => x.id) } } };
    const standard = resolve(input, text, 5); const deep = resolve(input, text, 8);
    expect(standard.rejected).toBe(true); expect(standard.payload.biasIndicators).toHaveLength(5); expect(deep.payload.biasIndicators).toHaveLength(8); expect((deep.payload.deep as any).sections.quotes).toHaveLength(4);
  });
  it.each([null, {}, { sections: null }, { sections: {} }, { sections: { quoteEvidenceIds: 'wrong', quotes: ['Legacy'] } }])('rejects malformed deep references %s', deep => {
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: [], deep }); expect(result.rejected).toBe(true); expect((result.payload.deep as any).sections.quotes).toEqual([]);
  });
  it('does not resolve references against an empty source', () => {
    const result = resolve(payload(), ''); expect(result.rejected).toBe(true); expect(result.payload.biasIndicators).toEqual([]); expect((result.payload.deep as any).sections.quotes).toEqual([]);
  });
  it('keeps capitalization distinctions in source evidence', () => {
    const text = 'Una ventaja. una ventaja.'; const spans = buildEvidenceCatalog(text);
    const result = resolve({ evidenceProtocol: protocol, biasEvidence: spans.map(x => ({ evidenceId: x.id, explanation: 'Encuadre' })) }, text);
    expect(result.rejected).toBe(false); expect(result.payload.biasIndicators).toHaveLength(2);
  });
  it.each([0, 9, 1.5, Number.NaN])('rejects invalid caller maximum %s', maximum => { expect(() => resolve({}, source, maximum)).toThrow(RangeError); });
});
