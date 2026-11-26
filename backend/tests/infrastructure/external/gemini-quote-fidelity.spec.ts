import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient } from '../../../src/infrastructure/external/gemini.client';
import { TokenTaximeter } from '../../../src/infrastructure/monitoring/token-taximeter';
const {generate}=vi.hoisted(()=>({generate:vi.fn()}));
vi.mock('@google/generative-ai',()=>({GoogleGenerativeAI:class{getGenerativeModel(){return{generateContent:generate,embedContent:vi.fn()};}}}));
const quote='«'+Array.from({length:33},(_,i)=>'término'+(i+1)).join('  ')+' y una conclusión matizada.»';
const payload=(quotes:unknown[])=>({summary:'El documento expone una conclusión atribuida con límites.',biasRaw:0,factualityStatus:'no_determinable',deep:{sections:{known:['El texto contiene una declaración.'],unknown:['Sin comprobación externa.'],quotes,risks:['Confundir respaldo textual con verificación externa.']}}});
const response=(quotes:unknown[])=>({response:{text:()=>JSON.stringify(payload(quotes)),usageMetadata:null}});
const input={title:'Documento de prueba',source:'Fuente sintética',content:'El documento presenta el siguiente texto literal: '+quote+' Contexto y atribuciones adicionales. '.repeat(8),language:'es',analysisMode:'deep' as const};
beforeEach(()=>generate.mockReset());
describe('deep quote fidelity through the public client API',()=>{
 it('keeps an over-24-word quotation intact including internal spacing and closing punctuation',async()=>{generate.mockResolvedValue(response([quote]));const result=await new GeminiClient('offline-key',new TokenTaximeter()).analyzeArticle(input);expect(result.deep?.sections.quotes).toEqual([quote]);expect(result.deep?.sections.quotes[0].endsWith('»')).toBe(true);expect(result.formatError).toBe(false);expect(generate).toHaveBeenCalledOnce();});
 it('bounds four evidence items without shortening the surviving literals or creating another request',async()=>{const quotes=Array.from({length:6},(_,i)=>quote+' Fragmento '+i);generate.mockResolvedValue(response(quotes));const result=await new GeminiClient('offline-key',new TokenTaximeter()).analyzeArticle({...input,content:quotes.join(' Contexto. ')});expect(result.deep?.sections.quotes).toEqual(quotes.slice(0,4));expect(generate).toHaveBeenCalledOnce();});
 it('coerces legacy quote objects while preserving their complete quoted text',async()=>{generate.mockResolvedValue(response([{quote:'  '+quote+'  '} ]));const result=await new GeminiClient('offline-key',new TokenTaximeter()).analyzeArticle(input);expect(result.deep?.sections.quotes).toEqual([quote]);expect(generate).toHaveBeenCalledOnce();});
});
 it('records the effective prompt version rather than only changing its header',async()=>{const observer={startRun:vi.fn().mockResolvedValue('offline-version-run'),completeRun:vi.fn().mockResolvedValue(undefined),failRun:vi.fn().mockResolvedValue(undefined)};generate.mockResolvedValue(response([quote]));await new GeminiClient('offline-key',new TokenTaximeter(),{aiObservabilityService:observer as never}).analyzeArticle(input);expect(observer.startRun).toHaveBeenCalledWith(expect.objectContaining({metadataJson:expect.objectContaining({promptVersion:'1.3.2'})}));expect(generate).toHaveBeenCalledOnce();});

it('omits punctuation-altered citations and explicitly signals review instead of silently publishing them',async()=>{generate.mockResolvedValue(response(['La hipótesis requiere una ejecución.']));const result=await new GeminiClient('offline-key',new TokenTaximeter()).analyzeArticle({...input,content:'La hipótesis requiere una ejecución que debe comprobarse. '.repeat(12)});expect(result.deep?.sections.quotes).toEqual([]);expect(result.should_escalate).toBe(true);expect(result.qualityNotice).toContain('citas no literales');expect(result.formatError).toBe(false);expect(generate).toHaveBeenCalledOnce();});
it('preserves source uncertainty anchors and applies conservative sampling only to editorial analysis',async()=>{const tentative='El objeto parece ser un instrumento de la misión Q7.';generate.mockResolvedValue(response([]));await new GeminiClient('offline-key',new TokenTaximeter()).analyzeArticle({...input,content:tentative+' El informe describe los límites del avistamiento. '.repeat(10)});const request=generate.mock.calls[0][0];expect(request.generationConfig.temperature).toBe(0);expect(request.contents[0].parts[0].text).toContain('SOURCE_UNCERTAINTY_ANCHORS=');expect(request.contents[0].parts[0].text).toContain(tentative);expect(generate).toHaveBeenCalledOnce();});


describe('source attribution attention through the public client API', () => {
  it.each(['standard', 'deep'] as const)('preserves an unnamed role without creating a name binding in %s requests', async mode => {
    const sentence = 'La directora lleva 18 anos en el puesto.';
    generate.mockResolvedValue(response([]));
    await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({...input, analysisMode: mode, content: 'Marta Sol visita la planta. ' + sentence + ' La empresa presenta su balance. '.repeat(12)});
    const prompt = generate.mock.calls[0][0].contents[0].parts[0].text;
    const anchors = JSON.parse(prompt.split('SOURCE_ATTRIBUTION_ANCHORS=')[1].split('\n')[0]);
    expect(anchors).toEqual([sentence]);
    expect(prompt).toContain('un nombre proximo NO identifica un rol anonimo');
    expect(generate).toHaveBeenCalledOnce();
  });
  it('preserves an explicit name-role binding rather than stripping all named attributions', async () => {
    const sentence = 'La directora Marta Sol lleva 18 anos en el puesto.';
    generate.mockResolvedValue(response([]));
    await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({...input, content: sentence + ' La empresa presenta su balance. '.repeat(12)});
    const prompt = generate.mock.calls[0][0].contents[0].parts[0].text;
    expect(JSON.parse(prompt.split('SOURCE_ATTRIBUTION_ANCHORS=')[1].split('\n')[0])).toEqual([sentence]);
    expect(generate).toHaveBeenCalledOnce();
  });
  it('bounds the role attention aid to six short verbatim sentences and leaves the full input available', async () => {
    const sentences = Array.from({length: 8}, (_, i) => `La responsable del area ${i} presenta el balance.`);
    const long = 'La directora ' + 'expone '.repeat(100) + 'el informe.';
    generate.mockResolvedValue(response([]));
    await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({...input, content: long + ' ' + sentences.join(' ')});
    const prompt = generate.mock.calls[0][0].contents[0].parts[0].text;
    expect(JSON.parse(prompt.split('SOURCE_ATTRIBUTION_ANCHORS=')[1].split('\n')[0])).toEqual(sentences.slice(0, 6));
    expect(prompt).toContain(long);
    expect(prompt).toContain(sentences[7]);
    expect(generate).toHaveBeenCalledOnce();
  });
  it('rejects a repunctuated standard indicator while preserving the exact shorter span', async () => {
    const source = 'El avance permite superar a otros equipos en esa etapa.';
    const data = {...payload([]), biasIndicators: ['Enfoque competitivo: "superar a otros equipos."', 'Enfoque competitivo: "superar a otros equipos"']};
    generate.mockResolvedValue({response:{text:()=>JSON.stringify(data),usageMetadata:null}});
    const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({...input, analysisMode:'standard', content:source + ' Se describe una competicion tecnica. '.repeat(10)});
    expect(result.biasIndicators).toEqual(['Enfoque competitivo: "superar a otros equipos"']);
    expect(generate).toHaveBeenCalledOnce();
  });
});


it('rejects case-altered evidence without weakening exact citations or using another request', async () => {
  const data = {...payload([]), biasIndicators: ['Valoracion: "una ventaja decisiva"', 'Valoracion: "Una ventaja decisiva"']};
  generate.mockResolvedValue({response:{text:()=>JSON.stringify(data),usageMetadata:null}});
  const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({...input, analysisMode:'standard', content:'Una ventaja decisiva aparece en el informe. ' + 'Se describe el contexto. '.repeat(20)});
  expect(result.biasIndicators).toEqual(['Valoracion: "Una ventaja decisiva"']);
  expect(generate).toHaveBeenCalledOnce();
});
it('preserves a literal longer than 140 characters rather than silently losing its evidence', async () => {
  const literal = 'El informe presenta ' + 'una observacion contextual '.repeat(7) + 'con limites expresos.';
  const data = {...payload([]), biasIndicators: ['Encuadre: "' + literal + '"']};
  generate.mockResolvedValue({response:{text:()=>JSON.stringify(data),usageMetadata:null}});
  const result = await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({...input, analysisMode:'standard', content:literal + ' Se describe el contexto. '.repeat(12)});
  expect(result.biasIndicators).toEqual(data.biasIndicators);
  expect(generate).toHaveBeenCalledOnce();
});


describe('text-only editorial context sent to Gemini', () => {
  function readSemanticAnchors(prompt: string) {
    const line = prompt.split('\n').find(value => value.startsWith('SOURCE_SEMANTIC_ANCHORS='));
    return line ? JSON.parse(line.slice('SOURCE_SEMANTIC_ANCHORS='.length)) : undefined;
  }

  it('keeps distinct values and objectives together in the exact source sentences', async () => {
    const occupancy = 'La cooperativa aspira a una ocupacion cercana al 38 % y a ampliar la frecuencia semanal.';
    const warning = 'La junta fija un umbral del 2,75 por ciento para las alertas.';
    const history = 'El servicio se constituyo en 1994.';
    generate.mockResolvedValue(response([]));

    await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({
      ...input, analysisMode: 'standard', content: [occupancy, warning, history].join(' '),
    });

    const prompt = generate.mock.calls[0][0].contents[0].parts[0].text;
    expect(readSemanticAnchors(prompt)).toEqual({
      quantities: [occupancy, warning], audiovisual: [], questions: [],
    });
    expect(prompt).toContain('Si hay varios objetivos en la misma frase, expresalos por separado.');
    expect(generate).toHaveBeenCalledOnce();
  });

  it('brings the stated source, audiovisual interpretation and narrator question into the request', async () => {
    const audiovisual = 'La autora considera autentica la grabacion tras comparar dos encuadres.';
    const question = '¿Que ocurriria si el ascensor se tomara vacaciones?';
    generate.mockResolvedValue(response([]));

    await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({
      ...input, analysisMode: 'standard',
      content: audiovisual + ' ' + question + ' El museo inaugura la instalacion el martes.',
    });

    const request = generate.mock.calls[0][0];
    const parts = request.contents[0].parts;
    expect(parts).toHaveLength(1);
    expect(readSemanticAnchors(parts[0].text)).toEqual({
      quantities: [], audiovisual: [audiovisual], questions: [question],
    });
    expect(parts[0].text).toContain('Explicita que el analisis no ha inspeccionado el material');
    expect(parts[0].text).toContain('si el autor hace una broma, usa ironia');
    expect(parts[0].text).toContain('Una cita ajena o una pregunta informativa');
    expect(generate).toHaveBeenCalledOnce();
  });

  it('bounds each semantic category while leaving the full selected source in the request', async () => {
    const quantities = Array.from({length: 6}, (_, i) => 'La tasa observada alcanza el ' + (17 + i) + ' %.');
    const oversized = 'El objetivo de la tasa del 3 % exige ' + 'estudiar '.repeat(85) + 'una propuesta.';
    generate.mockResolvedValue(response([]));

    await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({
      ...input, analysisMode: 'standard', content: [oversized, ...quantities].join(' '),
    });

    const prompt = generate.mock.calls[0][0].contents[0].parts[0].text;
    expect(readSemanticAnchors(prompt).quantities).toEqual(quantities.slice(0, 3));
    expect(prompt).toContain(oversized);
    expect(prompt).toContain(quantities[5]);
    expect(generate).toHaveBeenCalledOnce();
  });

  it('keeps literal data with dollar signs and placeholder-like text identical in article and catalog', async () => {
    const literal = 'El cartel muestra $& y el texto {inputQuality} como referencias del ensayo.';
    generate.mockResolvedValue(response([]));

    await new GeminiClient('offline-key', new TokenTaximeter()).analyzeArticle({
      ...input, title: 'Ejemplo de {source}', analysisMode: 'standard',
      content: literal + ' El articulo explica los detalles.',
    });

    const prompt = generate.mock.calls[0][0].contents[0].parts[0].text;
    expect(prompt).toContain('TITLE: Ejemplo de {source}\n');
    expect(prompt).toContain('CONTENT:\n' + literal + ' El articulo explica los detalles.');
    const catalog = JSON.parse(prompt.split('\nSOURCE_EVIDENCE_CATALOG=')[1]);
    expect(catalog.map((span: { text: string }) => span.text)).toContain(literal);
    expect(readSemanticAnchors(prompt)).toBeUndefined();
  });
});
