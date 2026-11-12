const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');

for (const [module, folder, variable] of [
  ['verity', 'backend', 'VERITY_TEST_DATABASE_URL'],
  ['mba', 'media-bias-atlas/backend', 'MBA_TEST_DATABASE_URL'],
]) {
  for (const scenario of ['missing', 'development']) {
    test(module + ': config bloquea ' + scenario + ' antes de recoger suites', () => {
      const cwd = path.join(root, folder);
      const env = { ...process.env, NO_COLOR: '1', INTEGRATION_DATABASE_DISPOSABLE: '1' };
      delete env.VERITY_TEST_DATABASE_URL;
      delete env.MBA_TEST_DATABASE_URL;
      env.DATABASE_URL = 'postgresql://fixture:fixture@127.0.0.1:5433/verity_news';
      if (scenario === 'development') env[variable] = env.DATABASE_URL;
      const result = spawnSync(process.execPath, [path.join(cwd, 'node_modules/vitest/vitest.mjs'), 'run', '--config', 'vitest.integration.config.ts'], { cwd, env, encoding: 'utf8', timeout: 20000 });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 1);
      const output = result.stdout + result.stderr;
      assert.match(output, /Integración bloqueada/);
      assert.equal(output.includes('fixture:fixture'), false);
      assert.equal(output.includes('Test Files'), false);
    });
  }
}
