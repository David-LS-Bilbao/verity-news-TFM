'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, 'deploy/v2', file), 'utf8');

test('both V2 backend images include the shared guard at the runtime lookup path', () => {
  const cases = [
    ['Dockerfile.verity-backend', '/workspace/backend/dist/infrastructure/config', '../../../../'],
    ['Dockerfile.mba-backend', '/workspace/media-bias-atlas/backend/dist/infrastructure/ai', '../../../../../'],
  ];
  for (const [file, compiledDirectory, relative] of cases) {
    const dockerfile = read(file);
    assert.equal(path.posix.resolve(compiledDirectory, relative + 'tools/ops/lifetime-ai-budget.cjs'),
      '/workspace/tools/ops/lifetime-ai-budget.cjs');
    assert.match(dockerfile, /COPY tools\/test-budget\/guard\.cjs \/workspace\/tools\/test-budget\/guard\.cjs/);
    assert.match(dockerfile, /COPY tools\/ops\/lifetime-ai-budget\.cjs \/workspace\/tools\/ops\/lifetime-ai-budget\.cjs/);
    assert.doesNotMatch(dockerfile, /COPY\s+\.\s+\.|migrate deploy|initialize --approved-total-eur/);
    const ignore = read(file + '.dockerignore');
    assert.match(ignore, /^\*\*/m);
    assert.match(ignore, /\*\*\/\.env\*/);
    assert.match(ignore, /!tools\/test-budget\/guard\.cjs/);
    assert.match(ignore, /!tools\/ops\/lifetime-ai-budget\.cjs/);
  }
});

test('isolated package probe mounts one read-only ledger without network or credentials', () => {
  const compose = read('compose.budget-smoke.yml');
  assert.equal((compose.match(/source: \$\{VERITY_BUDGET_PROBE_DIR:\?/g) || []).length, 2);
  assert.equal((compose.match(/target: \/root\/\.codex\/project-state\/verity-news/g) || []).length, 2);
  assert.equal((compose.match(/network_mode: none/g) || []).length, 2);
  assert.equal((compose.match(/read_only: true/g) || []).length, 4);
  assert.doesNotMatch(compose, /GEMINI_API_KEY|BIAS_AI_API_KEY|\.env\.local|initialize --approved-total-eur/);
});
