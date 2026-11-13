export interface RuntimePolicy {
  backgroundJobsEnabled: boolean;
  vectorBootstrapEnabled: boolean;
  pricingBootstrapEnabled: boolean;
  aiEnabled: boolean;
}
export function readRuntimePolicy(env: Record<string, string | undefined> = process.env): RuntimePolicy {
  const flag = (name: string): boolean => {
    const value = env[name];
    if (value === undefined) return true;
    if (value === 'true') return true;
    if (value === 'false') return false;
    throw new Error('Invalid runtime startup policy');
  };
  return Object.freeze({ backgroundJobsEnabled: flag('VERITY_BACKGROUND_JOBS_ENABLED'),
    vectorBootstrapEnabled: flag('VERITY_VECTOR_BOOTSTRAP_ENABLED'),
    pricingBootstrapEnabled: flag('VERITY_PRICING_BOOTSTRAP_ENABLED'),
    aiEnabled: flag('VERITY_AI_ENABLED') });
}
