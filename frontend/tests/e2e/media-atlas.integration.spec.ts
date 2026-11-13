import { test, expect, type Page } from '@playwright/test';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const ES='33333333-3333-4333-8333-333333333333',UNKNOWN='99999999-9999-4999-8999-999999999999';
const MBA='http://127.0.0.1:3142';
async function observeReads(page:Page) {
 const writes:string[]=[];
 page.on('request',request=>{const url=new URL(request.url());if(url.pathname.startsWith('/api/')&&request.method()!=='GET')writes.push(`${request.method()} ${url.pathname}`);});
 // No API response is replaced. Block only unexpected external browser traffic.
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 return writes;
}
test('real country, directory and profiles reach the proxy without private DTO fields',async({request})=>{
 const response=await request.get('/api/media-atlas/countries');expect(response.status()).toBe(200);expect(response.headers()['cache-control']).toContain('no-store');
 const countries=await response.json();expect(countries).toEqual(expect.arrayContaining([expect.objectContaining({id:ES,code:'ES'})]));
 for(const country of countries)expect(Object.keys(country).sort()).toEqual(['code','id','name']);
 const directory=await request.get('/api/media-atlas/countries/ES/outlets');expect(directory.status()).toBe(200);const outlets=await directory.json();expect(outlets).toHaveLength(2);
 expect(outlets).toEqual(expect.arrayContaining([
  expect.objectContaining({id:A,countryId:ES,name:'Diario Norte',biasSummary:expect.objectContaining({status:'ANALYZED',dominantLabel:'CENTER',totalCompletedAnalyses:6})}),
  expect.objectContaining({id:B,name:'Revista Sur',biasSummary:expect.objectContaining({status:'INSUFFICIENT_DATA',dominantLabel:null,totalCompletedAnalyses:2})}),
 ]));
 for(const outlet of outlets){expect(outlet).not.toHaveProperty('description');expect(outlet).not.toHaveProperty('createdAt');expect(outlet).not.toHaveProperty('rawJson');}
 const profile=await request.get(`/api/media-atlas/outlets/${A}/bias-profile`);expect(profile.status()).toBe(200);
 expect(await profile.json()).toEqual({outletId:A,status:'ANALYZED',dominantLabel:'CENTER',totalPoliticalArticles:6,totalCompletedAnalyses:6,minimumSampleRequired:5,distribution:{LEFT:2,CENTER_LEFT:0,CENTER:4,CENTER_RIGHT:0,RIGHT:0,UNCLEAR:0},sample:{scope:'all_completed_labeled_political_articles',publicationFrom:'2026-11-01T12:00:00.000Z',publicationTo:'2026-11-06T12:00:00.000Z',publicationDatedCount:6,lastAnalyzedAt:'2026-11-09T12:00:00.000Z',analysisDatedCount:5}});
 const direct=await request.get(`${MBA}/api/outlets/${B}/bias-profile`);expect(direct.status()).toBe(200);expect(await direct.json()).toMatchObject({outletId:B,status:'INSUFFICIENT_DATA',minimumSampleRequired:5,totalCompletedAnalyses:2,sample:{scope:'all_completed_labeled_political_articles',publicationFrom:'2026-11-07T12:00:00.000Z',publicationTo:'2026-11-08T12:00:00.000Z',publicationDatedCount:2,lastAnalyzedAt:'2026-11-09T12:00:00.000Z',analysisDatedCount:1}});
 const empty=await request.get('/api/media-atlas/countries/FR/outlets');expect(empty.status()).toBe(200);expect(await empty.json()).toEqual([]);
});
test('stored samples compare and filters survive detail and browser history',async({page})=>{
 const writes=await observeReads(page);await page.goto('/medios');await page.getByLabel('País',{exact:true}).selectOption('ES');
 await expect(page.getByRole('link',{name:'Diario Norte',exact:true})).toBeVisible();await page.getByLabel('Ordenar por').selectOption('analizados');
 await page.getByLabel('Primer medio').selectOption(A);await page.getByLabel('Segundo medio').selectOption(B);
 await expect(page).toHaveURL(url=>url.searchParams.get('orden')==='analizados'&&url.searchParams.get('a')===A&&url.searchParams.get('b')===B);
 await expect(page.getByLabel('Ordenar por')).toHaveValue('analizados');await expect(page.getByLabel('Primer medio')).toHaveValue(A);await expect(page.getByLabel('Segundo medio')).toHaveValue(B);
 const first=page.getByRole('region',{name:'Perfil de Diario Norte'}),second=page.getByRole('region',{name:'Perfil de Revista Sur'});
 await expect(first.getByText('Perfil disponible',{exact:true})).toBeVisible();await expect(first.getByText('Etiqueta dominante: Centro',{exact:true})).toBeVisible();
 await expect(first.getByText(/6 análisis completados de 6 artículos políticos/)).toBeVisible();await expect(second.getByText('Muestra insuficiente',{exact:true})).toBeVisible();await expect(second.getByText(/2 análisis completados de 2 artículos políticos/)).toBeVisible();
 await page.getByLabel('Buscar medio').fill('Diario');await expect(page).toHaveURL(/q=Diario/);await expect(page.getByRole('link',{name:'Revista Sur',exact:true})).toHaveCount(0);
 await page.getByRole('link',{name:'Diario Norte',exact:true}).click();await expect(page).toHaveURL(new RegExp(`/medios/${A}.*pais=ES`));
 await expect(page.getByRole('heading',{name:'Diario Norte',level:2,exact:true})).toBeVisible();await expect(page.getByText(/Última comprobación RSS:/)).toContainText('10/11/2026');
 await expect(page.getByRole('link',{name:'Visitar sitio original'})).toHaveAttribute('href',/^https?:\/\/[^/]+\.test\//);
 await page.getByRole('link',{name:/Volver al catálogo/}).click();await expect(page.getByLabel('Buscar medio')).toHaveValue('Diario');await expect(page.getByLabel('Ordenar por')).toHaveValue('analizados');await expect(page.getByLabel('Primer medio')).toHaveValue(A);await expect(page.getByLabel('Segundo medio')).toHaveValue(B);
 await page.goBack();await expect(page).toHaveURL(new RegExp(`/medios/${A}`));await page.goBack();await expect(page.getByLabel('Buscar medio')).toHaveValue('Diario');
 expect(writes).toEqual([]);await page.screenshot({path:'../tmp/d4-integrated/real-desktop.png',fullPage:true});
});
test('mobile direct detail resolves country and handles an empty country',async({page})=>{
 await page.setViewportSize({width:390,height:844});const writes=await observeReads(page);await page.goto(`/medios/${B}`);
 await expect(page.getByRole('heading',{name:'Revista Sur',level:2,exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Perfil de Revista Sur'}).getByText('Muestra insuficiente',{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:/Volver al catálogo de/})).toHaveAttribute('href','/medios?pais=ES');await expect(page.getByRole('heading',{name:'Fuentes RSS',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);await page.screenshot({path:'../tmp/d4-integrated/real-mobile.png',fullPage:true});
 await page.getByRole('link',{name:/Volver al catálogo de/}).click();await page.getByLabel('País',{exact:true}).selectOption('FR');await expect(page.getByText('No hay medios registrados en este país.',{exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Noticias',exact:true})).toHaveAttribute('href','/');expect(writes).toEqual([]);
});
test('actual proxy and backend deny anonymous writes, unknown resources and private observer',async({request})=>{
 expect((await request.post('/api/media-atlas/countries')).status()).toBe(405);
 expect((await request.post(`${MBA}/api/outlets`,{data:{countryId:ES,name:'Not persisted',websiteUrl:'https://blocked.test'}})).status()).toBe(401);
 expect((await request.post(`${MBA}/api/outlets/${A}/feeds`,{data:{url:'https://blocked.test/rss'}})).status()).toBe(401);
 expect((await request.get(`/api/media-atlas/outlets/${UNKNOWN}`)).status()).toBe(404);expect((await request.get('/api/media-atlas/countries/ZZ/outlets')).status()).toBe(404);
 expect((await request.get('/api/media-atlas/admin/ai-usage')).status()).toBe(404);expect((await request.get('/api/internal/ai-usage/session')).status()).toBe(401);expect((await request.get(`${MBA}/api/admin/ai-usage/overview`)).status()).toBe(401);
});

test('recorded sample dates and partial coverage differ from RSS synchronization',async({page})=>{
 const writes=await observeReads(page);await page.goto(`/medios/${A}?pais=ES`);
 const profile=page.getByRole('region',{name:'Perfil de Diario Norte'});
 await expect(profile.getByRole('heading',{name:'Muestra histórica acumulada'})).toBeVisible();
 const dates=profile.getByRole('region',{name:'Fechas de la muestra'});
 await expect(dates.locator('time[datetime="2026-11-01T12:00:00.000Z"]')).toBeVisible();
 await expect(dates.locator('time[datetime="2026-11-06T12:00:00.000Z"]')).toBeVisible();
 await expect(dates.locator('time[datetime="2026-11-09T12:00:00.000Z"]')).toBeVisible();
 await expect(dates.getByText('Fechas de publicación conocidas: 6 de 6.',{exact:true})).toBeVisible();
 await expect(dates.getByText('Fechas de análisis conocidas: 5 de 6.',{exact:true})).toBeVisible();
 await expect(dates.getByText(/Fechas de análisis incompletas/)).toBeVisible();
 await expect(dates.locator('time[datetime="2026-11-10T12:00:00.000Z"]')).toHaveCount(0);
 await expect(page.getByText(/Última comprobación RSS:/)).toContainText('10/11/2026');
 expect(writes).toEqual([]);
});
