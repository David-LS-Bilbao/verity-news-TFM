type Row = Record<string, unknown>;
const object = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): boolean => typeof value === 'string';
const nullableText = (value: unknown): boolean => value === null || text(value);
const count = (value: unknown): boolean => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const number = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const nullableNumber = (value: unknown): boolean => value === null || number(value);
const money = (value: unknown): boolean => typeof value === 'string' && /^\d{1,40}$/.test(value);
const nullableMoney = (value: unknown): boolean => value === null || money(value);
const fields = (row: Row, names: string[], check: (value: unknown) => boolean): boolean => names.every(name => check(row[name]));
const array = (value: unknown, check: (row: unknown) => boolean): boolean => Array.isArray(value) && value.every(check);
const status = (value: unknown): boolean => ['PENDING','COMPLETED','FAILED','TIMEOUT','CANCELLED'].includes(String(value));
const filters = (value: unknown): boolean => object(value) && nullableText(value.from) && nullableText(value.to);
const optionalCount = (row: Row, names: string[]): boolean => names.every(name => row[name] === undefined || count(row[name]));
const errorRow = (value: unknown): boolean => object(value) && fields(value, ['id','module','operationKey','createdAt'], text) &&
  fields(value, ['requestId','correlationId'], nullableText) &&
  status(value.status) && fields(value, ['provider','model','errorCode','errorMessage'], nullableText);
const totals = (value: unknown): boolean => object(value) && fields(value, ['runs','promptTokens','completionTokens','totalTokens'], count) &&
  money(value.estimatedCostMicrosEur) && nullableNumber(value.avgLatencyMs) && optionalCount(value, ['tokenizedRuns','costedRuns','latencyRuns']);
const grouped = (value: unknown, key: string): boolean => object(value) && text(value[key]) &&
  fields(value, ['runs','totalTokens'], count) && money(value.estimatedCostMicrosEur);
const promptRef = (value: unknown): boolean => value === null || (object(value) && fields(value,
  ['id','module','promptKey','version','templateHash','sourceFile'], text) && typeof value.isActive === 'boolean');
const run = (value: unknown): boolean => errorRow(value) && object(value) &&
  fields(value, ['endpoint','userId','entityType','entityId','promptVersionId','completedAt'], nullableText) &&
  ['promptTokens','completionTokens','totalTokens','latencyMs'].every(key => value[key] === null || count(value[key])) &&
  nullableMoney(value.estimatedCostMicrosEur) && promptRef(value.promptVersion);
const prompt = (value: unknown): boolean => object(value) && promptRef(value) && fields(value, ['createdAt','updatedAt'], text) &&
  count(value.runs) && nullableText(value.lastUsedAt);
const metrics = (value: unknown): boolean => object(value) && fields(value, ['runs','errorRuns','totalTokens'], count) &&
  optionalCount(value, ['tokenizedRuns','costedRuns','latencyRuns']) && money(value.estimatedCostMicrosEur) && money(value.totalLatencyMs) &&
  nullableNumber(value.avgTokens) && nullableMoney(value.avgCostMicrosEur) && nullableNumber(value.avgLatencyMs) && number(value.errorRate);

/** Source success is structural, never just HTTP 200. Unknown values are not coerced to zero. */
export function validAiUsageData(endpoint: string, value: unknown): boolean {
  if (!object(value)) return false;
  if (endpoint === 'overview') return filters(value.filters) && totals(value.totals) &&
    array(value.byStatus, row => object(row) && status(row.status) && count(row.runs)) &&
    array(value.byModule, row => grouped(row, 'module')) && array(value.byOperation, row => grouped(row, 'operationKey')) &&
    array(value.byProviderModel, row => object(row) && fields(row, ['provider','model'], nullableText) &&
      fields(row, ['runs','totalTokens'], count) && money(row.estimatedCostMicrosEur)) && array(value.recentErrors, errorRow);
  if (endpoint === 'runs') return count(value.total) && array(value.runs, run);
  if (endpoint === 'prompts') return count(value.total) && array(value.promptVersions, prompt);
  if (endpoint === 'compare') return filters(value.filters) && ['Module','Operation','Provider','Model'].every(name =>
    array(value['by'+name], row => object(row) && nullableText(row[name === 'Operation' ? 'operationKey' : name.toLowerCase()]) && metrics(row)));
  return false;
}
