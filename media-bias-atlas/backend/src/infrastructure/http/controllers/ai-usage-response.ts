// Explicit transport allowlist: stored diagnostics are never the dashboard contract.
const fields = new Set([
  'filters', 'from', 'to', 'totals', 'runs', 'promptTokens', 'completionTokens',
  'totalTokens', 'estimatedCostMicrosEur', 'avgLatencyMs', 'tokenizedRuns',
  'costedRuns', 'latencyRuns', 'byStatus', 'byModule', 'byOperation',
  'byProviderModel', 'byProvider', 'byModel', 'recentErrors', 'status', 'module',
  'operationKey', 'provider', 'model', 'id', 'entityType', 'promptVersionId',
  'createdAt', 'completedAt', 'latencyMs', 'promptVersion', 'promptVersions',
  'promptKey', 'version', 'templateHash', 'sourceFile', 'isActive', 'updatedAt',
  'lastUsedAt', 'page', 'pageSize', 'total', 'errorRuns', 'errorRate',
  'avgTokens', 'avgCostMicrosEur', 'totalLatencyMs', 'avgTokensPerRun', 'avgEstimatedCostMicrosEur', 'costCoverage', 'tokenCoverage',
]);
const suppressed = new Set(['userId', 'errorMessage', 'errorCode', 'metadataJson', 'endpoint', 'requestId', 'correlationId', 'entityId']);
export function aiUsageResponse(value: unknown): unknown {
  if (value === null || value === undefined || value instanceof Date || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(aiUsageResponse);
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (suppressed.has(key)) result[key] = null;
    else if (fields.has(key)) result[key] = aiUsageResponse(item);
  }
  return result;
}
