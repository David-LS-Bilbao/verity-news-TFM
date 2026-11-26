const AUDIOVISUAL = /\b(?:videos?|clips?|metraje|grabacion(?:es)?|filmacion(?:es)?|secuencia|audios?|fotos?|fotografias?|imagen(?:es)?|material audiovisual)\b/u;
const AUTHENTICITY = /\b(?:autentic(?:o|a|os|as|idad)|trucad[oa]s?|manipulad[oa]s?|editad[oa]s?|deepfakes?|cgi|montaje(?:s)? digital(?:es)?|edicion digital|prueba del algodon|(?:es|son|era|eran) real(?:es)?|sin trampa ni carton)\b/u;
const TECHNICAL_FINDING = /\b(?:(?:no|tampoco)\s+(?:(?:se (?:uso|utilizo|aplico|detecto|detectaron)|hay|hubo)\s+)?|sin\s+)(?:(?:ningun[oa]?|signos de)\s+)?(?:control remot[oa]|edicion digital|montaje|trucos?|cortes|reintentos|fallos)\b|\bse (?:uso|utilizo|aplico|detecto)\s+(?:(?:el|un)\s+)?(?:control remoto|montaje digital|cgi)\b/u;
const OWN_INSPECTION = /\b(?:hemos\s+(?:visto|analizado|inspeccionado|comprobado|verificado)|(?:observamos|comprobamos|verificamos|confirmamos|inspeccionamos)|(?:el|este) analisis\s+(?:ha\s+)?(?:confirma|verifica|comprobado|comprobo|verificado|inspeccionado|inspecciono|ha visto))\b/u;
const REPORTED = /^(?:(?:segun|de acuerdo con) (?!el video\b|la grabacion\b|las imagenes\b|el audio\b|nuestro\b|el analisis\b)[^,;.!?]{1,100},|(?:el|la)\s+(?:autor(?:a)?|narrador(?:a)?|articulo|texto|periodista|cronica|entrevistad[oa]|comentarista|publicacion)(?:\s+(?:de la nota|del articulo))?\s+(?:sostiene|afirma|argumenta|defiende|explica|considera|describe|reporta|indica|relata|presenta|califica|advierte|atribuye)\b)/u;
const UNCERTAIN = /^(?:(?:el|este) analisis\s+(?:no\s+(?:ha\s+)?(?:visto|verifica|verificado|inspeccionado)|solo\s+(?:cuenta|dispone|examina|analiza))|no\s+(?:esta claro|es posible|se\s+(?:ha\s+)?(?:puede|pudo|podido|verificado|comprobado|visto|examinado))\b|(?:la autenticidad|el material audiovisual)\s+(?:no se ha verificado|requiere comprobacion)\b)/u;

const SCOPE_NOTICE = 'Este análisis se basa en el texto. La autenticidad del material audiovisual requiere una comprobación aparte.';
const OMITTED_NOTICE = 'Se omitieron afirmaciones audiovisuales sin atribución o fuera del alcance del análisis.';

interface ProposedAnalysis {
  summary: string;
  claims: string[];
  known?: string[];
  reliabilityComment?: string;
  explanation?: string;
  reasoning?: string;
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?;])\s+/u).filter(sentence => sentence.trim());
}

/**
 * Keep clearly reported assessments and scope limits. Detect a bounded set of
 * authenticity and inspection cues. An attribution is a source marker, not
 * proof that the report or the audiovisual material has been verified.
 */
export function constrainAudiovisualAnalysis(sourceText: string, proposed: ProposedAnalysis) {
  const sourceDiscussesAuthenticity = sentences(sourceText).some(sentence => {
    const text = fold(sentence);
    return AUDIOVISUAL.test(text) && (AUTHENTICITY.test(text) || TECHNICAL_FINDING.test(text));
  });
  let relevant = sourceDiscussesAuthenticity;
  let omitted = false;

  function keep(sentence: string): boolean {
    const text = fold(sentence);
    const mentionsMedia = AUDIOVISUAL.test(text);
    const assessment = ((mentionsMedia || sourceDiscussesAuthenticity) &&
      (AUTHENTICITY.test(text) || TECHNICAL_FINDING.test(text))) ||
      (mentionsMedia && OWN_INSPECTION.test(text));
    if (!assessment) return true;
    relevant = true;
    if (UNCERTAIN.test(text) || (!OWN_INSPECTION.test(text) && REPORTED.test(text))) return true;
    omitted = true;
    return false;
  }

  function pruneProse(text: string): string {
    const parts = sentences(text);
    const retained = parts.filter(keep);
    return retained.length === parts.length ? text : retained.join(' ');
  }

  function pruneItems(items: string[]): string[] {
    return items.filter(item => {
      const parts = sentences(item);
      const retained = parts.filter(keep);
      return retained.length === parts.length;
    });
  }

  const summary = pruneProse(proposed.summary);
  const claims = pruneItems(proposed.claims);
  const known = proposed.known && pruneItems(proposed.known);
  const reliabilityComment = proposed.reliabilityComment && pruneProse(proposed.reliabilityComment);
  const explanation = proposed.explanation && pruneProse(proposed.explanation);
  const reasoning = proposed.reasoning && pruneProse(proposed.reasoning);

  return {
    summary: summary || 'El análisis se limita a la información disponible en el texto.',
    claims,
    known,
    reliabilityComment: reliabilityComment || undefined,
    explanation: explanation || undefined,
    reasoning: reasoning || undefined,
    omitted,
    notice: relevant ? SCOPE_NOTICE + (omitted ? ' ' + OMITTED_NOTICE : '') : undefined,
  };
}
