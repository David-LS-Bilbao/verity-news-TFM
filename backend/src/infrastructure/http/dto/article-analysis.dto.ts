/** Access follows the current authenticated subscription/entitlement, never an admin claim. */
export function canViewDeepAnalysis(viewer: unknown): boolean {
  if (!viewer || typeof viewer !== 'object' || Array.isArray(viewer)) return false;
  const user = viewer as Record<string, unknown>;
  const entitlement = user.entitlements;
  return user.subscriptionPlan === 'PREMIUM' || Boolean(entitlement && typeof entitlement === 'object' &&
    !Array.isArray(entitlement) && (entitlement as Record<string, unknown>).deepAnalysis === true);
}

/** Project a shared cached analysis for its viewer without mutating provenance or generation. */
export function sanitizeArticleAnalysis(value: unknown, viewer?: unknown): unknown {
  const deepAccess = canViewDeepAnalysis(viewer);
  const visit = (current: unknown, field?: string): unknown => {
    if (Array.isArray(current)) {
      const bounded = !deepAccess && (field === 'claims' || field === 'biasIndicators') ? current.slice(0, 5) : current;
      return bounded.map(item => visit(item));
    }
    if (current && typeof current === 'object') {
      return Object.fromEntries(Object.entries(current)
        .filter(([key]) => !/^(internal_?reasoning|__standardAnalysis|promptVersion)$/i.test(key) &&
          (deepAccess || !/^deep$/i.test(key)))
        .map(([key, nested]) => [key, visit(nested, key)]));
    }
    return current;
  };
  return visit(value);
}

export function parsePublicArticleAnalysis(value: string | null, viewer?: unknown): unknown {
  if (!value) return null;
  try { return sanitizeArticleAnalysis(JSON.parse(value), viewer); } catch { return null; }
}
