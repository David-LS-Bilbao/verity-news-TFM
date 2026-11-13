'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, updateAdminRole, main } = require('../../scripts/firebase-admin-role.cjs');
test('role operator is dry-run by default, even without credentials', async () => {
  assert.deepEqual(parseArgs(['grant', '--uid', 'fixture-user']), { operation: 'grant', uid: 'fixture-user', apply: false });
  await main(['grant', '--uid', 'fixture-user'], {});
});
test('rejects ambiguous targets and unexpected switches', () => {
  for (const args of [[], ['grant','--uid',''],['grant','--uid','a','--unknown'],['grant','--uid','a','--apply','--apply'],['delete','--uid','a']]) {
    assert.throws(() => parseArgs(args));
  }
});
test('grant preserves other claims and does not grant a subscription', async () => {
  let saved;
  await updateAdminRole({ getUser: async () => ({customClaims: { feature: 'a' }}),
    setCustomUserClaims: async (uid, claims) => { saved = { uid, claims }; } }, 'grant', 'fixture-user');
  assert.deepEqual(saved, { uid: 'fixture-user', claims: { feature: 'a', admin: true } });
});
test('disabled account cannot be promoted', async () => {
  let writes = 0;
  await assert.rejects(() => updateAdminRole({getUser: async () => ({disabled:true}),
    setCustomUserClaims: async () => { writes++; }}, 'grant', 'fixture-user'));
  assert.equal(writes, 0);
});
test('revoke removes only admin before revoking tokens', async () => {
  const calls = [];
  await updateAdminRole({ getUser: async () => ({customClaims: {admin:true, feature:'a'}}),
    setCustomUserClaims: async (uid, claims) => calls.push(['claims',uid,claims]),
    revokeRefreshTokens: async uid => calls.push(['revoke',uid]) }, 'revoke', 'fixture-user');
  assert.deepEqual(calls, [['claims','fixture-user',{feature:'a'}],['revoke','fixture-user']]);
});
test('partial revocation failure is reported after role removal, without restoring role', async () => {
  let roleRemoved = false;
  await assert.rejects(() => updateAdminRole({getUser:async () => ({customClaims:{admin:true}}),
    setCustomUserClaims:async (_, claims) => { roleRemoved = !('admin' in claims); },
    revokeRefreshTokens:async () => { throw Error('provider failure'); }},'revoke','fixture-user'));
  assert.equal(roleRemoved,true);
});
