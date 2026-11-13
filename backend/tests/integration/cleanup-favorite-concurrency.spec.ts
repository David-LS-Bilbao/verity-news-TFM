import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import guard from '../../../tests/harness/database-guard.cjs';
import { CleanupNewsJob } from '../../src/infrastructure/jobs/cleanup-news.job';

const url = guard.requireIntegrationDatabase({ module: 'verity', env: process.env });
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, application_name: 'verity-cleanup-race' }) });
afterAll(async () => { await prisma.$disconnect(); });

describe('cleanup and a concurrent committed favorite on disposable PostgreSQL', () => {
  it('preserves the favorite committed while cleanup waits for its parent row lock', async () => {
    const id = randomUUID(), userId = 'cleanup-race-' + randomUUID();
    const writer = new Client({ connectionString: url });
    const observer = new Client({ connectionString: url });
    let running: Promise<unknown> | undefined;
    await writer.connect(); await observer.connect();
    try {
      await prisma.user.create({ data: { id: userId, email: userId + '@example.invalid' } });
      await prisma.article.create({ data: { id, title: 'Concurrent favorite fixture', url: 'https://example.invalid/' + id,
        source: 'fixture', publishedAt: new Date('2000-01-01T00:00:00Z') } });
      await writer.query('BEGIN');
      await writer.query('INSERT INTO favorites ("userId", "articleId") VALUES ($1, $2)', [userId, id]);
      const cleanup = new CleanupNewsJob(prisma);
      running = cleanup.runCleanup();
      let blocked = false;
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const state = await observer.query("SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name = 'verity-cleanup-race' AND wait_event_type = 'Lock') AS blocked");
        if (state.rows[0].blocked) { blocked = true; break; }
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      expect(blocked).toBe(true);
      await writer.query('COMMIT');
      await running;
      expect(await prisma.article.findUnique({ where: { id } })).not.toBeNull();
      expect(await prisma.favorite.findUnique({ where: { userId_articleId: { userId, articleId: id } } })).not.toBeNull();
    } finally {
      await writer.query('ROLLBACK').catch(() => {});
      if (running) await running;
      await prisma.favorite.deleteMany({ where: { userId } });
      await prisma.article.deleteMany({ where: { id } });
      await prisma.user.deleteMany({ where: { id: userId } });
      await writer.end(); await observer.end();
    }
  }, 15000);
});
