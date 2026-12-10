'use strict';
// Restores only category memberships observed in the bounded RSS snapshot to owned UAT.
const fs = require('node:fs');
const path = require('node:path');
const ci = require('../ci/integration.cjs');
const { reportFile } = require('./phase2-db.cjs');
const { withVerity } = require('../../tests/harness/ecosystem-fixture.cjs');
const { internationalSections } = require('../../backend/src/domain/services/feed-category-rules.json');
const ROOT = path.resolve(__dirname, '../..');
async function main(args) {
  if (!args.length || args[0] === 'plan') {
    console.log(JSON.stringify({ operation: 'restore-observed-categories', defaultConnects: false, writes: 'article_categories only in the explicitly owned active UAT database', excludes: ['new articles', 'bodies', 'images', 'analysis', 'V1', 'AI', 'external RSS'] }));
    return;
  }
  if (args.length !== 2 || args[0] !== 'run') throw Error('Use plan or run <catalog-report>');
  const session = JSON.parse(fs.readFileSync(path.join(ROOT, 'tmp/uat/status.json'), 'utf8'));
  if (session.project !== 'verity-v2-uat' || !session.ready || fs.readFileSync(path.join(ROOT, 'tmp/uat/owned'), 'utf8') !== session.session) throw Error('Active UAT ownership required');
  const report = JSON.parse(fs.readFileSync(reportFile(args[1]), 'utf8'));
  const allowed = new Set(['general', 'economia', 'deportes', 'tecnologia', 'ciencia', 'politica', 'internacional', 'cultura', 'salud', 'espana', 'entretenimiento']);
  const memberships = [];
  for (const row of report.results) {
    if (row.status !== 'parsed') continue;
    for (const reference of row.references) {
      if (reference.module !== 'verity') continue;
      if (!allowed.has(reference.category)) throw Error('Unknown catalog category');
      for (const item of row.sample || []) {
        if (!Number.isFinite(Date.parse(item.publishedAt || ''))) continue;
        const url = new URL(item.url); if (!['http:', 'https:'].includes(url.protocol)) throw Error('Invalid original URL');
        if (reference.category === 'espana' && internationalSections.includes(url.pathname.split('/').filter(Boolean)[0]?.toLowerCase() || '')) continue;
        memberships.push({ url: url.href, category: reference.category });
      }
    }
  }
  await withVerity(ci.integrationEnvironment('verity'), async client => {
    const result = await client.query(`INSERT INTO article_categories ("articleId", category)
      SELECT DISTINCT a.id, s.category FROM jsonb_to_recordset($1::jsonb) AS s(url text, category text)
      JOIN articles a ON a.url=s.url ON CONFLICT DO NOTHING`, [JSON.stringify(memberships)]);
    const totals = await client.query('SELECT count(*)::int AS memberships, count(DISTINCT "articleId")::int AS articles FROM article_categories');
    console.log(JSON.stringify({ status: 'passed', inserted: result.rowCount, ...totals.rows[0], paidAiCalls: 0, externalRssCalls: 0 }));
  });
}
if (require.main === module) main(process.argv.slice(2)).catch(() => { console.error('Category restore refused; private values omitted.'); process.exitCode = 1; });
module.exports = { main };
