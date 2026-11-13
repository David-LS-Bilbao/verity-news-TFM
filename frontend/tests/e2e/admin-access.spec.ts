import { test, expect } from '@playwright/test';

test('anonymous navigation never renders the administrative dashboard', async ({ page }) => {
  // Prevent any unexpected external request during this local check.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
  await page.goto('/admin/ai-usage');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: /Actualizar AI Observer/i })).toHaveCount(0);
});

for (const endpoint of ['session','overview','runs','prompts','compare']) {
  test(`production ${endpoint} denies anonymous access even with the old bypass configured`, async ({ request }) => {
    const response = await request.get(`/api/internal/ai-usage/${endpoint}`);
    expect(response.status()).toBe(401);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(await response.json()).toMatchObject({success:false});
  });
}

test('identity service outage denies access rather than returning observability data', async ({ request }) => {
  const response = await request.get('/api/internal/ai-usage/runs', {
    headers: { Authorization: 'Bearer local-invalid-fixture' },
  });
  expect(response.status()).toBe(503);
  expect(await response.json()).toMatchObject({success:false});
});
