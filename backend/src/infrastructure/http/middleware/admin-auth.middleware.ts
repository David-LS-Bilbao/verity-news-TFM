import { RequestHandler } from 'express';
import { firebaseAuth } from '../../external/firebase.admin';
import { logger } from '../../logger/logger';
import { inspectAuthority, hasCapability } from '../../../../../tools/admin/permissions.cjs';

/** No profile synchronization or database access is performed during authorization. */
export interface AdministratorIdentityProvider {
  verifyIdToken(token: string, checkRevoked: boolean): Promise<{ uid: string; admin?: unknown }>;
  getUser(uid: string): Promise<{
    uid: string;
    disabled: boolean;
    customClaims?: { [key: string]: unknown };
  }>;
}

const INVALID_IDENTITY_CODES = new Set([
  'auth/argument-error', 'auth/invalid-argument', 'auth/invalid-id-token',
  'auth/id-token-expired', 'auth/id-token-revoked', 'auth/user-disabled',
  'auth/user-not-found', 'auth/tenant-id-mismatch', 'auth/mismatching-tenant-id',
]);

/** Both the signed token and the current Firebase account must retain the admin claim. */
export function createRequireAdministrator(
  identity: AdministratorIdentityProvider = firebaseAuth
): RequestHandler {
  return async (req, res, next): Promise<void> => {
    delete res.locals.adminActor;
    delete res.locals.adminIdentity;
    let actorUid: string | null = null;
    res.on('finish', () => logger.info({
      event: 'admin.authorization', actorUid, operation: req.method,
      resource: typeof req.route?.path === 'string' ? req.route.path : 'administration',
      statusCode: res.statusCode, result: res.statusCode < 400 ? 'allowed' : 'denied',
    }, 'Administrative request completed'));
    res.setHeader('Cache-Control', 'no-store');
    if (process.env.NODE_ENV === 'production' && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      res.status(503).json({ success: false, error: 'Identity service unavailable', code: 'IDENTITY_UNAVAILABLE' });
      return;
    }
    const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
    if (!match) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    try {
      const token = await identity.verifyIdToken(match[1], true);
      actorUid = token.uid;
      const account = await identity.getUser(token.uid);
      if (account.disabled || account.uid !== token.uid) {
        res.status(401).json({ success: false, error: 'Invalid authentication' });
        return;
      }
      // No role cache: removal takes effect on the next protected request,
      // even if the caller still holds an unexpired token with an old claim.
      if (token.admin !== true || account.customClaims?.admin !== true) {
        res.status(403).json({ success: false, error: 'Administrator permission required' });
        return;
      }
      res.locals.adminActor = { uid: token.uid };
      res.locals.adminIdentity = { token, account };
      next();
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code) : '';
      const invalidIdentity = INVALID_IDENTITY_CODES.has(code);
      res.status(invalidIdentity ? 401 : 503).json({
        success: false,
        error: invalidIdentity ? 'Invalid authentication' : 'Identity service unavailable',
        ...(!invalidIdentity ? { code: 'IDENTITY_UNAVAILABLE' } : {}),
      });
    }
  };
}

export const requireAdministrator = createRequireAdministrator();

/** Use after verified administration. Legacy operational gates do not grant role-management authority. */
export function requireAdministrativeCapability(capability: string): RequestHandler {
  return (_req, res, next) => {
    const identity = res.locals.adminIdentity;
    if (!identity || !hasCapability(inspectAuthority(identity.token, identity.account), capability)) {
      res.status(403).json({ success: false, error: { code: 'CAPABILITY_REQUIRED', message: 'La cuenta no autoriza esta operación administrativa.' } });
      return;
    }
    next();
  };
}
