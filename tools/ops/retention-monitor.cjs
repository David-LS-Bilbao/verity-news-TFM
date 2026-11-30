// Preview heartbeat and machine-readable alert signal. Notification delivery is configured separately.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const maintenance = require('./retention-maintenance.cjs');

function statusPath(env = process.env) {
  if (!env.RETENTION_STATUS_FILE || !path.isAbsolute(env.RETENTION_STATUS_FILE)) throw Error('Absolute status path required');
  return env.RETENTION_STATUS_FILE;
}
function readStatus(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return null; }
}
function writeStatus(file, status) {
  const temporary = file + '.tmp-' + process.pid;
  fs.writeFileSync(temporary, JSON.stringify(status) + '\n', { flag: 'wx', mode: 0o600 });
  try { fs.renameSync(temporary, file); }
  catch (error) { fs.unlinkSync(temporary); throw error; }
}
function assess(status, now, maxAgeHours, identity) {
  if (!Number.isInteger(maxAgeHours) || maxAgeHours < 1 || maxAgeHours > 168) throw Error('Invalid monitor interval');
  if (!status || !status.lastSuccessAt) return { alert: 'retention_preview_missing' };
  if (identity && (status.module !== identity.module || status.target !== identity.target)) return { alert: 'retention_preview_wrong_target' };
  if (!['passed', 'failed'].includes(status.lastStatus)) return { alert: 'retention_preview_invalid' };
  const success = new Date(status.lastSuccessAt).getTime();
  if (!Number.isFinite(success) || success > now.getTime()) return { alert: 'retention_preview_invalid' };
  if (status.lastStatus === 'failed') return { alert: 'retention_preview_failed' };
  if (now.getTime() - success > maxAgeHours * 3600000) return { alert: 'retention_preview_overdue' };
  return { status: 'ok' };
}
async function scheduledPreview(input, file, dependencies = {}) {
  const now = dependencies.now || new Date();
  const previous = (dependencies.read || readStatus)(file);
  const write = dependencies.write || writeStatus;
  try {
    const preview = await (dependencies.run || maintenance.run)(input);
    if (preview.mode !== 'preview') throw Error('Expected preview');
    const status = { module: input.module, target: input.target, lastAttemptAt: now.toISOString(),
      lastSuccessAt: now.toISOString(), lastStatus: 'passed', previewId: preview.previewId };
    write(file, status);
    return { status: 'ok', module: input.module, target: input.target, previewId: preview.previewId };
  } catch {
    write(file, { module: input.module, target: input.target, lastAttemptAt: now.toISOString(),
      lastSuccessAt: previous?.module === input.module && previous?.target === input.target
        ? previous.lastSuccessAt || null : null, lastStatus: 'failed' });
    return { alert: 'retention_preview_failed', module: input.module, target: input.target };
  }
}
async function main(argv = process.argv.slice(2), env = process.env) {
  const file = statusPath(env);
  if (argv.length === 1 && argv[0] === 'check') {
    const hours = Number(env.RETENTION_MAX_AGE_HOURS);
    if (!['verity', 'mba'].includes(env.RETENTION_EXPECTED_MODULE) ||
        !/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,63}$/.test(env.RETENTION_EXPECTED_TARGET || '')) throw Error('Expected monitor identity required');
    return assess(readStatus(file), new Date(), hours,
      { module: env.RETENTION_EXPECTED_MODULE, target: env.RETENTION_EXPECTED_TARGET });
  }
  if (argv[0] !== 'preview') throw Error('Use preview or check');
  const input = maintenance.parseArgs(argv, env);
  return scheduledPreview(input, file);
}
if (require.main === module) {
  main().then(result => { process.stdout.write(JSON.stringify(result) + '\n'); if (result.alert) process.exitCode = 1; })
    .catch(() => { process.stderr.write('{"alert":"retention_monitor_failed"}\n'); process.exitCode = 1; });
}
module.exports = { assess, scheduledPreview, main };
