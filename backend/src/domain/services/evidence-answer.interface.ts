/** Local prototype only: no provider adapter or application route is connected to these ports. */
export const EVIDENCE_ANSWER_VERSION = 'evidence-answer/v1' as const;
export const EVIDENCE_SUPPORT_VERSION = 'evidence-support/v1' as const;

export interface EvidenceSourceSnapshot {
  readonly id: string;
  readonly text: string;
  readonly sourceHash: string;
}

/** Offsets count UTF-16 code units in the exact snapshot, not tokens or UTF-8 bytes. */
export interface EvidenceSpan {
  readonly sourceId: string;
  readonly sourceHash: string;
  readonly start: number;
  readonly end: number;
}

export interface EvidenceProposalRequest {
  readonly version: typeof EVIDENCE_ANSWER_VERSION;
  readonly question: string;
  /** Source IDs are opaque aliases inside provider/verifier requests, original IDs in application input. */
  readonly sources: readonly EvidenceSourceSnapshot[];
}

export interface EvidenceSupportRequest {
  readonly version: typeof EVIDENCE_SUPPORT_VERSION;
  readonly proposalVersion: typeof EVIDENCE_ANSWER_VERSION;
  readonly requestDigest: string;
  readonly question: string;
  readonly sources: readonly EvidenceSourceSnapshot[];
  readonly evidence: readonly EvidenceSpan[];
  readonly answerEvidenceIndex: number;
}

/** Proposes source spans only. Free-form factual answers are deliberately outside this contract. */
export interface IEvidenceAnswerProvider {
  propose(request: EvidenceProposalRequest, signal?: AbortSignal): Promise<unknown>;
}

/**
 * Mandatory semantic decision, independently bound to the complete question/evidence request.
 * A test stub demonstrates fail-closed control flow; it does not validate real groundedness.
 */
export interface IAnswerSupportVerifier {
  verify(request: EvidenceSupportRequest, signal?: AbortSignal): Promise<unknown>;
}

export interface IEvidenceFingerprinter {
  fingerprint(value: string): string;
}

export interface AnswerFromEvidenceInput {
  readonly question: string;
  /** Source IDs are opaque aliases inside provider/verifier requests, original IDs in application input. */
  readonly sources: readonly EvidenceSourceSnapshot[];
}

export interface EvidenceCitation extends EvidenceSpan {
  readonly quote: string;
}

export type EvidenceAbstentionReason = 'no_sources' | 'insufficient_evidence' | 'ambiguous_evidence' |
  'out_of_scope' | 'not_supported' | 'uncertain';
export type EvidenceUnavailableReason = 'proposal_unavailable' | 'proposal_timeout' | 'invalid_proposal' |
  'verification_unavailable' | 'verification_timeout' | 'invalid_verification' | 'fingerprint_unavailable';

export type AnswerFromEvidenceOutput =
  | { readonly version: typeof EVIDENCE_ANSWER_VERSION; readonly decision: 'answer'; readonly answer: string;
      readonly citations: readonly EvidenceCitation[]; readonly requestDigest: string }
  | { readonly version: typeof EVIDENCE_ANSWER_VERSION; readonly decision: 'abstain'; readonly reason: EvidenceAbstentionReason }
  | { readonly version: typeof EVIDENCE_ANSWER_VERSION; readonly decision: 'unavailable'; readonly reason: EvidenceUnavailableReason };
