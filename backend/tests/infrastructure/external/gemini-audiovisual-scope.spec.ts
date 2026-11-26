import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient } from '../../../src/infrastructure/external/gemini.client';
import { TokenTaximeter } from '../../../src/infrastructure/monitoring/token-taximeter';
import { ANALYSIS_PROMPT_DEEP } from '../../../src/infrastructure/external/prompts/analysis.prompt';

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return { generateContent: generate, embedContent: vi.fn() };
    }
  },
}));

const incident = 'El artículo relata la presentación de un prototipo municipal.';
const reported = 'La autora sostiene que la grabación es auténtica.';
const omitted = 'El vídeo supera la prueba del algodón y tampoco hubo control remoto.';
const limitation = 'La autenticidad no se ha verificado mediante la grabación original.';
const content =
  'La cronista describe un vídeo de la feria. Sostiene que la grabación es auténtica porque parece una toma continua. ' +
  'El capítulo incluye requisitos técnicos y una descripción extensa de la exposición. '.repeat(12);
const input = { title: 'Prototipos en una feria municipal', source: 'Fuente de prueba', content, language: 'es' };
const base = {
  evidenceProtocol: 'source-spans-v1',
  biasEvidence: [],
  summary: incident,
  factualityStatus: 'plausible_but_unverified',
  should_escalate: false,
  reliabilityScore: 70,
  traceabilityScore: 72,
};

function respond(payload: Record<string, unknown>) {
  generate.mockResolvedValue({ response: { text: () => JSON.stringify(payload), usageMetadata: null } });
}

function client() {
  return new GeminiClient('offline-key', new TokenTaximeter());
}

beforeEach(() => { generate.mockReset(); });

describe('audiovisual statements at the Gemini adapter boundary', () => {
  it('keeps the attributed report and scope limit, and discards independent authenticity assertions in deep output', async () => {
    respond({
      ...base,
      summary: [incident, omitted, reported, limitation].join(' '),
      factCheck: {
        claims: [reported, { claim: omitted, supportedByArticle: true }, 'Tampoco se utilizó control remoto.', limitation],
        verdict: 'SupportedByArticle',
        reasoning: 'Hemos inspeccionado el vídeo original.',
      },
      reliabilityComment: 'Este análisis verifica que el vídeo es auténtico.',
      analysis: { explanation: 'La cronista describe una feria en tono informativo.' },
      deep: {
        sections: {
          known: [omitted, 'La presentación incluyó un prototipo.'],
          unknown: [limitation],
          risks: ['Atribuir al análisis comprobaciones fuera de su alcance.'],
          quoteEvidenceIds: [],
        },
      },
    });
    const result = await client().analyzeArticle({ ...input, analysisMode: 'deep' });

    expect(result.summary).toEqual([incident, reported, limitation].join(' '));
    expect(result.factCheck.claims).toEqual([reported, limitation]);
    expect(result.factCheck.reasoning).toBe('Sin informacion suficiente para verificar');
    expect(result.explanation).toBe('La cronista describe una feria en tono informativo.');
    expect(result.reliabilityComment).toBeUndefined();
    expect(result.deep?.sections.known).toEqual(['La presentación incluyó un prototipo.']);
    expect(result.factualityStatus).toBe('no_determinable');
    expect(result.should_escalate).toBe(true);
    expect(result.qualityNotice).toContain('Este análisis se basa en el texto.');
    expect(result.qualityNotice).toContain('Se omitieron afirmaciones audiovisuales');
    expect(result.formatError).toBe(false);
    expect(generate).toHaveBeenCalledOnce();
  });

  it('retains a source-attributed technical claim and keeps audiovisual scope visible', async () => {
    const claim = 'Según el artículo, la autora considera que la grabación no fue editada.';
    respond({ ...base, summary: incident + ' ' + claim, factCheck: { claims: [claim], verdict: 'SupportedByArticle' } });

    const result = await client().analyzeArticle({ ...input, analysisMode: 'standard' });

    expect(result.summary).toBe(incident + ' ' + claim);
    expect(result.factCheck.claims).toEqual([claim]);
    expect(result.factCheck.verdict).toBe('SupportedByArticle');
    expect(result.qualityNotice).toContain('requiere una comprobación aparte');
    expect(result.qualityNotice).not.toContain('Se omitieron');
    expect(result.should_escalate).toBe(false);
  });

  it('keeps ordinary described scenes and unrelated results when an article merely mentions a video', async () => {
    const scene = 'El vídeo muestra el pabellón y varios stands.';
    const attendance = 'El informe confirma que acudieron 380 personas.';
    respond({ ...base, summary: scene, factCheck: { claims: [scene, attendance], verdict: 'SupportedByArticle' } });

    const result = await client().analyzeArticle({
      ...input, analysisMode: 'standard',
      content: 'La publicación menciona un vídeo del pabellón. El informe recoge los datos de participación por jornada. '.repeat(10),
    });

    expect(result.summary).toBe(scene);
    expect(result.factCheck.claims).toEqual([scene, attendance]);
    expect(result.factualityStatus).toBe('plausible_but_unverified');
    expect(result.qualityNotice).toBeUndefined();
    expect(result.should_escalate).toBe(false);
  });

  it('falls back to a scope summary and an insufficient verdict when only unsafe assertions were supplied', async () => {
    respond({
      ...base, summary: omitted,
      factCheck: {
        claims: [omitted, 'Según el vídeo, la grabación es auténtica.'],
        verdict: 'SupportedByArticle',
      },
    });
    const result = await client().analyzeArticle({ ...input, analysisMode: 'standard' });

    expect(result.summary).toBe('El análisis se limita a la información disponible en el texto.');
    expect(result.factCheck.claims).toEqual([]);
    expect(result.factCheck.verdict).toBe('InsufficientEvidenceInArticle');
    expect(result.should_escalate).toBe(true);
    expect(result.formatError).toBe(false);
  });

  it('combines rejection of unknown quotation IDs with the independent audiovisual scope notice', async () => {
    respond({ ...base, biasEvidence: [{ evidenceId: 'missing', explanation: 'Cita' }], summary: omitted });

    const result = await client().analyzeArticle({ ...input, analysisMode: 'standard' });

    expect(result.biasIndicators).toEqual([]);
    expect(result.qualityNotice).toContain('referencias de evidencia invalidas');
    expect(result.qualityNotice).toContain('Se omitieron afirmaciones audiovisuales');
    expect(result.should_escalate).toBe(true);
  });
});

describe('compact deep generation', () => {
  it('requests bounded JSON at the existing token cap and uses only the text inside claim objects for compatibility', async () => {
    respond({
      ...base,
      factCheck: {
        claims: [incident, { evidenceId: 'span-not-a-claim' }, { statement: reported, quoteEvidenceIds: ['unused'] }],
        verdict: 'SupportedByArticle',
      },
      deep: {
        sections: { known: [], unknown: [limitation], risks: ['Confundir una hipótesis con un hecho.'], quoteEvidenceIds: [] },
      },
    });
    const result = await client().analyzeArticle({ ...input, analysisMode: 'deep' });

    const request = generate.mock.calls[0][0];
    const prompt = request.contents[0].parts[0].text as string;
    expect(request.generationConfig).toMatchObject({ maxOutputTokens: 2200, temperature: 0 });
    expect(prompt).toContain('factCheck.claims: hasta 4 cadenas planas');
    expect(prompt).toContain('JSON esperado');
    const templateTail = ANALYSIS_PROMPT_DEEP.slice(ANALYSIS_PROMPT_DEEP.indexOf('JSON esperado'));
    const example = JSON.parse(templateTail.slice(templateTail.indexOf('{')));
    expect(example).not.toHaveProperty('biasScoreNormalized');
    expect(example).not.toHaveProperty('factualityStatus');
    expect(example.factCheck.claims).toEqual(['string']);
    expect(result.factCheck.claims).toEqual([incident, reported]);
    expect(result.deep?.sections).toEqual({
      known: [], unknown: [limitation], risks: ['Confundir una hipótesis con un hecho.'], quotes: [],
    });
    expect(generate).toHaveBeenCalledOnce();
  });
});


it('excludes exact but contextless citations from a fresh legacy-shaped response', async () => {
  const independent = 'El consejo mantuvo abierta la consulta municipal.';
  const relative = 'Lo que le permitió volver a debatir el asunto.';
  const credits = 'Foto: Equipo de archivo.';
  respond({
    summary: independent,
    biasIndicators: ['Contexto: «' + relative + '»', 'Foco: «' + independent + '»'],
    deep: { sections: { known: [independent], quotes: [relative, credits, independent] } },
  });
  const result = await client().analyzeArticle({
    ...input, content: [independent, relative, credits, 'El equipo presentó los plazos.'].join(' '),
    analysisMode: 'deep',
  });

  expect(result.deep?.sections.quotes).toEqual([independent]);
  expect(result.biasIndicators).toEqual(['Foco: «' + independent + '»']);
  expect(result.qualityNotice).toContain('sin contexto');
  expect(generate).toHaveBeenCalledOnce();
});
