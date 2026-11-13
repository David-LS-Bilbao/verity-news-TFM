import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEnvironment } from '../../src/infrastructure/config/environment';
const f=vi.hoisted(()=>({ensure:vi.fn(async()=>{})}));
vi.mock('../../src/infrastructure/database/prismaClient',()=>({prisma:{}}));
vi.mock('../../src/infrastructure/observability/ai-observability.service',()=>({AIObservabilityService:class{}}));
vi.mock('../../src/infrastructure/observability/prompt-registry.service',()=>({PromptRegistryService:class{}}));
vi.mock('../../src/infrastructure/observability/token-and-cost.service',()=>({TokenAndCostService:class{ensureDefaultPricingCatalog=f.ensure;}}));
const originalBootstrap=process.env.MBA_PRICING_BOOTSTRAP_ENABLED;
beforeEach(()=>{vi.resetModules();f.ensure.mockClear();});afterEach(()=>{vi.unstubAllEnvs();if(originalBootstrap===undefined)delete process.env.MBA_PRICING_BOOTSTRAP_ENABLED;else process.env.MBA_PRICING_BOOTSTRAP_ENABLED=originalBootstrap;});
describe('explicit MBA pricing bootstrap policy',()=>{
 it('validates bootstrap policy during environment loading before the server import',()=>{expect(()=>loadEnvironment({env:{NODE_ENV:'production',MBA_PRICING_BOOTSTRAP_ENABLED:'invalid'}})).toThrow('MBA_PRICING_BOOTSTRAP_ENABLED');expect(loadEnvironment({env:{NODE_ENV:'production',MBA_PRICING_BOOTSTRAP_ENABLED:'false'}}).port).toBe(3002);});
 it('does not write pricing during imports when explicitly disabled',async()=>{vi.stubEnv('MBA_PRICING_BOOTSTRAP_ENABLED','false');await import('../../src/infrastructure/observability');expect(f.ensure).not.toHaveBeenCalled();});
 it.each([undefined,'true'])('preserves legacy startup when missing or true: %s',async(value)=>{if(value===undefined)delete process.env.MBA_PRICING_BOOTSTRAP_ENABLED;else vi.stubEnv('MBA_PRICING_BOOTSTRAP_ENABLED',value);await import('../../src/infrastructure/observability');expect(f.ensure).toHaveBeenCalledTimes(1);});
 it.each(['','0','TRUE',' true','false\n','false '])('refuses ambiguous bootstrap policy before writes: %j',async(value)=>{vi.stubEnv('MBA_PRICING_BOOTSTRAP_ENABLED',value);await expect(import('../../src/infrastructure/observability')).rejects.toThrow('MBA_PRICING_BOOTSTRAP_ENABLED');expect(f.ensure).not.toHaveBeenCalled();});
});
