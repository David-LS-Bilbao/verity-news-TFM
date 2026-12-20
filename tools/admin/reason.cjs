'use strict';

// Plain-text audit fields are visible to other authorized administrators.
// Bound work before normalizing. Never log the input or interpolate it into errors.
const sensitive = [
  /[^\s@]+@[^\s@]+\.[^\s@]+/u,
  /(?:^|[^\p{L}\d])(?:bearer|basic)\s+[^\s]+/iu,
  /(?:authorization|cookie|contrase[ñn]a|password|passwd|secret(?:o)?|clave|api[ _-]?key|(?:access|refresh|id)[ _-]?token|token|private[ _-]?key)["']?\s*[:=]\s*\S/iu,
  /-----BEGIN [\w ]*PRIVATE KEY-----/i,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+/,
  /(?:AIza[\w-]{30}|gh[pousr]_[\w-]{20}|github_pat_[\w-]{20}|sk-[\w-]{20}|(?:AKIA|ASIA)[A-Z0-9]{16})/,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/]+@/i,
  /(?:^|[^\d])(?:\+?34[ .-]?)?[6789](?:[ .-]?\d){8}(?!\d)/,
  /\b(?:\d{8}|[XYZ]\d{7})[A-Z]\b/i,
];

function isSafeReason(value) {
  if (typeof value !== 'string' || value.length > 500 || value !== value.trim() ||
      [...value].length < 10 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) return false;
  const normalized = value.normalize('NFKC');
  return !sensitive.some(pattern => pattern.test(normalized));
}

// Keep the original record intact, including its hash, even for historical rows.
function visibleReason(value) {
  return isSafeReason(value) ? value : 'Motivo oculto por privacidad';
}
module.exports = { isSafeReason, visibleReason };
