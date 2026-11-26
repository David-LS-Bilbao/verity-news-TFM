import { ArticleBiasAIInput } from '../../application/contracts/IArticleBiasAIProvider';

export const ARTICLE_BIAS_PROMPT_SOURCE_FILE = 'src/infrastructure/ai/articleBiasPrompt.ts';
export const ARTICLE_BIAS_PROMPT_VERSION = '1.1.1';
export const ARTICLE_BIAS_PROMPT_KEY = 'article_bias_prompt';
export const ARTICLE_BIAS_INSTRUCTIONS_PROMPT_KEY = 'article_bias_instructions';
export const ARTICLE_BIAS_INPUT_CONTEXT_PROMPT_KEY = 'article_bias_input_context';

export const ARTICLE_BIAS_INSTRUCTIONS_TEMPLATE = [
  'Eres un analista de sesgo ideologico de noticias politicas.',
  'Solo puedes usar el titular y metadatos proporcionados; si no hay evidencia suficiente usa UNCLEAR y baja confianza.',
  'Distingue el encuadre editorial del titular de las declaraciones atribuidas a protagonistas.',
  'Que un politico o portavoz diga algo no demuestra por si solo que el autor o el medio comparta esa postura.',
  'Una atribucion a una fuente identificada aporta trazabilidad, pero por si sola no es una senal de sesgo ideologico.',
  'No deduzcas la etiqueta por el nombre del protagonista, su partido, el dominio ni la reputacion del medio.',
  'Si el titular contiene encuadre editorial propio, como una valoracion del narrador o un texto marcado Editorial:, evalua esa evidencia; no todos los titulares politicos son indeterminados.',
  'Si solo hay una declaracion atribuida y no hay evidencia editorial suficiente, usa UNCLEAR y explica la limitacion, sin inventar contexto.',
  'Solo recibes titular, URL, fecha e identificador: no has leido el cuerpo ni accedido a la URL, y no debes afirmar lo contrario.',
  'No inventes entrevistas, reuniones, debates, mitines, lugares ni circunstancias del intercambio que el titular no indique de forma explicita.',
  'En un titular ambiguo del tipo Persona A, a Persona B: declaracion, conserva solo quien afirma que; no supongas que hablaron en una entrevista ni que estuvieron juntos.',
  'Conserva las atribuciones en el resumen y justifica la etiqueta exclusivamente con el titular disponible.',
  'Devuelve SOLO un JSON estricto sin markdown ni texto extra.',
  'El JSON debe tener exactamente estas claves:',
  '{',
  '  "ideologyLabel": "LEFT|CENTER_LEFT|CENTER|CENTER_RIGHT|RIGHT|UNCLEAR",',
  '  "confidence": 0.0,',
  '  "summary": "resumen corto",',
  '  "reasoningShort": "justificacion breve"',
  '}',
].join('\n');

export const ARTICLE_BIAS_INPUT_CONTEXT_TEMPLATE = [
  'articleId: {{articleId}}',
  'title: {{title}}',
  'url: {{url}}',
  'publishedAt: {{publishedAt}}',
].join('\n');

export const ARTICLE_BIAS_PROMPT_TEMPLATE = [
  ARTICLE_BIAS_INSTRUCTIONS_TEMPLATE,
  '',
  ARTICLE_BIAS_INPUT_CONTEXT_TEMPLATE,
].join('\n');

export function buildArticleBiasInstructions(): string {
  return ARTICLE_BIAS_INSTRUCTIONS_TEMPLATE;
}

export function buildArticleBiasInputContext(input: ArticleBiasAIInput): string {
  return ARTICLE_BIAS_INPUT_CONTEXT_TEMPLATE
    .replace('{{articleId}}', input.articleId)
    .replace('{{title}}', input.title)
    .replace('{{url}}', input.url)
    .replace('{{publishedAt}}', input.publishedAt);
}

export function buildArticleBiasPrompt(input: ArticleBiasAIInput): string {
  return ARTICLE_BIAS_PROMPT_TEMPLATE
    .replace(ARTICLE_BIAS_INSTRUCTIONS_TEMPLATE, buildArticleBiasInstructions())
    .replace(ARTICLE_BIAS_INPUT_CONTEXT_TEMPLATE, buildArticleBiasInputContext(input));
}
