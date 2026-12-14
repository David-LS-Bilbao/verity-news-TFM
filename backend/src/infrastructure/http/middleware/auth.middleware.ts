/**
 * Authentication Middleware - Firebase JWT Verification
 * 
 * Verifica tokens JWT de Firebase y sincroniza usuarios en PostgreSQL.
 * 
 * Flujo:
 * 1. Extrae token del header Authorization: Bearer <token>
 * 2. Verifica token con Firebase Admin SDK
 * 3. Sincroniza usuario en base de datos (upsert)
 * 4. Inyecta datos del usuario en req.user
 * 
 * @module infrastructure/http/middleware/auth.middleware
 */

import { Request, Response, NextFunction } from 'express';
import { firebaseAuth } from '../../external/firebase.admin';
import { getPrismaClient } from '../../persistence/prisma.client';
import { effectiveProfileAccess } from '../../admin/effective-profile';
import {
  safeParseUserEntitlements,
  safeParseUserPreferences,
  safeParseUserUsageStats,
  UserEntitlements,
  UserPreferences,
  UserUsageStats,
} from '../schemas/user-profile.schema';

// Función helper para obtener Prisma (lazy loading)
const getPrisma = () => getPrismaClient();

/**
 * Extiende la interfaz Request de Express para incluir datos del usuario autenticado
 *
 * BLOQUEANTE #3: Eliminados tipos `any` - ahora usa Zod schemas validados
 * Sprint 30: Agregado createdAt para cálculo de periodo de prueba
 */
declare global {
  namespace Express {
    interface Request {
      user?: {
        uid: string;
        email: string;
        name: string | null;
        picture: string | null;
        subscriptionPlan: 'FREE' | 'PREMIUM';
        createdAt: Date; // Sprint 30: Para cálculo de trial period
        entitlements?: UserEntitlements; // Feature entitlements (deepAnalysis, etc.)
        preferences: UserPreferences; // ✅ Tipo seguro con Zod
        usageStats: UserUsageStats;   // ✅ Tipo seguro con Zod
      };
    }
  }
}

/**
 * Middleware de autenticación con Firebase JWT
 * 
 * Verifica el token JWT del header Authorization y sincroniza el usuario en PostgreSQL.
 * 
 * @example
 * ```typescript
 * // Proteger una ruta
 * router.get('/api/favorites', authenticate, getFavorites);
 * 
 * // Acceder a datos del usuario
 * app.get('/api/profile', authenticate, (req, res) => {
 *   res.json({ user: req.user });
 * });
 * ```
 * 
 * @param req - Request de Express
 * @param res - Response de Express
 * @param next - Función next de Express
 */
const INVALID_IDENTITY_CODES = new Set([
  'auth/argument-error', 'auth/invalid-argument', 'auth/invalid-id-token',
  'auth/id-token-expired', 'auth/id-token-revoked', 'auth/user-disabled',
  'auth/user-not-found', 'auth/tenant-id-mismatch', 'auth/mismatching-tenant-id',
]);

function denyIdentity(res: Response, status: 401 | 503): void {
  res.status(status).json({
    success: false,
    error: status === 401 ? 'Invalid authentication' : 'Identity service unavailable',
    ...(status === 503 ? { code: 'IDENTITY_UNAVAILABLE' } : {}),
  });
}

/** Optional means credentials may be absent, never that supplied credentials may bypass verification. */
async function authenticateIdentity(
  req: Request, res: Response, next: NextFunction, optional: boolean,
): Promise<void> {
  delete req.user;
  const header = req.headers.authorization;
  if (optional && header === undefined) { next(); return; }
  if (typeof res.setHeader === 'function') res.setHeader('Cache-Control', 'no-store');
  const match = typeof header === 'string' ? /^Bearer ([^\s]+)$/i.exec(header) : null;
  if (!match) { denyIdentity(res, 401); return; }
  if (process.env.NODE_ENV === 'production' && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    denyIdentity(res, 503); return;
  }

  let identity;
  let account;
  try {
    identity = await firebaseAuth.verifyIdToken(match[1], true);
    if (!identity.uid) { denyIdentity(res, 401); return; }
    account = await firebaseAuth.getUser(identity.uid);
    if (account.disabled || account.uid !== identity.uid) { denyIdentity(res, 401); return; }
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
    denyIdentity(res, INVALID_IDENTITY_CODES.has(code) ? 401 : 503);
    return;
  }

  const email = account.email ?? identity.email;
  if (!email) { denyIdentity(res, 401); return; }
  const name = account.displayName ?? identity.name ?? null;
  const picture = account.photoURL ?? identity.picture ?? null;
  try {
    // No database synchronization until both revocation and the current account have passed.
    const user = await getPrisma().user.upsert({
      where: { id: identity.uid },
      update: { email, name, picture, updatedAt: new Date() },
      create: {
        id: identity.uid, email, name, picture, subscriptionPlan: 'FREE',
        preferences: { entitlements: { deepAnalysis: false } }, usageStats: {},
      },
    });
    const preferences = safeParseUserPreferences(user.preferences);
    const effective = await effectiveProfileAccess(getPrisma(), user);
    req.user = {
      uid: user.id, email: user.email, name: user.name, picture: user.picture,
      subscriptionPlan: effective.plan, createdAt: user.createdAt,
      entitlements: safeParseUserEntitlements({ deepAnalysis: effective.deepAnalysis }), preferences,
      usageStats: safeParseUserUsageStats(user.usageStats),
    };
    next();
  } catch {
    res.status(500).json({ success: false, error: 'Authentication persistence unavailable' });
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  return authenticateIdentity(req, res, next, false);
}

export async function optionalAuthenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  return authenticateIdentity(req, res, next, true);
}

/**
 * Middleware: verificar plan de suscripción
 * 
 * Debe usarse después de `authenticate`. Valida que el usuario tenga uno de los planes permitidos.
 * 
 * @param allowedPlans - Array de planes permitidos
 * @returns Middleware de Express
 * 
 * @example
 * ```typescript
 * // Solo usuarios con plan PREMIUM
 * router.post('/api/analyze/batch', authenticate, requirePlan(['PREMIUM']), batchAnalyze);
 * ```
 */
export function requirePlan(allowedPlans: Array<'FREE' | 'PREMIUM'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Usuario no autenticado',
        message: 'Debes iniciar sesión para acceder a este recurso',
      });
      return;
    }

    if (!allowedPlans.includes(req.user.subscriptionPlan)) {
      res.status(403).json({
        success: false,
        error: 'Plan insuficiente',
        message: `Esta funcionalidad requiere uno de los siguientes planes: ${allowedPlans.join(', ')}`,
        currentPlan: req.user.subscriptionPlan,
        requiredPlans: allowedPlans,
      });
      return;
    }

    next();
  };
}
