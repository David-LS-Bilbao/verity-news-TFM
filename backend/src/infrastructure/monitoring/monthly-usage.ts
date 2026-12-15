import { createHash } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { QuotaService } from '../../domain/services/quota.service';
import { DomainError, UnauthorizedError, ValidationError } from '../../domain/errors/domain.error';
import { operationalPlans } from '../admin/operational-plans';
import { getPrismaClient } from '../persistence/prisma.client';
import { effectiveProfileAccess } from '../admin/effective-profile';

export type UsageResource = 'analysis' | 'chat';
type Stats = Record<string, unknown>;
type Entry = { resource: UsageResource; fingerprint: string; state: 'reserved' | 'committed' };
type State = { period: string; reservations: Record<string, Entry> };
type LockedUser = { id: string; subscriptionPlan: 'FREE' | 'PREMIUM'; preferences: unknown; usageStats: unknown };
export interface UsageReservation { userId: string; key: string; fingerprint: string; period: string; resource: UsageResource; usageBefore: { articlesAnalyzed: number; chatMessages: number; searchesPerformed: number }; subscriptionPlan: 'FREE' | 'PREMIUM' }
const COUNTERS = ['articlesAnalyzed', 'chatMessages', 'searchesPerformed', 'groundingSearches'] as const;
const MAX_RESERVATIONS = 5200;
const unavailable = () => new DomainError('Usage accounting unavailable', 503, 'USAGE_ACCOUNTING_UNAVAILABLE');
const object = (value: unknown): value is Stats => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export function monthlyPeriod(now: Date): string {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw unavailable();
  return now.toISOString().slice(0, 7);
}
function count(stats: Stats, key: string): number {
  const value = stats[key] ?? 0;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw unavailable();
  return value;
}
function normalize(raw: unknown, now: Date): { stats: Stats; state: State; rolled: boolean } {
  if (raw !== null && raw !== undefined && !object(raw)) throw unavailable();
  const stats: Stats = { ...(raw ?? {}) as Stats };
  const period = monthlyPeriod(now);
  const metadata = stats._quota;
  let state: State = { period, reservations: {} }, rolled = false;
  if (metadata !== undefined) {
    if (!object(metadata) || typeof metadata.period !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(metadata.period) ||
        metadata.period > period || !object(metadata.reservations)) throw unavailable();
    if (metadata.period === period) {
      const entries: Record<string, Entry> = {};
      for (const [key, value] of Object.entries(metadata.reservations)) {
        if (!/^[a-f0-9]{64}$/.test(key) || !object(value) || !['analysis', 'chat'].includes(String(value.resource)) ||
            typeof value.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.fingerprint) ||
            !['reserved', 'committed'].includes(String(value.state))) throw unavailable();
        entries[key] = value as Entry;
      }
      if (Object.keys(entries).length > MAX_RESERVATIONS) throw unavailable();
      state = { period, reservations: entries };
    } else {
      // A rollover resets quota counters only. Preserve other metadata, including lifetime statistics.
      for (const key of COUNTERS) stats[key] = 0;
      rolled = true;
    }
  }
  // Legacy records adopt the current UTC period without erasing their existing counters.
  for (const key of COUNTERS) stats[key] = count(stats, key);
  for (const resource of ['analysis', 'chat'] as const) {
    const recorded = Object.values(state.reservations).filter(entry => entry.resource === resource).length;
    if (recorded > count(stats, resource === 'analysis' ? 'articlesAnalyzed' : 'chatMessages')) throw unavailable();
  }
  stats.currentMonthUsage = stats.articlesAnalyzed;
  stats._quota = state;
  return { stats, state, rolled };
}
async function locked<T>(userId: string, now: Date, operation: (user: LockedUser, stats: Stats, state: State, rolled: boolean) => T, client: PrismaClient = getPrismaClient()): Promise<T> {
  if (typeof userId !== 'string' || !userId || userId.length > 128) throw new ValidationError('Invalid user identity');
  try {
    return await client.$transaction(async tx => {
      const rows = await tx.$queryRaw<LockedUser[]>(Prisma.sql`SELECT "id", "subscription_plan" AS "subscriptionPlan", "preferences", "usageStats" FROM "users" WHERE "id" = ${userId} FOR UPDATE`);
      const user = rows[0];
      if (!user) throw new UnauthorizedError('User account no longer exists');
      if (!['FREE', 'PREMIUM'].includes(user.subscriptionPlan)) throw unavailable();
      const effective = await effectiveProfileAccess(tx, user, now);
      user.subscriptionPlan = effective.plan;
      user.preferences = { ...(object(user.preferences) ? user.preferences : {}), entitlements: { deepAnalysis: effective.deepAnalysis } };
      const { stats, state, rolled } = normalize(user.usageStats, now);
      const result = operation(user, stats, state, rolled);
      stats.currentMonthUsage = stats.articlesAnalyzed;
      await tx.user.update({ where: { id: userId }, data: { usageStats: stats as Prisma.InputJsonObject } });
      return result;
    }, { isolationLevel: 'ReadCommitted', maxWait: 5000, timeout: 15000 });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw unavailable();
  }
}
export async function reserveMonthlyUsage(userId: string, resource: UsageResource, requestId: string, payload: string, now = new Date(), client?: PrismaClient): Promise<UsageReservation> {
  if (!['analysis', 'chat'].includes(resource) || !/^[A-Za-z0-9._:-]{1,128}$/.test(requestId) || typeof payload !== 'string' || payload.length > 200000) throw new ValidationError('Invalid quota reservation');
  const key = hash(userId + '/' + resource + '/' + requestId), fingerprint = hash(resource + '/' + payload);
  return locked(userId, now, (user, stats, state) => {
    const previous = state.reservations[key];
    if (previous) throw new DomainError(previous.fingerprint === fingerprint ? 'Request already reserved; do not repeat provider work' : 'Idempotency key conflicts with another request', 409, 'REQUEST_ALREADY_RESERVED');
    const usageBefore = { articlesAnalyzed: count(stats, 'articlesAnalyzed'), chatMessages: count(stats, 'chatMessages'), searchesPerformed: count(stats, 'searchesPerformed') };
    const preferences = object(user.preferences) ? user.preferences : {};
    const entitlements = object(preferences.entitlements) ? preferences.entitlements : {};
    const quota = new QuotaService(operationalPlans);
    const actor = { id: user.id, subscriptionPlan: user.subscriptionPlan, usageStats: usageBefore, entitlements: { deepAnalysis: entitlements.deepAnalysis === true } };
    if (resource === 'chat') quota.canAccessChat(actor);
    quota.verifyQuota(actor, resource);
    // Valid ledgers cannot exceed the combined plan limits; verifyQuota rejects a full ledger.
    // normalize independently rejects malformed ledgers larger than MAX_RESERVATIONS.
    const counter = resource === 'analysis' ? 'articlesAnalyzed' : 'chatMessages';
    stats[counter] = count(stats, counter) + 1;
    state.reservations[key] = { resource, fingerprint, state: 'reserved' };
    return { userId, resource, key, fingerprint, period: state.period, usageBefore, subscriptionPlan: user.subscriptionPlan };
  }, client);
}
export async function settleMonthlyUsage(reservation: UsageReservation, outcome: 'consumed' | 'not-started', now = new Date(), client?: PrismaClient): Promise<void> {
  if (!['consumed', 'not-started'].includes(outcome)) throw new ValidationError('Invalid quota settlement');
  await locked(reservation.userId, now, (_user, stats, state) => {
    if (state.period !== reservation.period) return; // Never debit/refund a different period.
    const entry = state.reservations[reservation.key];
    if (!entry) return; // A prior known-safe release is idempotent.
    if (entry.fingerprint !== reservation.fingerprint || entry.resource !== reservation.resource) throw unavailable();
    if (entry.state === 'committed') return;
    if (outcome === 'consumed') entry.state = 'committed';
    else {
      const counter = entry.resource === 'analysis' ? 'articlesAnalyzed' : 'chatMessages';
      stats[counter] = Math.max(0, count(stats, counter) - 1);
      delete state.reservations[reservation.key]; // Only no-provider attempts may be retried/released.
    }
  }, client);
}
export async function incrementMonthlyUsage(userId: string, counter: 'articlesAnalyzed' | 'chatMessages' | 'searchesPerformed', amount = 1, now = new Date(), client?: PrismaClient): Promise<void> {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new ValidationError('Invalid usage increment');
  await locked(userId, now, (_user, stats) => {
    const next = count(stats, counter) + amount;
    if (!Number.isSafeInteger(next)) throw unavailable();
    stats[counter] = next;
  }, client);
}
export async function rolloverMonthlyUsage(userId: string, now = new Date(), client?: PrismaClient): Promise<boolean> {
  return locked(userId, now, (_user, _stats, _state, rolled) => rolled, client);
}
export async function personalMonthlyUsage(userId: string, now = new Date(), client?: PrismaClient) {
  return locked(userId, now, (user, stats, state) => {
    const plan = operationalPlans()[user.subscriptionPlan === 'PREMIUM' ? 'PRO' : 'FREE'];
    const quota = (resource: UsageResource, limit: number) => {
      const used = count(stats, resource === 'analysis' ? 'articlesAnalyzed' : 'chatMessages');
      const pending = Object.values(state.reservations).filter(entry => entry.resource === resource && entry.state === 'reserved').length;
      return { limit, used, pending, remaining: Math.max(0, limit - used) };
    };
    return { scope: 'user' as const, period: state.period,
      usageStats: { articlesAnalyzed: count(stats, 'articlesAnalyzed'), chatMessages: count(stats, 'chatMessages'), searchesPerformed: count(stats, 'searchesPerformed') },
      quota: { analysis: quota('analysis', plan.monthlyAnalysisLimit), chat: quota('chat', plan.monthlyChatLimit) },
      session: null, tokens: null, cost: null,
      note: 'Consumo mensual propio. Las reservas pendientes o de resultado incierto permanecen incluidas. Tokens y coste no atribuidos por usuario.' };
  }, client);
}
