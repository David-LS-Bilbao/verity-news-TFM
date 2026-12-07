// Entry point for the isolated staging package. Never logs secret values.
'use strict';
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const PROJECT = 'verity-news-staging-768c7';
const MODES = Object.freeze({
  'verity-api': { script: '/workspace/backend/dist/index.js', secrets: ['DATABASE_URL', 'FIREBASE_PRIVATE_KEY', 'ADMIN_API_SECRET'], database: ['verity-db', 'verity_v2'] },
  'verity-migrate': { script: '/workspace/backend/node_modules/prisma/build/index.js', args: ['migrate', 'deploy'], secrets: ['DATABASE_URL'], database: ['verity-db', 'verity_v2'] },
  'mba-api': { script: '/workspace/media-bias-atlas/backend/dist/index.js', secrets: ['DATABASE_URL', 'FIREBASE_PRIVATE_KEY', 'ADMIN_API_SECRET'], database: ['mba-db', 'mba_v2'] },
  'mba-migrate': { script: '/workspace/media-bias-atlas/backend/node_modules/prisma/build/index.js', args: ['migrate', 'deploy'], secrets: ['DATABASE_URL'], database: ['mba-db', 'mba_v2'] },
  'verity-web': { script: '/workspace/frontend/server.js', secrets: ['ADMIN_API_SECRET'] },
});

function prepare(mode, input = process.env, readFile = (file) => fs.readFileSync(file, 'utf8')) {
  const chosen = MODES[mode];
  if (!chosen || input.NODE_ENV !== 'production') throw Error('Invalid staging mode');
  const env = { ...input };
  for (const key of chosen.secrets) {
    const fileKey = `${key}_FILE`, file = env[fileKey];
    if (env[key] !== undefined || typeof file !== 'string' || !/^\/run\/secrets\/[a-z][a-z0-9_]*$/.test(file)) throw Error('Invalid staging secret source');
    const raw = readFile(file);
    if (typeof raw !== 'string' || raw.length > 65536) throw Error('Invalid staging secret content');
    const value = raw.replace(/\r?\n$/, '');
    if (!value) throw Error('Empty staging secret');
    env[key] = value;
    delete env[fileKey];
  }
  if (chosen.database) {
    let url;
    try { url = new URL(env.DATABASE_URL); } catch { throw Error('Invalid staging database destination'); }
    if (!['postgresql:', 'postgres:'].includes(url.protocol) || url.hostname !== chosen.database[0] ||
        url.pathname !== `/${chosen.database[1]}` || url.username !== chosen.database[1] || !url.password) {
      throw Error('Invalid staging database destination');
    }
    if (env.DIRECT_URL !== undefined || env.DIRECT_URL_FILE !== undefined || env.POSTGRES_PRISMA_URL !== undefined ||
        env.POSTGRES_URL !== undefined || env.DATABASE_URL_UNPOOLED !== undefined) throw Error('Unexpected database override');
  }
  if (mode === 'verity-api' || mode === 'mba-api') {
    if (env.FIREBASE_PROJECT_ID !== PROJECT || !env.FIREBASE_CLIENT_EMAIL?.endsWith(`@${PROJECT}.iam.gserviceaccount.com`)) throw Error('Invalid staging Firebase identity');
  }
  if (mode === 'verity-api' && ['VERITY_BACKGROUND_JOBS_ENABLED', 'VERITY_VECTOR_BOOTSTRAP_ENABLED', 'VERITY_PRICING_BOOTSTRAP_ENABLED', 'VERITY_AI_ENABLED'].some(key => env[key] !== 'false')) throw Error('Unsafe Verity startup policy');
  if (mode === 'mba-api' && (env.MBA_PRICING_BOOTSTRAP_ENABLED !== 'false' || env.BIAS_AI_PROVIDER !== 'disabled')) throw Error('Unsafe MBA startup policy');
  return { env, script: chosen.script, args: chosen.args ?? [] };
}

function main() {
  let command;
  try { command = prepare(process.argv[2]); }
  catch { console.error('Staging configuration refused; no secret values shown.'); process.exitCode = 1; return; }
  const child = spawn(process.execPath, [command.script, ...command.args], { env: command.env, stdio: 'inherit', shell: false });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('error', () => { console.error('Staging process could not start.'); process.exitCode = 1; });
  child.on('exit', (code, signal) => { process.exitCode = signal ? 1 : code ?? 1; });
}
if (require.main === module) main();
module.exports = { prepare };
