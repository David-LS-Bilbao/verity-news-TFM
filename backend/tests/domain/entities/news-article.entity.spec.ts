import { describe, expect, it, vi, afterEach } from 'vitest';
import { NewsArticle, type ArticleAnalysis } from '../../../src/domain/entities/news-article.entity';
import { ANALYSIS_PROMPT_VERSION } from '../../../src/domain/services/article-analysis-freshness';

const firstDate = new Date('2026-01-01T00:00:00Z');
const secondDate = new Date('2026-02-01T00:00:00Z');
const thirdDate = new Date('2026-03-01T00:00:00Z');

function article(storedAnalysis: string | null = null): NewsArticle {
  return NewsArticle.reconstitute({
    id: 'article-1',
    title: 'Titular',
    description: null,
    content: null,
    url: 'https://example.com/article',
    urlToImage: null,
    source: 'Medio',
    author: null,
    publishedAt: firstDate,
    category: null,
    topicId: null,
    language: 'es',
    embedding: null,
    summary: null,
    biasScore: null,
    analysis: storedAnalysis,
    analyzedAt: storedAnalysis ? firstDate : null,
    internalReasoning: null,
    isFavorite: false,
    fetchedAt: firstDate,
    updatedAt: firstDate,
  });
}

function analysis(
  mode: 'standard' | 'deep',
  promptVersion = ANALYSIS_PROMPT_VERSION
): ArticleAnalysis {
  return {
    analysisModeUsed: mode,
    promptVersion,
    summary: `Resumen ${mode}`,
    internal_reasoning: `Justificación ${mode}`,
    biasScore: 0.1,
    biasRaw: -1,
    biasScoreNormalized: mode === 'deep' ? 0.2 : 0.1,
    biasIndicators: [],
    clickbaitScore: 20,
    reliabilityScore: 70,
    traceabilityScore: 80,
    factualityStatus: 'no_determinable',
    evidence_needed: [],
    should_escalate: false,
    sentiment: 'neutral',
    mainTopics: [],
    factCheck: { claims: [], verdict: 'InsufficientEvidenceInArticle', reasoning: '' },
    ...(mode === 'deep' ? { deep: { sections: { known: ['Primer hecho'] } } } : {}),
  };
}

describe('NewsArticle stored analysis', () => {
  afterEach(() => vi.useRealTimers());

  it('mantiene el estándar previo al escribir o actualizar el análisis profundo', () => {
    vi.useFakeTimers();
    const standard = analysis('standard');
    const deep = analysis('deep');
    vi.setSystemTime(firstDate);
    const afterStandard = article().withAnalysis(standard);
    vi.setSystemTime(secondDate);
    const afterDeep = afterStandard.withAnalysis(deep);
    vi.setSystemTime(thirdDate);
    const updatedDeep = { ...deep, summary: 'Resumen profundo actualizado' };
    const saved = afterDeep.withAnalysis(updatedDeep).withFavorite(true);

    expect(saved.getStoredAnalysis()).toEqual({ analysis: updatedDeep, analyzedAt: thirdDate });
    expect(saved.getStoredAnalysis(true)).toEqual({ analysis: updatedDeep, analyzedAt: thirdDate });
    expect(saved.getStoredAnalysis(false)).toEqual({ analysis: standard, analyzedAt: firstDate });
    expect(saved.isFavorite).toBe(true);
    expect(saved.getParsedAnalysis()).toEqual(updatedDeep);
    expect(JSON.parse(saved.analysis!)).toHaveProperty('__standardAnalysis');
    expect(JSON.parse(saved.toJSON().analysis!)).not.toHaveProperty('__standardAnalysis');
    expect(JSON.parse(saved.toJSON().analysis!)).not.toHaveProperty('promptVersion');
  });

  it('un estándar nuevo no cambia columnas ni procedencia del análisis profundo', () => {
    vi.useFakeTimers();
    const deep = analysis('deep', '1.3.1');
    const standard = analysis('standard');
    vi.setSystemTime(firstDate);
    const afterDeep = article().withAnalysis(deep);
    expect(afterDeep.getStoredAnalysis(false)).toEqual({ analysis: deep, analyzedAt: firstDate });
    vi.setSystemTime(secondDate);
    const saved = afterDeep.withAnalysis(standard);

    expect(saved.summary).toBe(deep.summary);
    expect(saved.biasScore).toBe(deep.biasScoreNormalized);
    expect(saved.internalReasoning).toBe(deep.internal_reasoning);
    expect(saved.analyzedAt).toEqual(firstDate);
    expect(saved.updatedAt).toEqual(secondDate);
    expect(saved.getStoredAnalysis(true)).toEqual({ analysis: deep, analyzedAt: firstDate });
    expect(saved.getStoredAnalysis(false)).toEqual({ analysis: standard, analyzedAt: secondDate });
  });

  it('usa el profundo vigente como base de la vista estándar si el estándar propio es anterior', () => {
    const standard = analysis('standard', '1.3.1');
    const deep = analysis('deep');
    const saved = article().withAnalysis(standard).withAnalysis(deep);

    expect(saved.getStoredAnalysis(false)?.analysis).toEqual(deep);
    expect(JSON.parse(saved.analysis!).__standardAnalysis.analysis).toEqual(standard);
  });

  it('lee un JSON histórico plano y no acepta ranuras inyectadas por el nuevo análisis', () => {
    const { analysisModeUsed, promptVersion, ...legacyDeep } = analysis('deep');
    const injected = {
      ...analysis('deep'),
      __standardAnalysis: { analysis: analysis('standard'), analyzedAt: firstDate.toISOString() },
    };
    const legacy = article(JSON.stringify(legacyDeep));
    expect(legacy.getStoredAnalysis(true)).toEqual({ analysis: legacyDeep, analyzedAt: firstDate });

    const saved = article().withAnalysis(injected);
    expect(saved.getStoredAnalysis(false)?.analysis).toEqual(analysis('deep'));
    expect(JSON.parse(saved.analysis!)).not.toHaveProperty('__standardAnalysis');
  });

  it.each([null, [], {}, { analysis: analysis('deep'), analyzedAt: firstDate.toISOString() },
    { analysis: analysis('standard'), analyzedAt: 'no es una fecha' }])(
    'ignora una ranura estándar inválida (%j)',
    (slot) => {
      const deep = analysis('deep');
      const saved = article(JSON.stringify({ ...deep, __standardAnalysis: slot }));

      expect(saved.getStoredAnalysis(false)).toEqual({ analysis: deep, analyzedAt: firstDate });
      expect(saved.getParsedAnalysis()).toEqual(deep);
      expect(JSON.parse(saved.toJSON().analysis!)).not.toHaveProperty('__standardAnalysis');
    }
  );
});
