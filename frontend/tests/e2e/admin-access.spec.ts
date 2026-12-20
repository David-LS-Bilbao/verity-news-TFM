import { test, expect } from '@playwright/test';

test('anonymous navigation never renders the administrative dashboard', async ({ page }) => {
  // Prevent any unexpected external request during this local check.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
  await page.goto('/admin/ai-usage');
  await expect(page.getByRole('heading', { name: 'Acceso administrativo', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navegación administrativa' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Actualizar AI Observer/i })).toHaveCount(0);
});

test('guest history traversal, reload and a reopened tab never show administrative data', async ({ context, page }) => {
  await context.route('**/*', route =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const reads: string[] = [];
  context.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/internal/admin/')) reads.push(path);
  });
  const denied = async (tab: typeof page) => {
    await expect(tab.getByRole('heading', { name: 'Acceso administrativo', exact: true })).toBeVisible();
    await expect(tab.getByRole('navigation', { name: 'Navegación administrativa' })).toHaveCount(0);
    await expect(tab.getByLabel('Motivo del cambio')).toHaveCount(0);
  };
  await page.goto('/admin/users');
  await denied(page);
  // Avoid interrupting in-flight Next preloads during back-to-back document
  // navigations. Check the denial both before and after the reload.
  await page.waitForLoadState('networkidle');
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  await page.goBack();
  await denied(page);
  await page.waitForLoadState('networkidle');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await denied(page);
  const reopened = await context.newPage();
  await reopened.goto('/admin/users');
  await denied(reopened);
  expect(reads).toEqual([]);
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

for (const endpoint of ['overview','users','access-policies','sources','configuration']) {
 test('admin dashboard '+endpoint+' denies anonymous reads', async ({ request }) => {
  const response = await request.get('/api/internal/admin/'+endpoint);
  expect(response.status()).toBe(401);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(await response.json()).toMatchObject({ success:false });
 });
}

for (const endpoint of ['authority','audit','operations/11111111-1111-4111-8111-111111111111','users/fixture-reader/access']) {
 test('admin C '+endpoint+' denies anonymous reads',async({request})=>{
  const response=await request.get('/api/internal/admin/'+endpoint);
  expect(response.status()).toBe(401);expect(response.headers()['cache-control']).toContain('no-store');
 });
}
for(const action of ['access','status','revoke-sessions','administration']) {
 test('admin C '+action+' authorizes before reading anonymous write fields',async({request})=>{
  const url='/api/internal/admin/users/fixture-reader/'+action;
  const response=action==='access'?await request.patch(url,{data:{}}):await request.post(url,{data:{}});
  expect(response.status()).toBe(401);expect(response.headers()['cache-control']).toContain('no-store');
 });
}

test('unsupported internal methods cannot be cached or echo request identifiers', async ({ request }) => {
  const response = await request.put('/api/internal/admin/users/PRIVATE_MARKER/access', {
    headers: { 'X-Request-ID': 'PRIVATE_MARKER' }, data: { reason: 'PRIVATE_MARKER' },
  });
  expect(response.status()).toBe(405);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(await response.text()).not.toContain('PRIVATE_MARKER');
});

// D/E must reject anonymous requests even when their body cannot be parsed.
for (const resource of ['feed-management/verity', 'feed-management/mba', 'operational-policy']) {
  for (const method of ['GET', 'POST']) {
    test(`anonymous ${method} on ${resource} is private and denied before processing`, async ({ request }) => {
      const response = await request.fetch('/api/internal/admin/' + resource, {
        method,
        ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, data: '{' } : {}),
      });
      expect(response.status()).toBe(401);
      expect(response.headers()['cache-control']).toContain('no-store');
      const body = await response.json();
      expect(body.success).toBe(false);
      expect(body).not.toHaveProperty('data');
    });
  }
}
