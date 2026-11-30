'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { assess, scheduledPreview } = require('./retention-monitor.cjs');

const now = new Date('2026-11-30T12:00:00.000Z');
const input = { mode: 'preview', module: 'verity', target: 'disposable-verity' };

test('missing, failed and overdue preview each produce an alert', () => {
  assert.equal(assess(null, now, 24).alert, 'retention_preview_missing');
  assert.equal(assess({ lastSuccessAt: '2026-11-30T11:00:00.000Z', lastStatus: 'failed' }, now, 24).alert,
    'retention_preview_failed');
  assert.equal(assess({ lastSuccessAt: '2026-11-28T11:00:00.000Z', lastStatus: 'passed' }, now, 24).alert,
    'retention_preview_overdue');
  assert.equal(assess({ lastSuccessAt: '2026-11-30T11:00:00.000Z', lastStatus: 'passed' }, now, 24).status, 'ok');
  assert.equal(assess({ module: 'mba', target: 'disposable-mba', lastSuccessAt: '2026-11-30T11:00:00.000Z',
    lastStatus: 'passed' }, now, 24, input).alert, 'retention_preview_wrong_target');
  assert.throws(() => assess(null, now, 0), /Invalid monitor interval/);
});

test('scheduled preview records success without storing URL or payloads', async () => {
  let saved;
  const result = await scheduledPreview(input, 'status', { now, read: () => null, write: (_, value) => { saved = value; },
    run: async () => ({ mode: 'preview', previewId: 'a'.repeat(64), url: 'secret' }) });
  assert.equal(result.status, 'ok');
  assert.equal(saved.lastSuccessAt, now.toISOString());
  assert.equal(JSON.stringify(saved).includes('secret'), false);
});

test('failed scheduled preview records alert and retains last success time', async () => {
  let saved;
  const result = await scheduledPreview(input, 'status', { now,
    read: () => ({ module: 'verity', target: 'disposable-verity', lastSuccessAt: '2026-11-29T12:00:00.000Z' }),
    write: (_, value) => { saved = value; },
    run: async () => { throw Error('private endpoint'); } });
  assert.equal(result.alert, 'retention_preview_failed');
  assert.equal(saved.lastSuccessAt, '2026-11-29T12:00:00.000Z');
  assert.equal(saved.lastStatus, 'failed');
  assert.equal(JSON.stringify(result).includes('private endpoint'), false);
});

test('monitor CLI emits a failed status for a missed execution without database access', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'verity-retention-monitor-'));
  const file = path.join(directory, 'status.json');
  try {
    const result = spawnSync(process.execPath, [path.join(__dirname, 'retention-monitor.cjs'), 'check'], {
      env: { ...process.env, RETENTION_STATUS_FILE: file, RETENTION_MAX_AGE_HOURS: '24',
        RETENTION_EXPECTED_MODULE: 'verity', RETENTION_EXPECTED_TARGET: 'disposable-verity' }, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.deepEqual(JSON.parse(result.stdout), { alert: 'retention_preview_missing' });
    fs.writeFileSync(file, JSON.stringify({ module: 'verity', target: 'disposable-verity',
      lastStatus: 'passed', lastSuccessAt: '2020-01-01T00:00:00.000Z' }));
    const overdue = spawnSync(process.execPath, [path.join(__dirname, 'retention-monitor.cjs'), 'check'], {
      env: { ...process.env, RETENTION_STATUS_FILE: file, RETENTION_MAX_AGE_HOURS: '24',
        RETENTION_EXPECTED_MODULE: 'verity', RETENTION_EXPECTED_TARGET: 'disposable-verity' }, encoding: 'utf8' });
    assert.equal(overdue.status, 1);
    assert.deepEqual(JSON.parse(overdue.stdout), { alert: 'retention_preview_overdue' });
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(directory);
  }
});
