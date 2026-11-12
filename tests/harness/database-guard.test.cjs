const { test } = require('node:test');
const assert = require('node:assert/strict');
const { requireIntegrationDatabase } = require('./database-guard.cjs');

const verity = 'postgresql://fixture:fixture@127.0.0.1:55432/verity_news_integration_test?schema=public';
const mba = 'postgresql://fixture:fixture@127.0.0.1:55433/media_bias_atlas_integration_test';
const options = (module, url, disposable = '1') => ({
  module,
  env: {
    [module === 'verity' ? 'VERITY_TEST_DATABASE_URL' : 'MBA_TEST_DATABASE_URL']: url,
    INTEGRATION_DATABASE_DISPOSABLE: disposable,
  },
});

test('acepta únicamente el destino explícito de cada módulo', () => {
  assert.equal(requireIntegrationDatabase(options('verity', verity)), verity);
  assert.equal(requireIntegrationDatabase(options('mba', mba)), mba);
  for (const host of ['localhost', '[::1]']) {
    const url = verity.replace('127.0.0.1', host);
    assert.equal(requireIntegrationDatabase(options('verity', url)), url);
  }
});

test('no utiliza DATABASE_URL ni valores por defecto', () => {
  assert.throws(() => requireIntegrationDatabase({ module: 'verity', env: { DATABASE_URL: verity, INTEGRATION_DATABASE_DISPOSABLE: '1' } }), /VERITY_TEST_DATABASE_URL/);
});

test('exige confirmación expresa de base desechable', () => {
  for (const flag of [undefined, '', 'true', '0']) {
    const input = options('verity', verity);
    input.env.INTEGRATION_DATABASE_DISPOSABLE = flag;
    assert.throws(() => requireIntegrationDatabase(input), /INTEGRATION_DATABASE_DISPOSABLE/);
  }
});

test('rechaza módulos desconocidos', () => {
  for (const module of ['other', '__proto__', 'constructor']) {
    assert.throws(() => requireIntegrationDatabase({ module, env: {} }), /módulo/);
  }
});

for (const [name, url] of Object.entries({
  protocolo: verity.replace('postgresql:', 'https:'),
  hostRemoto: verity.replace('127.0.0.1', 'db.example.com'),
  aliasLocal: verity.replace('127.0.0.1', 'localhost.example.com'),
  puertoDesarrollo: verity.replace('55432', '5433'),
  baseDesarrollo: verity.replace('verity_news_integration_test', 'verity_news'),
  otroModulo: mba,
  overrideHost: verity + '&host=db.example.com',
  overrideHostaddr: verity + '&hostaddr=192.0.2.1',
  overrideOptions: verity + '&options=-csearch_path%3Dother',
  schemaAjeno: verity.replace('schema=public', 'schema=other'),
  schemaDuplicado: verity + '&schema=other',
  fragmento: verity + '#fragment',
  rutaExtra: verity.replace('_test?', '_test/extra?'),
  cadenaInvalida: 'not a database URL',
  nombreCodificado: verity.replace('verity_news', '%76erity_news'),
  vacia: '',
  espacios: ' ' + verity,
})) {
  test('rechaza ' + name + ' antes de conectar y sin revelar credenciales', () => {
    assert.throws(() => requireIntegrationDatabase(options('verity', url)), (error) => {
      assert.equal(error.message.includes('fixture:fixture'), false);
      if (url) assert.equal(error.message.includes(url), false);
      return true;
    });
  });
}

test('no modifica el entorno recibido', () => {
  const input = options('verity', verity); const before = { ...input.env };
  requireIntegrationDatabase(input); assert.deepEqual(input.env, before);
});
