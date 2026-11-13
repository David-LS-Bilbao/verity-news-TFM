import { describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { PrismaArticleRepository } from '../../src/infrastructure/database/PrismaArticleRepository';

const date = (day: string) => new Date(day + 'T12:00:00.000Z');
function setup(analyses: unknown[], politicalArticles = analyses.length) {
  const count = vi.fn().mockResolvedValue(politicalArticles);
  const findMany = vi.fn().mockResolvedValue(analyses);
  const client = { article: { count }, articleBiasAnalysis: { findMany } };
  return { repository: new PrismaArticleRepository(client as unknown as PrismaClient), count, findMany };
}
const row = (ideologyLabel: string | null, publication: unknown, analysis: unknown) => ({ ideologyLabel, article: { publishedAt: publication }, analyzedAt: analysis });

describe('Outlet profile sample provenance', () => {
  it('dates the same labeled cohort as its distribution and ignores unlabeled outliers', async () => {
    const x = setup([
      row('CENTER', date('2026-10-20'), date('2026-11-01')),
      row('LEFT', date('2026-10-05'), date('2026-11-03')),
      row('UNCLEAR', date('2026-10-10'), date('2026-11-02')),
      row(null, date('2000-01-01'), date('2099-01-01')),
    ], 12);
    const stats = await x.repository.getOutletBiasStats('outlet-1');
    expect(stats.totalPoliticalArticles).toBe(12);
    expect(stats.totalCompletedAnalyses).toBe(3);
    expect(stats.distribution).toEqual({ LEFT: 1, CENTER_LEFT: 0, CENTER: 1, CENTER_RIGHT: 0, RIGHT: 0, UNCLEAR: 1 });
    expect(stats.sample).toEqual({
      scope: 'all_completed_labeled_political_articles',
      publicationFrom: date('2026-10-05'), publicationTo: date('2026-10-20'), publicationDatedCount: 3,
      lastAnalyzedAt: date('2026-11-03'), analysisDatedCount: 3,
    });
  });

  it('counts missing or invalid dates separately without using creation or feed timestamps', async () => {
    const x = setup([
      { ...row('CENTER', date('2026-10-05'), null), createdAt: date('2099-01-01'), updatedAt: date('2099-01-02'), feed: { lastCheckedAt: date('2099-01-03') } },
      row('LEFT', null, date('2026-11-03')),
      row('RIGHT', new Date('invalid'), new Date('invalid')),
      row('UNCLEAR', '2026-10-01T00:00:00Z', undefined),
    ]);
    const stats = await x.repository.getOutletBiasStats('outlet-1');
    expect(stats.totalCompletedAnalyses).toBe(4);
    expect(stats.sample).toEqual({
      scope: 'all_completed_labeled_political_articles', publicationFrom: date('2026-10-05'), publicationTo: date('2026-10-05'),
      publicationDatedCount: 1, lastAnalyzedAt: date('2026-11-03'), analysisDatedCount: 1,
    });
  });

  it('returns explicit unknown dates for empty or entirely unlabeled cohorts', async () => {
    for (const rows of [[], [row(null, date('2026-10-05'), date('2026-11-03'))]]) {
      const x = setup(rows, 5);
      const stats = await x.repository.getOutletBiasStats('outlet-1');
      expect(stats.totalCompletedAnalyses).toBe(0);
      expect(stats.sample).toEqual({ scope: 'all_completed_labeled_political_articles', publicationFrom: null, publicationTo: null, publicationDatedCount: 0, lastAnalyzedAt: null, analysisDatedCount: 0 });
    }
  });

  it('selects only completed political analyses of this outlet, with no inferred dates', async () => {
    const x = setup([]);
    await x.repository.getOutletBiasStats('outlet-1');
    expect(x.count).toHaveBeenCalledWith({ where: { isPolitical: true, feed: { outletId: 'outlet-1' } } });
    expect(x.findMany).toHaveBeenCalledWith({
      where: { status: 'COMPLETED', article: { isPolitical: true, feed: { outletId: 'outlet-1' } } },
      select: { ideologyLabel: true, analyzedAt: true, article: { select: { publishedAt: true } } },
    });
  });

  it('preserves actual historical or future dates without an implicit freshness window', async () => {
    const publication = date('2000-01-01'), analysis = date('2099-01-01');
    const x = setup([row('CENTER', publication, analysis)]);
    const stats = await x.repository.getOutletBiasStats('outlet-1');
    expect(stats.sample?.publicationFrom).toEqual(publication);
    expect(stats.sample?.lastAnalyzedAt).toEqual(analysis);
    expect(stats.sample).not.toHaveProperty('fresh');
    publication.setUTCFullYear(2020); analysis.setUTCFullYear(2030);
    expect(stats.sample?.publicationFrom).toEqual(date('2000-01-01'));
    expect(stats.sample?.lastAnalyzedAt).toEqual(date('2099-01-01'));
  });
});
