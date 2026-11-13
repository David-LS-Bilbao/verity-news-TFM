import { test, expect, type Page } from '@playwright/test';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333';
const countries=[{id:C,code:'ES',name:'España'}];
const outlets=[{id:A,countryId:C,name:'Diario Norte',websiteUrl:'https://example.test',biasSummary:{status:'INSUFFICIENT_DATA',dominantLabel:null,totalPoliticalArticles:3,totalCompletedAnalyses:2}},{id:B,countryId:C,name:'Revista Sur',websiteUrl:null}];
async function fixtures(page:Page, options:{countriesUnavailable?:boolean}={}) {
 const writes:string[]=[];
 page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api/')&&request.method()!=='GET')writes.push(request.url());});
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.hostname!=='127.0.0.1')return route.abort();
  if(!url.pathname.startsWith('/api/media-atlas/'))return route.continue();
  const p=url.pathname.slice('/api/media-atlas'.length);let body:unknown;let status=200;
  if(p==='/countries'){body=countries;if(options.countriesUnavailable){body={error:'Unavailable'};status=503;}}
  else if(p==='/countries/ES/outlets')body=outlets;
  else if(p===`/outlets/${A}`)body=outlets[0];
  else if(p===`/outlets/${A}/feeds`)body=[{id:B,outletId:A,url:'https://example.test/rss',category:'Política',isActive:true,lastCheckedAt:'2026-11-10T12:00:00.000Z'}];
  else if(p===`/outlets/${A}/bias-profile`)body={outletId:A,status:'INSUFFICIENT_DATA',dominantLabel:null,totalPoliticalArticles:3,totalCompletedAnalyses:2,minimumSampleRequired:5,distribution:{LEFT:0,CENTER_LEFT:0,CENTER:2,CENTER_RIGHT:0,RIGHT:0,UNCLEAR:0}};
  else {body={error:'Unavailable'};status=503;}
  return route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 });
 return writes;
}
test('directory, comparison and detail preserve URL context without writes',async({page})=>{
 const writes=await fixtures(page);
 await page.goto('/medios');await page.getByLabel('País',{exact:true}).selectOption('ES');
 await expect(page.getByRole('link',{name:'Diario Norte',exact:true})).toBeVisible();
 await page.getByLabel('Primer medio').selectOption(A);await page.getByLabel('Segundo medio').selectOption(B);
 await expect(page.getByRole('region',{name:'Perfil de Diario Norte'}).getByText('Muestra insuficiente',{exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Perfil de Revista Sur'}).getByRole('alert')).toBeVisible();
 await page.getByLabel('Buscar medio').fill('Diario');await expect(page).toHaveURL(/q=Diario/);
 await page.getByRole('link',{name:'Diario Norte',exact:true}).click();await expect(page).toHaveURL(new RegExp(`/medios/${A}.*pais=ES`));
 await expect(page.getByRole('heading',{name:'Fuentes RSS'})).toBeVisible();
 await expect(page.getByText(/Última comprobación RSS:/)).toContainText('2026');
 await expect(page.getByRole('link',{name:'Visitar sitio original'})).toHaveAttribute('rel','noopener noreferrer');
 await page.getByRole('link',{name:/Volver al catálogo/}).click();await expect(page.getByLabel('Buscar medio')).toHaveValue('Diario');await expect(page.getByLabel('Primer medio')).toHaveValue(A);await expect(page.getByLabel('Segundo medio')).toHaveValue(B);
 await page.goBack();await expect(page).toHaveURL(new RegExp(`/medios/${A}`));await page.goBack();await expect(page.getByLabel('Buscar medio')).toHaveValue('Diario');
 expect(writes).toEqual([]);
 await page.screenshot({path:'../tmp/phase4/media-atlas-desktop.png',fullPage:true});
});
test('mobile direct detail remains readable when the country catalog is unavailable',async({page})=>{
 await page.setViewportSize({width:390,height:844});const writes=await fixtures(page,{countriesUnavailable:true});
 await page.goto(`/medios/${A}?pais=ES`);
 await expect(page.getByRole('heading',{name:'Diario Norte',level:2,exact:true})).toBeVisible();
 await expect(page.getByRole('alert').filter({hasText:'catálogo de países'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Noticias',exact:true})).toHaveAttribute('href','/');
 await expect(page.getByRole('region',{name:'Perfil de Diario Norte'}).getByText('Muestra insuficiente',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 expect(writes).toEqual([]);
 await page.screenshot({path:'../tmp/phase4/media-atlas-mobile.png',fullPage:true});
});
test('actual server proxy denies mutations and unknown paths and degrades without MBA',async({request})=>{
 expect((await request.post('/api/media-atlas/countries')).status()).toBe(405);
 expect((await request.get('/api/media-atlas/admin/ai-usage')).status()).toBe(404);
 const response=await request.get('/api/media-atlas/countries');expect(response.status()).toBe(503);expect(response.headers()['cache-control']).toContain('no-store');
 expect((await request.get('/api/internal/ai-usage/session')).status()).toBe(401);
});
