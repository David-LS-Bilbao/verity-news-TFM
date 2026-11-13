import { describe, expect, it } from 'vitest';
import { readRuntimePolicy } from '../../../src/infrastructure/config/runtime-policy';
describe('runtime startup policy', () => {
  it('preserves legacy startup only when settings are absent', () => {
    expect(readRuntimePolicy({})).toEqual({ backgroundJobsEnabled: true, vectorBootstrapEnabled: true, pricingBootstrapEnabled: true, aiEnabled:true });
  });
  it('permits an explicit no-jobs, no-vector bootstrap for isolated execution', () => {
    expect(readRuntimePolicy({ VERITY_BACKGROUND_JOBS_ENABLED: 'false', VERITY_VECTOR_BOOTSTRAP_ENABLED: 'false', VERITY_PRICING_BOOTSTRAP_ENABLED: 'false', VERITY_AI_ENABLED:'false' }))
      .toEqual({ backgroundJobsEnabled: false, vectorBootstrapEnabled: false, pricingBootstrapEnabled: false, aiEnabled:false });
    expect(Object.isFrozen(readRuntimePolicy({}))).toBe(true);
  });
  it.each(['', '0', '1', 'TRUE', ' true', 'false\n'])('refuses invalid configuration without echoing its value: %j', value => {
    expect(() => readRuntimePolicy({ VERITY_BACKGROUND_JOBS_ENABLED: value })).toThrow('Invalid runtime startup policy');
    expect(() => readRuntimePolicy({ VERITY_VECTOR_BOOTSTRAP_ENABLED: value })).toThrow('Invalid runtime startup policy');
    expect(() => readRuntimePolicy({ VERITY_PRICING_BOOTSTRAP_ENABLED: value })).toThrow('Invalid runtime startup policy');
    expect(() => readRuntimePolicy({ VERITY_AI_ENABLED: value })).toThrow('Invalid runtime startup policy');
  });
});
