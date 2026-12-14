// Shared authority policy only. Callers must verify the Firebase token and current account first.
'use strict';
const ALL_CAPABILITIES = Object.freeze([
 'users.plan.write', 'users.status.write', 'users.sessions.revoke',
 'sources.write', 'sources.sync', 'mba.write', 'mba.ai.request', 'operations.backup.request',
]);
const known = new Set(ALL_CAPABILITIES);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
function delegated(value) {
 if (!Array.isArray(value) || value.length > ALL_CAPABILITIES.length || new Set(value).size !== value.length || value.some(capability => typeof capability !== 'string' || !known.has(capability))) return [];
 return value;
}
function inspectAuthority(tokenValue, accountValue, nowMs = Date.now()) {
 const token = record(tokenValue), account = record(accountValue), claims = record(account?.customClaims);
 const uid = typeof token?.uid === 'string' ? token.uid : '';
 const administrator = Boolean(uid && account?.uid === uid && account.disabled === false && token.admin === true && claims?.admin === true);
 const owner = administrator && token.owner === true && claims.owner === true;
 const signed = delegated(token?.adminCapabilities), current = new Set(delegated(claims?.adminCapabilities));
 const capabilities = owner ? [...ALL_CAPABILITIES] : administrator ? signed.filter(capability => current.has(capability)) : [];
 const authTime = token?.auth_time, nowSeconds = nowMs / 1000;
 const recent = Number.isFinite(nowMs) && nowMs >= 0 && Number.isSafeInteger(authTime) && authTime > 0 && authTime >= nowSeconds - 300 && authTime <= nowSeconds + 30;
 return { uid, owner, capabilities, reauthenticationRequired: !administrator || !recent,
  mfaRequired: !administrator || record(token?.firebase)?.sign_in_second_factor !== 'totp' };
}
function hasCapability(authority, capability) {
 return typeof capability === 'string' && known.has(capability) && Array.isArray(authority?.capabilities) && authority.capabilities.includes(capability);
}
module.exports = { ALL_CAPABILITIES, inspectAuthority, hasCapability };
