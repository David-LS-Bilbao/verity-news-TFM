// Increment when the article-analysis prompt changes. The Gemini adapter and cache share this identifier.
export const ANALYSIS_PROMPT_VERSION = '1.3.2';

export type AnalysisFreshness = 'current' | 'previous' | 'unversioned';

export function getAnalysisFreshness(version: unknown): AnalysisFreshness {
  if (typeof version !== 'string' || version.trim() === '') return 'unversioned';
  return version === ANALYSIS_PROMPT_VERSION ? 'current' : 'previous';
}
