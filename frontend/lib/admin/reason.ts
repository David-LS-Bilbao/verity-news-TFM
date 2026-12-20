export const reasonNotice = 'El motivo quedará en el historial y será visible para otros administradores. Evita datos personales, contraseñas y claves.';
export const reasonWarning = 'Retira los datos personales o las credenciales antes de continuar.';

// Immediate feedback before preview. The servers enforce the full audit policy.
export function privateReason(value: string): boolean {
  const text = value.normalize('NFKC');
  if (text.length > 2000 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) return true;
  if (/(?:AIza[\w-]{30}|gh[pousr]_[\w-]{20}|github_pat_[\w-]{20}|sk-[\w-]{20}|(?:AKIA|ASIA)[A-Z0-9]{16})/.test(text)) return true;
  if (/\b[a-z][a-z0-9+.-]*:\/\/[^\s/]+@/i.test(text) || /\b(?:\d{8}|[XYZ]\d{7})[A-Z]\b/i.test(text)) return true;
  if (/(?:^|[^\d])(?:\+?34[ .-]?)?[6789](?:[ .-]?\d){8}(?!\d)/.test(text)) return true;
  return /[^\s@]+@[^\s@]+\.[^\s@]+|\b(?:bearer|basic)\s+\S|-----BEGIN [\w ]*PRIVATE KEY-----|\beyJ[\w-]+\.[\w-]+\.[\w-]+/i.test(text)
    || /(?:authorization|cookie|contrase[ñn]a|password|passwd|secret(?:o)?|clave|api[ _-]?key|token|private[ _-]?key)["']?\s*[:=]\s*\S/i.test(text);
}

export function visibleReason(value: string) {
  return privateReason(value) ? 'Motivo oculto por privacidad' : value;
}
