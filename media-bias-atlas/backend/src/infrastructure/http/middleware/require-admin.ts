import { RequestHandler } from 'express';
import { getAdminAuth } from '../../auth/firebase-admin';
import { inspectAuthority, hasCapability } from '../../../../../../tools/admin/permissions.cjs';

export interface AdminIdentityVerifier {
  verifyIdToken(token: string, checkRevoked: boolean): Promise<{ uid: string; admin?: unknown }>;
  getUser(uid: string): Promise<{ uid: string; disabled: boolean; customClaims?: Record<string, unknown> }>;
}

const INVALID_IDENTITY_CODES = new Set([
  'auth/argument-error', 'auth/invalid-argument', 'auth/invalid-id-token',
  'auth/id-token-expired', 'auth/id-token-revoked', 'auth/user-disabled',
  'auth/user-not-found', 'auth/tenant-id-mismatch',
]);

/** Never authorizes from session presence, subscription, or an internal secret. */
export function createRequireAdmin(
  getVerifier: () => AdminIdentityVerifier = getAdminAuth,
): RequestHandler {
  return (req, res, next) => {
    delete res.locals.adminActor;
    delete res.locals.adminIdentity;
    res.setHeader('Cache-Control', 'no-store');
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '');
    if (!match) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }
    void (async () => {
      const verifier = getVerifier();
      const token = await verifier.verifyIdToken(match[1], true);
      if (!token.uid) {
        res.status(401).json({ success: false, error: 'Invalid authentication' });
        return;
      }
      const currentUser = await verifier.getUser(token.uid);
      if (currentUser.disabled || currentUser.uid !== token.uid) {
        res.status(401).json({ success: false, error: 'Invalid authentication' });
        return;
      }
      if (token.admin !== true || currentUser.customClaims?.admin !== true) {
        res.status(403).json({ success: false, error: 'Administrator permission required' });
        return;
      }
      // Trusted actor for downstream audit; no email or raw token in logs/responses.
      res.locals.adminActor = { uid: token.uid };
      res.locals.adminIdentity = { token, account: currentUser };
      next();
    })().catch((error: unknown) => {
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code) : '';
      const status = INVALID_IDENTITY_CODES.has(code) ? 401 : 503;
      res.status(status).json({
        success: false,
        ...(status === 503 ? { code: 'IDENTITY_UNAVAILABLE' } : {}),
        error: status === 401 ? 'Invalid authentication' : 'Identity verification unavailable',
      });
    });
  };
}

export const requireAdmin = createRequireAdmin();

/** Requires the identity established by requireAdmin; reads never use this mutation gate. */
export function requireAdministrativeCapability(capability: string): RequestHandler {
  return (_req, res, next) => {
    const identity = res.locals.adminIdentity;
    if (!identity || !hasCapability(inspectAuthority(identity.token, identity.account), capability)) {
      res.status(403).json({ success: false, error: { code: 'CAPABILITY_REQUIRED', message: 'Administrative capability required.' } });
      return;
    }
    next();
  };
}
