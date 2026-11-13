import { describe, expect, it } from 'vitest';
import { buildOutletBiasProfile, buildOutletBiasSummary, emptyOutletBiasSample, OutletBiasStats } from '../../src/domain/entities/OutletBiasProfile';
const stats = (count: number): OutletBiasStats => ({ totalPoliticalArticles: count + 2, totalCompletedAnalyses: count, distribution: { LEFT: 0, CENTER_LEFT: 0, CENTER: count, CENTER_RIGHT: 0, RIGHT: 0, UNCLEAR: 0 } });

describe('profile sample metadata', () => {
  it('does not invent dates for legacy stats even when the sample is sufficient', () => {
    const profile = buildOutletBiasProfile('outlet', stats(5));
    expect(profile.status).toBe('ANALYZED'); expect(profile.dominantLabel).toBe('CENTER');
    expect(profile.sample).toEqual({ scope: 'all_completed_labeled_political_articles', publicationFrom: null, publicationTo: null, publicationDatedCount: 0, lastAnalyzedAt: null, analysisDatedCount: 0 });
  });
  it('retains explicit partial coverage while preserving the five-analysis threshold', () => {
    const sample = { ...emptyOutletBiasSample(), publicationFrom: new Date('2026-10-01T12:00:00.000Z'), publicationTo: new Date('2026-10-03T12:00:00.000Z'), publicationDatedCount: 3, lastAnalyzedAt: new Date('2026-11-01T12:00:00.000Z'), analysisDatedCount: 2 };
    const profile = buildOutletBiasProfile('outlet', { ...stats(4), sample });
    expect(profile.status).toBe('INSUFFICIENT_DATA'); expect(profile.dominantLabel).toBeNull(); expect(profile.sample).toEqual(sample);
    expect(buildOutletBiasProfile('outlet', { ...stats(5), sample }).status).toBe('ANALYZED');
  });
  it('keeps temporal metadata out of catalog summaries and copies its container', () => {
    const sample = emptyOutletBiasSample(); const input = { ...stats(5), sample };
    expect(buildOutletBiasSummary(input)).not.toHaveProperty('sample');
    const profile = buildOutletBiasProfile('outlet', input);
    sample.analysisDatedCount = 2; expect(profile.sample.analysisDatedCount).toBe(0);
  });
});
