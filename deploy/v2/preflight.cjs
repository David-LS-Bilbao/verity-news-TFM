// Structural staging gate: validates references and private file locations, never reads secret contents.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const IMAGE_KEYS = Object.freeze(['VERITY_V2_PGVECTOR_IMAGE', 'VERITY_V2_POSTGRES_IMAGE', 'VERITY_V2_VERITY_API_IMAGE', 'VERITY_V2_MBA_API_IMAGE', 'VERITY_V2_VERITY_WEB_IMAGE']);
const FILE_KEYS = Object.freeze(['VERITY_V2_DB_PASSWORD_FILE', 'VERITY_V2_MBA_DB_PASSWORD_FILE', 'VERITY_V2_DB_URL_FILE', 'VERITY_V2_MBA_DB_URL_FILE', 'VERITY_V2_FIREBASE_PRIVATE_KEY_FILE', 'VERITY_V2_ADMIN_API_SECRET_FILE']);

function inspectFile(file) {
  const stat = fs.lstatSync(file);
  return { regular: stat.isFile(), symbolic: stat.isSymbolicLink(), real: fs.realpathSync(file), mode: stat.mode };
}
function outsideRepository(file) {
  const relative = path.relative(ROOT, file);
  return relative !== '' && (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative));
}
function httpsUrl(value, originOnly) {
  let url;
  try { url = new URL(value); } catch { return false; }
  return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash &&
    url.hostname !== 'verity.davlos.es' && (!originOnly || url.origin === value);
}
function check(env = process.env, inspect = inspectFile) {
  for (const key of IMAGE_KEYS) {
    const ref = env[key];
    if (typeof ref !== 'string' || !/^[^\s@]+@sha256:[a-f0-9]{64}$/.test(ref) || /@sha256:0{64}$/.test(ref)) throw Error('Unpinned staging image');
  }
  for (const key of FILE_KEYS) {
    const file = env[key];
    if (typeof file !== 'string' || !path.isAbsolute(file) || !outsideRepository(file)) throw Error('Unsafe staging secret file');
    let detail;
    try { detail = inspect(file); } catch { throw Error('Missing staging secret file'); }
    if (!detail.regular || detail.symbolic || !outsideRepository(detail.real)) throw Error('Unsafe staging secret file');
    if (process.platform !== 'win32' && (detail.mode & 0o077) !== 0) throw Error('Staging secret file permissions are too broad');
  }
  if (!httpsUrl(env.VERITY_V2_PUBLIC_ORIGIN, true) || !httpsUrl(env.VERITY_V2_PUBLIC_API_URL, false)) throw Error('Invalid staging HTTPS destination');
  if (!env.VERITY_V2_FIREBASE_CLIENT_EMAIL?.endsWith('@verity-news-staging-768c7.iam.gserviceaccount.com')) throw Error('Invalid staging service identity');
  const ports = [env.VERITY_V2_UI_PORT, env.VERITY_V2_API_PORT].map(value => Number(value));
  if (ports.some((port, i) => !/^\d+$/.test([env.VERITY_V2_UI_PORT, env.VERITY_V2_API_PORT][i] ?? '') || !Number.isInteger(port) || port < 1024 || port > 65535) || ports[0] === ports[1]) throw Error('Invalid staging loopback ports');
  return { status: 'ready_for_review', images: IMAGE_KEYS.length, privateFiles: FILE_KEYS.length, loopbackPorts: 2, deploymentApproved: false };
}

function main(args = process.argv.slice(2)) {
  if (!args.length || (args.length === 1 && args[0] === 'plan')) {
    console.log(JSON.stringify({ command: 'check', connects: false, readsSecretContents: false, startsServices: false, requires: { images: IMAGE_KEYS, privateFiles: FILE_KEYS } }));
    return 0;
  }
  if (args.length !== 1 || args[0] !== 'check') return 1;
  try { console.log(JSON.stringify(check())); return 0; }
  catch { console.error('Staging preflight refused; no values or paths shown.'); return 1; }
}
if (require.main === module) process.exitCode = main();
module.exports = { check };
