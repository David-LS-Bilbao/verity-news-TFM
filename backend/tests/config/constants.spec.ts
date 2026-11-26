/**
 * Constants Helper Unit Tests
 */

import { describe, it, expect } from 'vitest';
import {
  calculateCostEUR,
  getDailyAnalysisLimit,
  getMonthlyChatLimit,
  getUserPlanConfig,
} from '../../src/config/constants';

describe('constants helpers', () => {
  it.each([
    { input: 1_000_000, output: 1_000_000, eur: 2.66 },
    { input: 1_000_000, output: 0, eur: 0.285 },
    { input: 0, output: 1_000_000, eur: 2.375 },
    { input: 5000, output: 500, eur: 0.0026125 },
    { input: 0, output: 0, eur: 0 },
  ])('calculateCostEUR uses published model rates for input=$input/output=$output', ({ input, output, eur }) => {
    // Independent expected amounts: Gemini 2.5 Flash 0.30/2.50 USD per 1M,
    // retaining the existing 0.95 reporting conversion rather than deriving from the constants.
    expect(calculateCostEUR(input, output)).toBeCloseTo(eur, 12);
  });

  it('getUserPlanConfig retorna plan por defecto y plan PRO', () => {
    const defaultPlan = getUserPlanConfig();
    const proPlan = getUserPlanConfig('PRO');

    expect(defaultPlan.name).toBe('Free');
    expect(proPlan.name).toBe('Professional');
  });

  it('getDailyAnalysisLimit retorna limite correcto', () => {
    expect(getDailyAnalysisLimit('FREE')).toBe(50);
    expect(getDailyAnalysisLimit('ENTERPRISE')).toBe(10000);
  });

  it('getMonthlyChatLimit retorna limite correcto', () => {
    expect(getMonthlyChatLimit('FREE')).toBe(20);
    expect(getMonthlyChatLimit('PRO')).toBe(200);
  });
});
