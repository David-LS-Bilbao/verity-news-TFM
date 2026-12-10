'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const local=require('../../tools/uat/local.cjs');
test('manual launch defaults to inert plan and confined local origins',()=>{const p=local.plan();assert.equal(p.defaultStarts,false);assert.equal(p.persistent,true);assert.equal(p.app,'http://127.0.0.1:3164');assert.equal(p.access,'http://127.0.0.1:3166');assert.match(p.ai,/budgeted article RAG only/);});
test('access page escapes generated identity values and marks data and spending scope',()=>{const html=local.page([{email:'<img onerror="fake">',password:'"<fake>&',uid:'fixture'}],'00000000-0000-4000-8000-000000000000');assert.ok(!html.includes('<img onerror'));assert.match(html,/&lt;img/);assert.match(html,/type="password"/);assert.match(html,/noticias ficticias/);assert.match(html,/máximo acumulado de 4/);assert.match(html,/nonce="00000000/);assert.ok(!html.includes('BEGIN PRIVATE KEY'));});

test('guest entry links to public homepage without requiring a temporary account',()=>{const html=local.page([],'00000000-0000-4000-8000-000000000000');assert.match(html,/<a href="http:\/\/127\.0\.0\.1:3164\/"[^>]*>Abrir como invitado<\/a>/);assert.match(html,/Iniciar sesión/);});

test('offline access page describes the cached analysis and disabled provider',()=>{
 const html=local.page([],'00000000-0000-4000-8000-000000000000',{offlineAi:true});
 assert.match(html,/generación de IA y las ingestas están desactivadas/u);
 assert.doesNotMatch(html,/usan IA real/u);
});


test('live RSS page separates real feeds and disabled AI and documents administrator sync',()=>{
 const html=local.page([],'00000000-0000-4000-8000-000000000000',{offlineAi:true,liveRss:true});
 assert.match(html,/RSS reales activos/u);assert.match(html,/cada 30 minutos/u);assert.match(html,/perfil administrador/u);assert.match(html,/IA permanece desactivada/u);
 assert.doesNotMatch(html,/ingestas están desactivadas/u);assert.doesNotMatch(html,/Hito 4/u);
});

test('live RSS launch requires offline AI before reading private configuration',async()=>{await assert.rejects(local.start({}, {liveRss:true}),/Live RSS requires --offline-ai/);});
