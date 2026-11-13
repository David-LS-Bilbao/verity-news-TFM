/** Host configuration is explicit; omission preserves the existing application startup behavior. */
export function readPricingBootstrapEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
 const value = env.MBA_PRICING_BOOTSTRAP_ENABLED;
 if (value === undefined || value === 'true') return true;
 if (value === 'false') return false;
 throw new Error('Invalid MBA_PRICING_BOOTSTRAP_ENABLED; use true or false');
}
