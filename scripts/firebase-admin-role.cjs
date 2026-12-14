#!/usr/bin/env node
'use strict';

function parseArgs(args) {
  const operation = args[0];
  if (!['grant', 'revoke'].includes(operation) || args[1] !== '--uid' ||
      !args[2] || args[2].length > 128 || /\s/.test(args[2]) || args[2].startsWith('--') ||
      args.slice(3).some(arg => arg !== '--apply') || args.length > 4) {
    throw new Error('Uso: node scripts/firebase-admin-role.cjs grant|revoke --uid UID [--apply]');
  }
  return { operation, uid: args[2], apply: args[3] === '--apply' };
}

/** Test-fixture helper only. Live authority changes must use the coordinated audited service. */
async function updateAdminRole(auth, operation, uid, ownership) {
  const expected = ownership?.expected;
  if (!['grant', 'revoke'].includes(operation) || !(ownership?.created instanceof Set) || !ownership.created.has(uid) ||
      typeof uid !== 'string' || !uid.startsWith('verity-validation-') || uid.length > 128 ||
      expected?.uid !== uid || typeof expected.email !== 'string' || !expected.email.startsWith('verity-validation-') || !expected.email.endsWith('@example.invalid') ||
      typeof expected.displayName !== 'string' || !expected.displayName.startsWith('verity-validation:')) throw new Error('Owned temporary fixture context required; live role helper is retired.');
  const user = await auth.getUser(uid);
  if (user.uid !== uid || user.email !== expected.email || user.displayName !== expected.displayName || user.customClaims?.owner !== undefined) throw new Error('Temporary identity ownership mismatch or protected authority.');
  const claims = { ...user.customClaims };
  if (operation === 'grant') {
    if (user.disabled) throw new Error('Disabled fixture cannot receive administration.');
    claims.admin = true;
  } else delete claims.admin;
  if (Buffer.byteLength(JSON.stringify(claims), 'utf8') > 1000) throw new Error('Claims exceed Firebase limit.');
  await auth.setCustomUserClaims(uid, claims);
  if (operation === 'revoke') await auth.revokeRefreshTokens(uid);
}

async function main(args, _env = process.env) {
  const input = parseArgs(args);
  if (!input.apply) {
    console.log(`Simulación: ${input.operation}. Sin conexión a Firebase ni cambios. La aplicación heredada está retirada; usa el servicio coordinado.`);
    return;
  }
  // Deliberately refuse before credentials, SDK creation or any external call.
  throw new Error('Legacy --apply is retired. Use the coordinated administrative service after owner initialization.');
}
module.exports = { parseArgs, updateAdminRole, main };
if (require.main === module) main(process.argv.slice(2)).catch(() => {
  console.error('Operación no completada. Revisar argumentos, permisos y estado desde el entorno privilegiado; no se muestran credenciales.');
  process.exitCode = 1;
});
