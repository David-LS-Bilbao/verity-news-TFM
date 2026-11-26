/**
 * NewsArticle Entity (Domain Layer)
 * Pure domain entity - NO external dependencies
 */

import { getAnalysisFreshness } from '../services/article-analysis-freshness';

export type ArticleAccessStatus = 'PUBLIC' | 'PAYWALLED' | 'RESTRICTED' | 'UNKNOWN';

export interface NewsArticleProps {
  id: string;
  title: string;
  description: string | null;
  content: string | null;
  url: string;
  urlToImage: string | null;
  source: string;
  author: string | null;
  publishedAt: Date;
  category: string | null; // DEPRECATED: Use topicId (Sprint 23)
  topicId: string | null; // Sprint 23: Foreign key to Topic table
  language: string;
  embedding: string | null;
  // AI Analysis fields
  summary: string | null;
  biasScore: number | null;
  analysis: string | null;
  analyzedAt: Date | null;
  internalReasoning: string | null; // Chain-of-Thought for XAI auditing
  // Content access control (paywall/restrictions)
  accessStatus?: ArticleAccessStatus;
  accessReason?: string | null;
  analysisBlocked?: boolean;
  // User features
  isFavorite: boolean;
  // Metadata
  fetchedAt: Date;
  updatedAt: Date;
}

/**
 * Fact-checking result for an article
 */
export interface FactCheck {
  claims: string[];
  verdict:
    | 'SupportedByArticle'
    | 'NotSupportedByArticle'
    | 'InsufficientEvidenceInArticle';
  reasoning: string;
}

/**
 * Token usage and cost information from Gemini API
 */
export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costEstimated: number; // En Euros
}

/**
 * Complete AI analysis of a news article
 */
export interface ArticleAnalysis {
  internal_reasoning?: string; // Chain-of-Thought (XAI auditing only, excluded from client response)
  formatError?: boolean; // True when model output could not be parsed to valid analysis JSON
  summary: string;
  qualityNotice?: string;
  category?: string; // AI-suggested category for the article
  analysisModeUsed?: 'low_cost' | 'moderate' | 'standard' | 'deep';
  promptVersion?: string; // Server-side analysis provenance

  // Legacy normalized score alias (0-1), kept for compatibility
  biasScore: number;

  // vNext scoring contract
  biasRaw: number; // -10..+10
  biasScoreNormalized: number; // abs(biasRaw)/10

  biasType?: string; // Tipo de sesgo: encuadre|omision|lenguaje|seleccion|ninguno
  biasIndicators: string[];
  // Comentario corto para UI (explicabilidad textual, sin hechos externos)
  biasComment?: string;
  // Tendencia ideologica del articulo (solo con evidencia citada suficiente)
  articleLeaning?: 'progresista' | 'conservadora' | 'extremista' | 'neutral' | 'indeterminada';
  // Confianza del leaning (opcional, derivada de la calidad de evidencia interna)
  leaningConfidence?: 'baja' | 'media' | 'alta';
  // Legacy alias para compatibilidad hacia atras (deprecado)
  biasLeaning?: 'progresista' | 'conservadora' | 'neutral' | 'indeterminada' | 'otra';
  clickbaitScore: number; // 0..100

  // reliabilityScore: fiabilidad basada SOLO en evidencia interna del texto (0-100)
  reliabilityScore: number;
  // traceabilityScore: trazabilidad interna de fuentes/citas/contexto (0-100)
  traceabilityScore: number;

  factualityStatus: 'no_determinable' | 'plausible_but_unverified';
  evidence_needed: string[];
  should_escalate: boolean;
  // Comentario corto sobre fiabilidad interna y evidencia faltante
  reliabilityComment?: string;

  sentiment: 'positive' | 'negative' | 'neutral';
  mainTopics: string[];
  factCheck: FactCheck;
  explanation?: string; // Transparencia AI Act: por que se asignaron estos scores
  deep?: {
    sections?: {
      known?: string[];
      unknown?: string[];
      quotes?: string[];
      risks?: string[];
    };
  };

  // Token Taximeter: Cost tracking (Sprint 8.2)
  usage?: TokenUsage;
}

interface StoredAnalysis {
  analysis: ArticleAnalysis;
  analyzedAt: Date | null;
}

const STANDARD_ANALYSIS_KEY = '__standardAnalysis';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readAnalysis(value: unknown): ArticleAnalysis | null {
  if (!isRecord(value) || typeof value.summary !== 'string') return null;
  const { [STANDARD_ANALYSIS_KEY]: _standardAnalysis, promptVersion, ...analysis } = value;
  return {
    ...analysis,
    ...(typeof promptVersion === 'string' ? { promptVersion } : {}),
  } as unknown as ArticleAnalysis;
}

function isDeepAnalysis(analysis: ArticleAnalysis): boolean {
  return analysis.analysisModeUsed === 'deep' ||
    (analysis.analysisModeUsed === undefined && isRecord(analysis.deep?.sections));
}

function readStandardAnalysis(value: unknown): StoredAnalysis | null {
  if (!isRecord(value)) return null;
  const analysis = readAnalysis(value.analysis);
  if (!analysis || isDeepAnalysis(analysis)) return null;

  if (value.analyzedAt === null) return { analysis, analyzedAt: null };
  if (typeof value.analyzedAt !== 'string') return null;

  const analyzedAt = new Date(value.analyzedAt);
  if (!Number.isFinite(analyzedAt.getTime()) || analyzedAt.toISOString() !== value.analyzedAt) {
    return null;
  }
  return { analysis, analyzedAt };
}

export class NewsArticle {
  private constructor(private readonly props: NewsArticleProps) {
    this.validate();
  }

  private validate(): void {
    if (!this.props.id || this.props.id.trim() === '') {
      throw new Error('NewsArticle ID is required');
    }
    if (!this.props.title || this.props.title.trim() === '') {
      throw new Error('NewsArticle title is required');
    }
    if (!this.props.url || this.props.url.trim() === '') {
      throw new Error('NewsArticle URL is required');
    }
    if (!this.props.source || this.props.source.trim() === '') {
      throw new Error('NewsArticle source is required');
    }
  }

  static create(props: NewsArticleProps): NewsArticle {
    return new NewsArticle(props);
  }

  static reconstitute(props: NewsArticleProps): NewsArticle {
    return new NewsArticle(props);
  }

  get id(): string {
    return this.props.id;
  }

  get title(): string {
    return this.props.title;
  }

  get description(): string | null {
    return this.props.description;
  }

  get content(): string | null {
    return this.props.content;
  }

  get url(): string {
    return this.props.url;
  }

  get urlToImage(): string | null {
    return this.props.urlToImage;
  }

  get source(): string {
    return this.props.source;
  }

  get author(): string | null {
    return this.props.author;
  }

  get publishedAt(): Date {
    return this.props.publishedAt;
  }

  get category(): string | null {
    return this.props.category;
  }

  get topicId(): string | null {
    return this.props.topicId;
  }

  get language(): string {
    return this.props.language;
  }

  get embedding(): string | null {
    return this.props.embedding;
  }

  get summary(): string | null {
    return this.props.summary;
  }

  get biasScore(): number | null {
    return this.props.biasScore;
  }

  get analysis(): string | null {
    return this.props.analysis;
  }

  get analyzedAt(): Date | null {
    return this.props.analyzedAt;
  }

  get internalReasoning(): string | null {
    return this.props.internalReasoning;
  }

  get accessStatus(): ArticleAccessStatus {
    return this.props.accessStatus ?? 'UNKNOWN';
  }

  get accessReason(): string | null {
    return this.props.accessReason ?? null;
  }

  get analysisBlocked(): boolean {
    return this.props.analysisBlocked ?? false;
  }

  get fetchedAt(): Date {
    return this.props.fetchedAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  get isAnalyzed(): boolean {
    return this.props.analyzedAt !== null;
  }

  get isFavorite(): boolean {
    return this.props.isFavorite;
  }

  private readAnalyses(): { primary: StoredAnalysis | null; standard: StoredAnalysis | null } {
    const raw = this.props.analysis;
    if (!raw) return { primary: null, standard: null };

    let stored: unknown;
    try {
      stored = JSON.parse(raw);
    } catch {
      return { primary: null, standard: null };
    }

    if (!isRecord(stored)) return { primary: null, standard: null };
    const analysis = readAnalysis(stored);
    if (!analysis) return { primary: null, standard: null };

    return {
      primary: { analysis, analyzedAt: this.props.analyzedAt },
      standard: isDeepAnalysis(analysis) ? readStandardAnalysis(stored[STANDARD_ANALYSIS_KEY]) : null,
    };
  }

  getStoredAnalysis(preferDeep?: boolean): StoredAnalysis | null {
    const { primary, standard } = this.readAnalyses();
    if (preferDeep === false && primary && standard) {
      const sharedIsCurrent = getAnalysisFreshness(primary.analysis.promptVersion) === 'current';
      const standardIsCurrent = getAnalysisFreshness(standard.analysis.promptVersion) === 'current';
      if (!sharedIsCurrent || standardIsCurrent) return standard;
    }
    return primary;
  }

  getParsedAnalysis(): ArticleAnalysis | null {
    return this.getStoredAnalysis()?.analysis ?? null;
  }

  /**
   * Deep analyses own the legacy columns. A later standard analysis has its own provenance.
   */
  withAnalysis(analysis: ArticleAnalysis): NewsArticle {
    const { [STANDARD_ANALYSIS_KEY]: _standardAnalysis, ...next } =
      analysis as ArticleAnalysis & { [STANDARD_ANALYSIS_KEY]?: unknown };
    const { primary, standard } = this.readAnalyses();
    const now = new Date();
    const nextIsDeep = isDeepAnalysis(next);

    if (!nextIsDeep && primary && isDeepAnalysis(primary.analysis)) {
      return NewsArticle.reconstitute({
        ...this.props,
        analysis: JSON.stringify({
          ...primary.analysis,
          [STANDARD_ANALYSIS_KEY]: { analysis: next, analyzedAt: now },
        }),
        updatedAt: now,
      });
    }

    const previousStandard = primary && !isDeepAnalysis(primary.analysis) ? primary : standard;
    const stored = nextIsDeep && previousStandard
      ? { ...next, [STANDARD_ANALYSIS_KEY]: previousStandard }
      : next;

    return NewsArticle.reconstitute({
      ...this.props,
      summary: next.summary,
      biasScore: next.biasScoreNormalized,
      analysis: JSON.stringify(stored),
      analyzedAt: now,
      internalReasoning: next.internal_reasoning || null, // Store for XAI auditing
      updatedAt: now,
    });
  }

  /**
   * Create a new instance with full content (from scraping)
   */
  withFullContent(content: string): NewsArticle {
    return NewsArticle.reconstitute({
      ...this.props,
      content,
      updatedAt: new Date(),
    });
  }

  /**
   * Create a new instance with image URL
   */
  withImage(imageUrl: string): NewsArticle {
    return NewsArticle.reconstitute({
      ...this.props,
      urlToImage: imageUrl,
      updatedAt: new Date(),
    });
  }

  /**
   * Create a new instance with article access status (paywall/restrictions)
   */
  withAccessStatus(params: {
    accessStatus: ArticleAccessStatus;
    accessReason?: string | null;
    analysisBlocked: boolean;
  }): NewsArticle {
    return NewsArticle.reconstitute({
      ...this.props,
      accessStatus: params.accessStatus,
      accessReason: params.accessReason ?? null,
      analysisBlocked: params.analysisBlocked,
      updatedAt: new Date(),
    });
  }

  withFavorite(isFavorite: boolean): NewsArticle {
    return NewsArticle.reconstitute({ ...this.props, isFavorite });
  }

  /**
   * Toggle favorite status
   */
  withFavoriteToggle(): NewsArticle {
    return NewsArticle.reconstitute({
      ...this.props,
      isFavorite: !this.props.isFavorite,
      updatedAt: new Date(),
    });
  }

  toJSON(): NewsArticleProps {
    const { internalReasoning, ...publicProps } = this.props;
    const primary = this.getParsedAnalysis();
    const { promptVersion, ...publicAnalysis } = primary ?? {};
    // Exclude internalReasoning from client responses (XAI auditing only per AI_RULES.md)
    return {
      ...publicProps,
      analysis: primary ? JSON.stringify(publicAnalysis) : null,
      accessStatus: this.accessStatus,
      accessReason: this.accessReason,
      analysisBlocked: this.analysisBlocked,
    } as NewsArticleProps;
  }
}
