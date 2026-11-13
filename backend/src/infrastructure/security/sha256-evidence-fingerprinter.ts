import { createHash } from 'node:crypto';
import { IEvidenceFingerprinter } from '../../domain/services/evidence-answer.interface';

/** SHA-256 of exact UTF-8 text; callers validate Unicode before hashing source snapshots. */
export class Sha256EvidenceFingerprinter implements IEvidenceFingerprinter {
  fingerprint(value: string): string {
    return createHash('sha256').update(value, 'utf8').digest('hex');
  }
}
