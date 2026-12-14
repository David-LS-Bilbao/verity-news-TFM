/**
 * Entitlements Controller
 * Handles feature access flags (e.g., deep analysis) independent from billing.
 */

import { Request, Response } from 'express';
import { getPrismaClient } from '../../persistence/prisma.client';
import { redeemEntitlementCodeSchema } from '../schemas/entitlements.schema';
import type { Prisma } from '@prisma/client';
import { DomainError } from '../../../domain/errors/domain.error';
import { safeParseUserEntitlements, UserPreferencesSchema } from '../schemas/user-profile.schema';
import { withOwnProfileLock } from '../../admin/own-profile-write';
import { effectiveProfileAccess } from '../../admin/effective-profile';

function getValidPromoCodes(): Set<string> {
  return new Set(
    (process.env.PROMO_CODES || '')
      .split(',')
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean)
  );
}

export class EntitlementsController {
  /**
   * GET /api/entitlements
   * Returns current entitlements for authenticated user.
   */
  async getEntitlements(req: Request, res: Response): Promise<void> {
    const userId = req.user?.uid;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Usuario no autenticado',
      });
      return;
    }

    const entitlements = safeParseUserEntitlements(req.user?.entitlements);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({
      success: true,
      data: {
        entitlements,
      },
    });
  }

  /**
   * POST /api/entitlements/redeem
   * Redeem promo code and unlock deep analysis entitlement.
   */
  async redeemCode(req: Request, res: Response): Promise<void> {
    const userId = req.user?.uid;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Usuario no autenticado',
      });
      return;
    }

    const { code } = redeemEntitlementCodeSchema.parse(req.body);
    const normalizedCode = code.trim().toUpperCase();
    const validCodes = getValidPromoCodes();

    if (!validCodes.has(normalizedCode)) {
      res.status(400).json({
        success: false,
        error: 'Invalid code',
      });
      return;
    }

    const prisma = getPrismaClient();
    const effective = await withOwnProfileLock(prisma, userId, async (tx, current) => {
      const parsed = UserPreferencesSchema.safeParse(current.preferences ?? {});
      if (!parsed.success) throw new DomainError('Profile preferences unavailable', 503, 'PROFILE_DATA_UNAVAILABLE');
      const safePreferences = parsed.data;
      const currentPreferences = (current.preferences ?? {}) as Record<string, Prisma.InputJsonValue>;
      const updatedEntitlements = safeParseUserEntitlements({ ...safePreferences.entitlements, deepAnalysis: true });
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: { preferences: { ...currentPreferences, entitlements: updatedEntitlements } },
      });
      return effectiveProfileAccess(tx, updatedUser);
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({
      success: true,
      data: {
        entitlements: { deepAnalysis: effective.deepAnalysis },
      },
      message: 'Entitlements updated',
    });
  }
}
