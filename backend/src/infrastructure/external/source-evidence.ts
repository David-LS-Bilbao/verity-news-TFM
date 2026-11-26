import { createHash } from 'node:crypto';

export const SOURCE_EVIDENCE_PROTOCOL = 'source-spans-v1';
export const SOURCE_EVIDENCE_CATALOG_VERSION = 'sentence-clause-v3';

/** Offsets use JavaScript UTF-16 code units; end is exclusive. */
export interface EvidenceSpan {
  id: string;
  start: number;
  end: number;
  text: string;
}

const MAX_QUOTE_WORDS = 24;
const SENTENCE_BOUNDARY = /[.!?…]+[\p{Pe}\p{Pf}"']*(?=\s|$)|[\r\n\u2028\u2029]+|$/gu;
const CLAUSE_BOUNDARY = /[,;:][\p{Pe}\p{Pf}"']*(?=\s|$)|[–—]|(?<=\s)-(?=\s)|$/gu;
const EDITORIAL_METADATA = /^\/\s+|(?:^|[,;:–—]\s*)(?:(?:foto(?:graf[ií]a)?|cr[eé]ditos?)\s*:|noticias\s+relacionadas\b(?!\s+con\b))/iu;
// These relative openings need an antecedent unless a result formula is the subject of its own predicate.
const ANAPHORIC_RELATIVE = /^(?:(?:(?:a|con|de|en|para|por|sobre)\s+)?(?:(?:el|la|lo)\s+cual|(?:los|las)\s+cuales)|(?:al|del)\s+cual|cuy(?:o|a|os|as))\b/iu;
const RESULT_RELATIVE = /^lo\s+que\s+(?:(?:le|les|me|nos|os|se|te)\s+){0,2}(?:permiti[óo]|permitieron|permiten?|permitían?|permitirán?|permitirían?|provocó|supuso|hizo\s+que)(?=[\s\p{P}]|$)/iu;
const COPULAR_PREDICATE = /(?<!\b(?:e|ni|o|que|u|y)\s+)\b(?:es|era|eran|fue|fueron|será|serán|sería|serían|ha\s+sido)(?=\s)/iu;
// Common Spanish function words whose position at a proposed cut calls for more context.
const PENDING_END_WORDS = new Set([
  'a', 'al', 'ante', 'bajo', 'cabe', 'con', 'contra', 'de', 'del', 'desde', 'durante',
  'en', 'entre', 'hacia', 'hasta', 'mediante', 'para', 'por', 'según', 'sin', 'so',
  'sobre', 'tras', 'versus', 'vía',
  'el', 'la', 'las', 'lo', 'los', 'un', 'una', 'unas', 'unos',
  'aunque', 'como', 'cuando', 'e', 'mas', 'mientras', 'ni', 'o', 'pero', 'porque',
  'pues', 'que', 'si', 'sino', 'u', 'y',
]);

function withinWordLimit(text: string): boolean {
  return (text.match(/\S+/gu)?.length ?? 0) <= MAX_QUOTE_WORDS;
}

function hasUsableEnd(text: string): boolean {
  const lastWord = /(?:^|[\s\p{P}\p{S}])([\p{L}\p{M}\p{N}]+)[\s\p{P}\p{S}]*$/u.exec(text)?.[1];
  return lastWord !== undefined && !PENDING_END_WORDS.has(lastWord.normalize('NFC').toLowerCase());
}

function startsDependentRelative(text: string): boolean {
  const opening = text.trimStart().replace(/^(?:[\p{Pi}\p{Ps}"'–—]\s*)+/u, '').normalize('NFC');
  if (ANAPHORIC_RELATIVE.test(opening)) return true;

  const result = RESULT_RELATIVE.exec(opening);
  return result !== null && !COPULAR_PREDICATE.test(opening.slice(result[0].length));
}

function hasUsableOpening(text: string): boolean {
  const opening = text.trimStart().replace(/^(?:[\p{Pi}\p{Ps}"'–—]\s*)+/u, '').normalize('NFC');
  return !EDITORIAL_METADATA.test(opening) && !startsDependentRelative(text);
}

export function hasUsableQuoteContext(text: string): boolean {
  return hasUsableOpening(text) && hasUsableEnd(text);
}

function* quoteRanges(sentence: string): Iterable<[start: number, end: number]> {
  if (!hasUsableOpening(sentence)) return;

  if (withinWordLimit(sentence)) {
    if (hasUsableEnd(sentence)) yield [0, sentence.length];
    return;
  }

  let groupStart = 0;
  let clauseStart = 0;
  let partStart = 0;
  let previousIndependentStart = 0;
  for (const boundary of sentence.matchAll(CLAUSE_BOUNDARY)) {
    const end = boundary.index + boundary[0].length;
    // A dash between digits belongs to the numeric range.
    if (/\d/u.test(sentence[boundary.index - 1] ?? '') && /\d/u.test(sentence[end] ?? '')) continue;
    const part = sentence.slice(partStart, end);
    partStart = end;
    // A pending last word keeps the next part in the same clause.
    if (!hasUsableEnd(part)) continue;

    const clause = sentence.slice(clauseStart, end);
    const needsAntecedent = startsDependentRelative(clause);
    if (needsAntecedent && groupStart === clauseStart) {
      groupStart = end;
    } else if (!withinWordLimit(sentence.slice(groupStart, end))) {
      // Move the cut back if the preceding clause and its relative fit together.
      if (needsAntecedent && groupStart < previousIndependentStart &&
          withinWordLimit(sentence.slice(previousIndependentStart, end))) {
        yield [groupStart, previousIndependentStart];
        groupStart = previousIndependentStart;
      } else {
        if (groupStart < clauseStart) yield [groupStart, clauseStart];
        groupStart = !needsAntecedent && withinWordLimit(clause) ? clauseStart : end;
      }
    }
    if (!needsAntecedent) previousIndependentStart = clauseStart;
    clauseStart = end;
  }
  if (groupStart < clauseStart) yield [groupStart, clauseStart];
}

/**
 * Catalog literal sentences and lines, or groups of adjacent clauses when the
 * full unit exceeds the word limit. Skip editorial labels and relative starts
 * without a usable antecedent. The boundaries are punctuation heuristics.
 */
export function buildEvidenceCatalog(evidenceText: string): EvidenceSpan[] {
  const fingerprint = createHash('sha256').update(evidenceText).digest('hex').slice(0, 20);
  const spans: EvidenceSpan[] = [];
  let sentenceStart = 0;
  for (const boundary of evidenceText.matchAll(SENTENCE_BOUNDARY)) {
    const sentenceEnd = boundary.index + boundary[0].length;
    const sentence = evidenceText.slice(sentenceStart, sentenceEnd);
    for (const [rangeStart, rangeEnd] of quoteRanges(sentence)) {
      const raw = sentence.slice(rangeStart, rangeEnd);
      const trimmedStart = raw.trimStart();
      const start = sentenceStart + rangeStart + raw.length - trimmedStart.length;
      const text = trimmedStart.trimEnd();
      const end = start + text.length;
      spans.push({ id: `s_${fingerprint}_${start}_${end}`, start, end, text });
    }
    sentenceStart = sentenceEnd;
  }
  return spans;
}

type RecordValue = Record<string, unknown>;
const own = (value: RecordValue, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);
const record = (value: unknown): value is RecordValue => value !== null && typeof value === 'object' && !Array.isArray(value);
const textKey = (value: string): string => value.normalize('NFC').replace(/\s+/gu, ' ').trim();

export interface StructuredEvidenceResolution {
  payload: RecordValue;
  used: boolean;
  rejected: boolean;
}

/**
 * Structured fields are authoritative, including empty and malformed ones.
 * Legacy literal strings are never used to repair an invalid structured claim.
 * This guarantees literal reconstruction, not the semantic relevance of a span.
 */
export function resolveStructuredEvidence(
  payload: RecordValue,
  evidenceText: string,
  maxBiasIndicators: number
): StructuredEvidenceResolution {
  if (!record(payload)) return { payload: {}, used: false, rejected: false };
  if (!Number.isInteger(maxBiasIndicators) || maxBiasIndicators < 1 || maxBiasIndicators > 8) {
    throw new RangeError('maxBiasIndicators must be an integer from 1 to 8');
  }
  const deep = record(payload.deep) ? payload.deep : undefined;
  const sections = deep && record(deep.sections) ? deep.sections : undefined;
  const used = own(payload, 'evidenceProtocol') || own(payload, 'biasEvidence') ||
    Boolean(sections && own(sections, 'quoteEvidenceIds'));
  if (!used) return { payload, used: false, rejected: false };

  const resolved: RecordValue = { ...payload, biasIndicators: [] };
  delete resolved.evidenceProtocol;
  delete resolved.biasEvidence;
  let outputSections: RecordValue | undefined;
  if (own(payload, 'deep')) {
    outputSections = { ...sections, quotes: [] };
    delete outputSections.quoteEvidenceIds;
    resolved.deep = { ...deep, sections: outputSections };
  }
  let rejected = !own(payload, 'evidenceProtocol') || payload.evidenceProtocol !== SOURCE_EVIDENCE_PROTOCOL;
  // A mismatched/missing protocol cannot make any ID authoritative.
  if (rejected) return { payload: resolved, used: true, rejected: true };

  const byId = new Map(buildEvidenceCatalog(evidenceText).map(span => [span.id, span]));
  const indicators: string[] = [];
  const seenIndicators = new Set<string>();
  if (!Array.isArray(payload.biasEvidence)) {
    rejected = true;
  } else {
    if (payload.biasEvidence.length > maxBiasIndicators) rejected = true;
    for (const item of payload.biasEvidence.slice(0, maxBiasIndicators)) {
      if (!record(item) || Object.keys(item).length !== 2 || !own(item, 'evidenceId') || !own(item, 'explanation') ||
          typeof item.evidenceId !== 'string' || typeof item.explanation !== 'string') {
        rejected = true;
        continue;
      }
      const span = byId.get(item.evidenceId);
      const explanation = item.explanation.trim();
      if (!span || !explanation || explanation.length > 280 ||
          /[\x00-\x1f\x7f\x22«»“”‘’]/u.test(item.explanation)) {
        rejected = true;
        continue;
      }
      const key = textKey(span.text);
      if (seenIndicators.has(key)) {
        rejected = true;
        continue;
      }
      seenIndicators.add(key);
      indicators.push(`${explanation}: «${span.text}»`);
    }
  }
  resolved.biasIndicators = indicators;

  if (outputSections) {
    const quotes: string[] = [];
    const seenQuotes = new Set<string>();
    if (!sections || !Array.isArray(sections.quoteEvidenceIds)) {
      rejected = true;
    } else {
      if (sections.quoteEvidenceIds.length > 4) rejected = true;
      for (const id of sections.quoteEvidenceIds.slice(0, 4)) {
        const span = typeof id === 'string' ? byId.get(id) : undefined;
        if (!span || seenQuotes.has(textKey(span.text))) {
          rejected = true;
          continue;
        }
        seenQuotes.add(textKey(span.text));
        quotes.push(span.text);
      }
    }
    outputSections.quotes = quotes;
  }
  return { payload: resolved, used: true, rejected };
}
