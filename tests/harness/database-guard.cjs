'use strict';

// Pure preflight: no DB client, dotenv, DNS or network imports.
const TARGETS = Object.freeze({
  verity: { variable: 'VERITY_TEST_DATABASE_URL', database: 'verity_news_integration_test', port: '55432' },
  mba: { variable: 'MBA_TEST_DATABASE_URL', database: 'media_bias_atlas_integration_test', port: '55433' },
});

function requireIntegrationDatabase({ module, env = process.env }) {
  const target = Object.hasOwn(TARGETS, module) ? TARGETS[module] : undefined;
  if (!target) throw new Error('Integración bloqueada: módulo desconocido.');
  if (env.INTEGRATION_DATABASE_DISPOSABLE !== '1') {
    throw new Error('Integración bloqueada: requiere INTEGRATION_DATABASE_DISPOSABLE=1.');
  }
  const raw = env[target.variable];
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('Integración bloqueada: define ' + target.variable + ' explícitamente.');
  }
  let url;
  try { url = new URL(raw); } catch {
    throw new Error('Integración bloqueada: URL de pruebas inválida.');
  }
  const query = [...url.searchParams.entries()];
  const invalid =
    raw !== raw.trim() ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.port !== target.port ||
    url.pathname !== '/' + target.database ||
    Boolean(url.hash) ||
    query.length > 1 ||
    query.some(([key, value]) => key !== 'schema' || value !== 'public');
  if (invalid) {
    throw new Error('Integración bloqueada: usa el destino loopback, puerto y base desechable del módulo; solo schema=public está permitido.');
  }
  return raw;
}

module.exports = { requireIntegrationDatabase };
