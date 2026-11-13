/** Internal model reasoning is audit-only, including legacy nested copies. */
export function sanitizeArticleAnalysis(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeArticleAnalysis);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !/^internal_?reasoning$/i.test(key))
      .map(([key, nested]) => [key, sanitizeArticleAnalysis(nested)]));
  }
  return value;
}

export function parsePublicArticleAnalysis(value: string | null): unknown {
  if (!value) return null;
  try { return sanitizeArticleAnalysis(JSON.parse(value)); } catch { return null; }
}
