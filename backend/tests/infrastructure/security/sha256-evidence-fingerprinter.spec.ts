import { describe, expect, it } from 'vitest';
import { Sha256EvidenceFingerprinter } from '../../../src/infrastructure/security/sha256-evidence-fingerprinter';

describe('Sha256EvidenceFingerprinter', () => {
  const hasher = new Sha256EvidenceFingerprinter();
  it('matches the SHA-256 standard vector for abc', () => {
    expect(hasher.fingerprint('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('retains exact whitespace and Unicode distinctions', () => {
    expect(hasher.fingerprint('text')).not.toBe(hasher.fingerprint('text '));
    expect(hasher.fingerprint('e\u0301')).not.toBe(hasher.fingerprint('\u00e9'));
    expect(hasher.fingerprint('')).toMatch(/^[0-9a-f]{64}$/);
  });
});
