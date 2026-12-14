/**
 * User Controller
 * Handles user profile management endpoints
 */

import { Request, Response } from 'express';
import { getPrismaClient } from '../../persistence/prisma.client';
import { effectiveProfileAccess } from '../../admin/effective-profile';
import { withOwnProfileLock } from '../../admin/own-profile-write';
import type { IGeminiClient } from '../../../domain/services/gemini-client.interface';
import type { Prisma } from '@prisma/client';
import { UserStatsTracker } from '../../monitoring/user-stats-tracker';
import {
  safeParseUserEntitlements,
  safeParseUserPreferences,
  UserPreferencesSchema,
  safeParseUserUsageStats,
} from '../schemas/user-profile.schema';

type UserWithCounts = Prisma.UserGetPayload<{
  include: {
    _count: {
      select: {
        favorites: true;
        searchHistory: true;
        chats: true;
      };
    };
  };
}>;

export class UserController {
  constructor(_geminiClient: IGeminiClient) {}

  private async formatUserProfile(user: UserWithCounts) {
    const preferences = safeParseUserPreferences(user.preferences);
    const usageStats = safeParseUserUsageStats(user.usageStats);
    const effective = await effectiveProfileAccess(getPrismaClient(), user);
    const entitlements = safeParseUserEntitlements({ deepAnalysis: effective.deepAnalysis });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      picture: user.picture,
      plan: effective.plan,
      location: user.location || null, // Sprint 20: Geolocalización
      preferences,
      entitlements,
      usageStats,
      counts: {
        favorites: user._count.favorites,
        searchHistory: user._count.searchHistory,
        chats: user._count.chats,
      },
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
  /**
   * GET /api/user/me
   * Get complete user profile including usage stats and favorites count
   */
  async getProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.uid;

      if (!userId) {
        res.status(401).json({ 
          success: false, 
          error: 'Usuario no autenticado' 
        });
        return;
      }

      const prisma = getPrismaClient();

      // Obtener usuario con conteo de favoritos
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          _count: {
            select: { 
              favorites: true,
              searchHistory: true,
              chats: true
            }
          }
        }
      });

      if (!user) {
        res.status(404).json({ 
          success: false, 
          error: 'Usuario no encontrado' 
        });
        return;
      }

      // Formatear respuesta
      res.json({
        success: true,
        data: await this.formatUserProfile(user),
      });
    } catch (error) {
      console.error('Error fetching user profile:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Error al obtener el perfil del usuario' 
      });
    }
  }

  /**
   * PATCH /api/user/me
   * Update user profile (name, location, and preferences)
   * Sprint 20: Added location support for geolocation features
   */
  async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.uid;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Usuario no autenticado'
        });
        return;
      }

      const { name, location, preferences } = req.body;

      // Validar que al menos uno de los campos esté presente
      if (name === undefined && location === undefined && preferences === undefined) {
        res.status(400).json({
          success: false,
          error: 'Debes proporcionar al menos un campo para actualizar (name, location o preferences)'
        });
        return;
      }

      const prisma = getPrismaClient();

      const updatedUser = await withOwnProfileLock(prisma, userId, async (tx, current) => {
        const updateData: Prisma.UserUpdateInput = {};
        if (name !== undefined) updateData.name = name;
        if (location !== undefined) updateData.location = location;
        if (preferences !== undefined) {
          const parsed = UserPreferencesSchema.safeParse(current.preferences ?? {});
          if (!parsed.success) throw new Error('Stored preferences unavailable');
          const currentPreferences = parsed.data;
          const incoming = preferences && typeof preferences === 'object' && !Array.isArray(preferences) ? preferences as Record<string, unknown> : {};
          updateData.preferences = safeParseUserPreferences({ ...currentPreferences, ...incoming, entitlements: currentPreferences.entitlements });
        }
        return tx.user.update({ where: { id: userId }, data: updateData, include: {
          _count: { select: { favorites: true, searchHistory: true, chats: true } },
        } });
      });

      // Formatear respuesta
      res.json({
        success: true,
        data: await this.formatUserProfile(updatedUser),
      });
    } catch (error) {
      console.error('Error updating user profile:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Error al actualizar el perfil del usuario' 
      });
    }
  }

  /**
   * GET /api/user/token-usage
   * Get Gemini API token usage statistics for the current session
   */
  async getTokenUsage(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.uid;

      if (!userId) {
        res.status(401).json({ 
          success: false, 
          error: 'Usuario no autenticado' 
        });
        return;
      }

      const report = await UserStatsTracker.getPersonalUsage(userId);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ success: true, data: report });
    } catch (error) {
      console.error('Error fetching token usage:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Error al obtener estadísticas de tokens' 
      });
    }
  }
}
