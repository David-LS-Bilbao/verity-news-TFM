// Explicit staging-only authorization validation. The default and check modes never connect.
'use strict';
const path = require('node:path');
const { createRequire } = require('node:module');
const { randomUUID } = require('node:crypto');
const ROOT = path.resolve(__dirname, '../..');
const REQUIRED = Object.freeze(['FIREBASE_VALIDATION_ENVIRONMENT', 'FIREBASE_STAGING_EXPECTED_PROJECT_ID',
 'FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'FIREBASE_STAGING_WEB_API_KEY']);
const PRODUCTION_PROJECT = 'verity-news-4a798';
function missingVariables(env = process.env) {
 return REQUIRED.filter(name => typeof env[name] !== 'string' || !env[name].trim());
}
function plan() {
 return { version: 'verity-firebase-staging/v1', requiredVariables: REQUIRED,
  commands: ['check: missing variable names only; no connection', 'run: explicit staging project only'],
  creates: 'two temporary users without email, prefixed verity-validation-',
  checks: ['anonymous', 'invalid token', 'reader', 'administrator', 'claim grant old/new token',
   'claim removal', 'refresh token revocation', 'disabled user', 'deleted user'],
  limits: ['real middleware factories and both installed Firebase Admin SDKs only',
   'no application bootstrap, database, frontend UI or deployment validation',
   'deletes only users created by this invocation; cleanup failure fails the validation'] };
}
function configuration(env = process.env) {
 if (missingVariables(env).length || env.FIREBASE_VALIDATION_ENVIRONMENT !== 'staging' ||
     env.FIREBASE_AUTH_EMULATOR_HOST || env.FIREBASE_DATABASE_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST ||
     env.FIREBASE_PROJECT_ID !== env.FIREBASE_STAGING_EXPECTED_PROJECT_ID ||
     env.FIREBASE_PROJECT_ID === PRODUCTION_PROJECT ||
     /REPLACE_PRIVATELY|your-staging-service-account|your_private_key_here|placeholder/i.test([env.FIREBASE_CLIENT_EMAIL, env.FIREBASE_PRIVATE_KEY, env.FIREBASE_STAGING_WEB_API_KEY].join('|')) ||
     !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(env.FIREBASE_PROJECT_ID) ||
     !env.FIREBASE_CLIENT_EMAIL.endsWith('@' + env.FIREBASE_PROJECT_ID + '.iam.gserviceaccount.com')) {
  throw Error('Firebase staging validation configuration refused');
 }
 return { projectId: env.FIREBASE_PROJECT_ID, clientEmail: env.FIREBASE_CLIENT_EMAIL,
  privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'), webApiKey: env.FIREBASE_STAGING_WEB_API_KEY };
}
function middlewareStatus(middleware, token) {
 return new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(Error('Middleware validation timed out')), 20000);
  const headers = token === undefined ? {} : { authorization: 'Bearer ' + token };
  let cacheControl;
  const finish = status => { clearTimeout(timeout); resolve({ status, cacheControl }); };
  const request = { headers, method: 'GET', route: { path: '/__firebase_validation' }, get: name => headers[name.toLowerCase()] };
  const response = { locals: {}, on: () => {}, setHeader: (name, value) => { if (name.toLowerCase() === 'cache-control') cacheControl = value; },
   status(code) { this.statusCode = code; return this; }, json() { finish(this.statusCode); return this; } };
  try {
   const execution = middleware(request, response, () => finish(200));
   if (execution && typeof execution.catch === 'function') execution.catch(error => { clearTimeout(timeout); reject(error); });
  } catch (error) { clearTimeout(timeout); reject(error); }
 });
}
async function verifiedSignInToken(auth, uid, body) {
 if (typeof body?.idToken !== 'string' || !body.idToken ||
     (body.localId !== undefined && body.localId !== uid)) {
  throw Object.assign(Error('Firebase staging sign-in response refused'), { code: 'auth/sign-in-response-invalid' });
 }
 const identity = await auth.verifyIdToken(body.idToken, true);
 if (identity.uid !== uid) throw Object.assign(Error('Unexpected Firebase identity'), { code: 'auth/sign-in-response-invalid' });
 return body.idToken;
}
async function realAdapter(config) {
 // Import factories without bootstrapping either application or resolving local credential files.
 process.env.NODE_ENV = 'production'; process.env.LOG_LEVEL = 'silent';
 for (const name of ['VITEST', 'SENTRY_DSN', 'SENTRY_AUTH_TOKEN', 'FIREBASE_SERVICE_ACCOUNT_PATH', 'GOOGLE_APPLICATION_CREDENTIALS']) delete process.env[name];
 const clients = [], applications = [];
 try {
  for (const directory of ['backend', 'media-bias-atlas/backend']) {
   const req = createRequire(path.join(ROOT, directory, 'package.json'));
   const sdk = req('firebase-admin/app'); const authSdk = req('firebase-admin/auth');
   const app = sdk.initializeApp({ projectId: config.projectId, credential: sdk.cert({ projectId: config.projectId,
    clientEmail: config.clientEmail, privateKey: config.privateKey }) }, 'verity-validation-' + randomUUID());
   applications.push({ sdk, app }); clients.push(authSdk.getAuth(app));

  }
  createRequire(path.join(ROOT, 'backend/package.json'))('ts-node').register({
   project: path.join(ROOT, 'backend/tsconfig.json'), transpileOnly: true,
   compilerOptions: { module: 'CommonJS', moduleResolution: 'Node' },
  });
  const verity = require(path.join(ROOT, 'backend/src/infrastructure/http/middleware/admin-auth.middleware.ts')).createRequireAdministrator(clients[0]);
  const mba = require(path.join(ROOT, 'media-bias-atlas/backend/src/infrastructure/http/middleware/require-admin.ts')).createRequireAdmin(() => clients[1]);
  const auth = clients[0];
  return { evidence: 'real_firebase_staging',
   createUser: (uid, marker) => auth.createUser({ uid, displayName: marker }),
   setClaims: (uid, claims) => auth.setCustomUserClaims(uid, claims),
   getUser: uid => auth.getUser(uid),
   updateUser: (uid, properties) => auth.updateUser(uid, properties),
   deleteUser: uid => auth.deleteUser(uid),
   revoke: uid => auth.revokeRefreshTokens(uid),
   verify: token => auth.verifyIdToken(token, true),
   issue: async uid => {
    const customToken = await auth.createCustomToken(uid);
    const endpoint = new URL('https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken');
    endpoint.searchParams.set('key', config.webApiKey);
    const response = await fetch(endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
     headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: customToken, returnSecureToken: true }) });
    if (!response.ok) {
     const payload = await response.json().catch(() => ({}));
     const providerMessage = typeof payload?.error?.message === 'string' ? payload.error.message : '';
     const reasons = Array.isArray(payload?.error?.details) ? payload.error.details.map(item => item?.reason) : [];
     let code = 'auth/sign-in-failed';
     if (reasons.includes('API_KEY_INVALID') || providerMessage.startsWith('API key not valid') || providerMessage === 'INVALID_API_KEY') code = 'auth/invalid-api-key';
     if (reasons.some(reason => ['API_KEY_SERVICE_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','API_KEY_IP_ADDRESS_BLOCKED'].includes(reason))) code = 'auth/api-key-restricted';
     if (['CREDENTIAL_MISMATCH','PROJECT_NUMBER_MISMATCH'].includes(providerMessage)) code = 'auth/project-mismatch';
     if (providerMessage === 'CONFIGURATION_NOT_FOUND') code = 'auth/configuration-not-found';
     if (providerMessage === 'OPERATION_NOT_ALLOWED') code = 'auth/operation-not-allowed';
     if (providerMessage === 'INVALID_CUSTOM_TOKEN') code = 'auth/invalid-custom-token';
     throw Object.assign(Error('Firebase staging sign-in failed'), { code });
    }
    const body = await response.json();
    return verifiedSignInToken(auth, uid, body);
   },
   middlewares: [{ name: 'verity', authorize: token => middlewareStatus(verity, token) },
    { name: 'mba', authorize: token => middlewareStatus(mba, token) }],
   close: async () => { let failed = false; for (const { sdk, app } of applications) try { await sdk.deleteApp(app); } catch { failed = true; }
    if (failed) throw Error('Firebase application cleanup failed'); },
  };
 } catch {
  for (const { sdk, app } of applications) try { await sdk.deleteApp(app); } catch {}
  throw Error('Firebase staging adapter could not initialize');
 }
}
function errorCode(error) {
 const allowed = new Set(['auth/configuration-not-found', 'auth/insufficient-permission', 'auth/invalid-credential',
  'auth/internal-error', 'auth/operation-not-allowed', 'auth/invalid-api-key', 'auth/user-not-found',
  'auth/sign-in-failed', 'auth/api-key-restricted', 'auth/project-mismatch', 'auth/invalid-custom-token', 'auth/sign-in-response-invalid',
  'app/invalid-credential', 'app/network-error', 'app/network-timeout', 'app/invalid-app-options']);
 return allowed.has(error?.code) ? error.code : 'unclassified';
}
async function protocol(adapter, options = {}) {
 const owned = new Set(), attempted = [], cases = [];
 let cleaning = false;
 const active = () => { if (!cleaning && options.signal?.aborted) throw Error('Validation cancelled'); };
 const clock = options.clock || Date.now;
 const sleep = options.sleep || (milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)));
 let stage = 'create-users', failedStage = null, failedErrorCode, cleanupFailed = false;
 const cleanupErrorCodes = new Set();
 const assertOwned = uid => { if (!owned.has(uid) || !uid.startsWith('verity-validation-')) throw Error('Unowned user mutation refused'); };
 const mutate = (name, uid, ...args) => { active(); assertOwned(uid); return adapter[name](uid, ...args); };
 const check = async (name, token, expected) => {
  stage = name; active();
  for (const middleware of adapter.middlewares) {
   const result = await middleware.authorize(token);
   if (result.status !== expected || result.cacheControl !== 'no-store') throw Error('Authorization expectation failed');
   cases.push({ module: middleware.name, case: name, status: result.status });
  }
 };
 try {
  for (let index = 0; index < 2; index++) {
   const uid = 'verity-validation-' + randomUUID();
   active();
   const marker = 'verity-validation:' + randomUUID();
   attempted.push({ uid, marker });
   const account = await adapter.createUser(uid, marker);
   if (account.uid !== uid || account.displayName !== marker) throw Error('Unexpected created identity');
   owned.add(uid);
  }
  const [reader, admin] = attempted.map(item => item.uid);
  stage = 'initial-admin-claim'; await mutate('setClaims', admin, { admin: true });
  stage = 'issue-reader-token'; const readerToken = await adapter.issue(reader);
  stage = 'issue-admin-token'; const adminToken = await adapter.issue(admin);
  stage = 'verify-issued-identities';
  const identities = await Promise.all([adapter.verify(readerToken), adapter.verify(adminToken)]);
  if (identities[0].uid !== reader || identities[1].uid !== admin || identities[1].admin !== true) throw Error('Unexpected issued identities');
  await check('anonymous', undefined, 401);
  await check('invalid-token', 'invalid-not-a-firebase-id-token', 401);
  await check('reader', readerToken, 403);
  await check('administrator', adminToken, 200);
  stage = 'grant-claim'; await mutate('setClaims', reader, { admin: true });
  await check('claim-granted-old-token', readerToken, 403);
  const promotedToken = await adapter.issue(reader);
  await check('claim-granted-new-token', promotedToken, 200);
  stage = 'remove-claim'; await mutate('setClaims', reader, {});
  await check('claim-removed-old-token', promotedToken, 403);
  stage = 'refresh-revocation';
  const identity = identities[1];
  if (!Number.isSafeInteger(identity.auth_time) || identity.auth_time <= 0) throw Error('Missing authentication time');
  const delay = (identity.auth_time + 1) * 1000 - clock() + 50;
  if (delay > 5000) throw Error('Unexpected authentication clock skew');
  if (delay > 0) await sleep(delay);
  await mutate('revoke', admin);
  const revoked = await adapter.getUser(admin);
  if (!(Date.parse(revoked.tokensValidAfterTime) / 1000 > identity.auth_time)) throw Error('Revocation timestamp did not advance');
  await check('refresh-revoked-token', adminToken, 401);
  stage = 'fresh-after-revocation'; const fresh = await adapter.issue(admin);
  const freshIdentity = await adapter.verify(fresh);
  if (freshIdentity.uid !== admin) throw Error('Unexpected fresh identity');
  await check('fresh-after-revocation', fresh, 200);
  stage = 'disable-user'; await mutate('updateUser', admin, { disabled: true });
  await check('disabled-user', fresh, 401);
  stage = 'reenable-user'; await mutate('updateUser', admin, { disabled: false });
  const beforeDelete = await adapter.issue(admin);
  await check('reenabled-user', beforeDelete, 200);
  stage = 'delete-user'; await mutate('deleteUser', admin);
  await check('deleted-user', beforeDelete, 401);
 } catch (error) { failedStage = stage; failedErrorCode = errorCode(error); }
 finally {
  cleaning = true;
  for (const { uid, marker } of attempted.reverse()) {
   try {
    // A failed creation response may hide a committed creation. Prove this invocation's marker before cleanup.
    if (!owned.has(uid)) {
     const account = await adapter.getUser(uid);
     if (account.uid !== uid || account.displayName !== marker) { cleanupFailed = true; continue; }
     owned.add(uid);
    }
    await mutate('deleteUser', uid);
   } catch (error) { if (error?.code !== 'auth/user-not-found') { cleanupFailed = true; cleanupErrorCodes.add(errorCode(error)); } }
  }
  try { await adapter.close(); } catch (error) { cleanupFailed = true; cleanupErrorCodes.add(errorCode(error)); }
 }
 return { version: 'verity-firebase-staging/v1', evidence: adapter.evidence === 'real_firebase_staging' ? 'real_firebase_staging' : 'simulated_protocol_only',
  status: failedStage || cleanupFailed ? 'failed' : 'passed', ...(failedStage ? { failedStage, failedErrorCode } : {}),
  ...(cleanupErrorCodes.size ? { cleanupErrorCodes: [...cleanupErrorCodes] } : {}),
  cases, attemptedTemporaryUsers: attempted.length, cleanup: cleanupFailed ? 'failed' : 'completed',
  limitations: ['middleware factories and SDK only; no browser UI, application bootstrap or database certification'] };
}
async function run(env = process.env, dependencies = {}) {
 const config = configuration(env); // No SDK, network or mutation before this guard succeeds.
 const adapter = await (dependencies.createAdapter || realAdapter)(config);
 return protocol(adapter, dependencies);
}
async function main(argv, dependencies = {}) {
 const write = dependencies.write || console.log, env = dependencies.env || process.env;
 if (!argv.length || (argv.length === 1 && argv[0] === 'plan')) { write(JSON.stringify(plan(), null, 2)); return 0; }
 if (argv.length === 1 && argv[0] === 'check') {
  const missing = missingVariables(env); let configured = false;
  if (!missing.length) try { configuration(env); configured = true; } catch {}
  write(JSON.stringify({ configured, missingVariables: missing, refused: !configured && !missing.length }));
  return configured ? 0 : 1;
 }
 if (argv.length !== 1 || argv[0] !== 'run') throw Error('Use plan, check or run');
 const result = await run(env, dependencies); write(JSON.stringify(result)); return result.status === 'passed' ? 0 : 1;
}
if (require.main === module) {
 const controller = new AbortController();
 for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => controller.abort());
 main(process.argv.slice(2), { signal: controller.signal }).then(code => { process.exitCode = code; })
  .catch(() => { console.error('Firebase staging validation refused or could not initialize. No credential values are shown.'); process.exitCode = 1; });
}
module.exports = { REQUIRED, PRODUCTION_PROJECT, missingVariables, plan, configuration, middlewareStatus, verifiedSignInToken, realAdapter, protocol, run, main };
