// Neither server-side requests nor browser navigation on admin surfaces belong in telemetry.
export function isAdminTelemetry(...fields: unknown[]): boolean {
  return fields.some(field => typeof field === 'string' &&
    /\/(?:admin|api\/internal\/(?:admin|ai-usage))(?:[/?#]|$)/i.test(field));
}
