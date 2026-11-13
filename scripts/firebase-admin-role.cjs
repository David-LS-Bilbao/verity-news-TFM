#!/usr/bin/env node
'use strict';
const { createRequire } = require('node:module');
const { resolve } = require('node:path');

function parseArgs(args) {
  const operation = args[0];
  if (!['grant', 'revoke'].includes(operation) || args[1] !== '--uid' ||
      !args[2] || args[2].length > 128 || /\s/.test(args[2]) || args[2].startsWith('--') ||
      args.slice(3).some(arg => arg !== '--apply') || args.length > 4) {
    throw new Error('Uso: node scripts/firebase-admin-role.cjs grant|revoke --uid UID [--apply]');
  }
  return { operation, uid: args[2], apply: args[3] === '--apply' };
}

async function updateAdminRole(auth, operation, uid) {
  const user = await auth.getUser(uid);
  const claims = { ...user.customClaims };
  if (operation === 'grant') {
    if (user.disabled) throw new Error('No se concede administración a una cuenta deshabilitada.');
    claims.admin = true;
  } else {
    delete claims.admin;
  }
  // setCustomUserClaims replaces the entire map: preserve unrelated claims.
  await auth.setCustomUserClaims(uid, claims);
  // Remove the role first. Fresh-role checks deny access even if revocation fails.
  if (operation === 'revoke') await auth.revokeRefreshTokens(uid);
}

async function main(args, env = process.env) {
  const input = parseArgs(args);
  if (!input.apply) {
    console.log(`Simulación: ${input.operation}. Sin conexión a Firebase ni cambios. Añadir --apply solo desde un entorno privilegiado revisado.`);
    return;
  }
  const projectId = env.FIREBASE_PROJECT_ID;
  const clientEmail = env.FIREBASE_CLIENT_EMAIL;
  const privateKey = env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) throw new Error('Falta configuración Firebase explícita en el entorno privilegiado.');
  const fromBackend = createRequire(resolve(__dirname, '../backend/package.json'));
  const { initializeApp, cert, deleteApp } = fromBackend('firebase-admin/app');
  const { getAuth } = fromBackend('firebase-admin/auth');
  const app = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) }, 'verity-role-operator');
  try {
    await updateAdminRole(getAuth(app), input.operation, input.uid);
    console.log(input.operation === 'grant'
      ? 'Rol actualizado. La persona debe renovar su token o iniciar sesión de nuevo.'
      : 'Rol eliminado y sesiones revocadas. Las peticiones nuevas se comprueban contra el rol actual.');
  } finally { await deleteApp(app); }
}
module.exports = { parseArgs, updateAdminRole, main };
if (require.main === module) main(process.argv.slice(2)).catch(() => {
  console.error('Operación no completada. Revisar argumentos, permisos y estado desde el entorno privilegiado; no se muestran credenciales.');
  process.exitCode = 1;
});
