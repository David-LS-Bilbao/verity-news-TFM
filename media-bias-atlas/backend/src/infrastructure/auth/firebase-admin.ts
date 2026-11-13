import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

/** Lazy and explicit: public reads do not need Firebase credentials. */
export function getAdminAuth() {
  if (process.env.NODE_ENV === 'production' && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Firebase emulator cannot authorize production administration');
  }
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Firebase administrator verification is not configured');
  }
  const name = 'mba-administration';
  const app = getApps().find((candidate) => candidate.name === name) ?? initializeApp({
    projectId,
    credential: cert({ projectId, clientEmail, privateKey }),
  }, name);
  return getAuth(app);
}
