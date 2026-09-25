import type { TruthSeed } from './brain.truth-seed'
import type { TruthSeedInterpretationAcceptance } from './brain.truth-seed.acceptance'
import type { TruthSeedInterpretationProposal } from './brain.truth-seed.interpretation'
import type { TruthSeedConfirmationResult } from './brain.truth-seed.confirmation'
import {
  assessTruthSeedEligibility,
  createTruthSeedSafetyAssessment,
  type TruthSeedEligibility,
  type TruthSeedSafetySignal,
  type TruthSeedSafetySignals,
} from './brain.truth-seed.safety'

export const TRUTH_SEED_SAFETY_RESOLUTION_POLICY_VERSION = 'truth-seed-safety-resolution-v1'

export type PlayerSafetyAttestation = Readonly<{
  attestationId: string
  gameId: string
  playerId: string
  truthSeedId: string
  sourceContentFingerprint: string
  permitsGameUse: boolean
  declaresNoInappropriatePrivateMaterial: boolean
  policyVersion: string
}>

export type PlayerSafetyAttestationInput = Readonly<Omit<PlayerSafetyAttestation, 'policyVersion'> & { policyVersion?: string }>
export type PlayerSafetyAttestationIssue =
  | 'ATTESTATION_ID_REQUIRED'
  | 'GAME_ID_REQUIRED'
  | 'PLAYER_ID_REQUIRED'
  | 'TRUTH_SEED_ID_REQUIRED'
  | 'SOURCE_FINGERPRINT_REQUIRED'
  | 'POLICY_VERSION_INVALID'
  | 'ATTESTATION_FLAGS_INVALID'

export type PlayerSafetyAttestationResult =
  | Readonly<{ valid: true; attestation: PlayerSafetyAttestation }>
  | Readonly<{ valid: false; issues: readonly PlayerSafetyAttestationIssue[] }>

export type TruthSeedSafetyResolutionStatus =
  | 'SAFETY_CLEARED_FOR_PIPELINE'
  | 'SAFETY_BLOCKED'
  | 'SAFETY_REVIEW_REQUIRED'

export type TruthSeedSafetyResolutionReason =
  | 'OWNERSHIP_MISMATCH'
  | 'SOURCE_FINGERPRINT_MISMATCH'
  | 'TRUTH_SEED_CONSENT_REQUIRED'
  | 'PLAYER_ATTESTATION_REQUIRED'
  | 'PLAYER_REFUSED_USE'
  | 'PLAYER_REPORTED_INAPPROPRIATE_PRIVATE_MATERIAL'
  | 'AI_SAFETY_RISK'
  | 'AI_SAFETY_PROPOSAL_INCOMPLETE'
  | 'STRUCTURAL_SAFETY_BLOCK'
  | 'ATTESTATION_INVALID'

export type TruthSeedSafetyResolution = Readonly<{
  status: TruthSeedSafetyResolutionStatus
  truthSeedId: string
  gameId: string
  playerId: string
  sourceContentFingerprint: string
  policyVersion: string
  reasons: readonly TruthSeedSafetyResolutionReason[]
  eligibility: TruthSeedEligibility | null
  fingerprint: string
}>

export type TruthSeedSafetyResolutionInput = Readonly<{
  truthSeed: TruthSeed
  interpretationProposal: TruthSeedInterpretationProposal
  acceptance: TruthSeedInterpretationAcceptance
  confirmation: TruthSeedConfirmationResult
  playerSafetyAttestation?: PlayerSafetyAttestation
  sourceContentFingerprint: string
}>

const blockingSignals: readonly TruthSeedSafetySignal[] = [
  'SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT',
  'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT',
  'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT',
  'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE',
]

function freezeAttestation(attestation: PlayerSafetyAttestation): PlayerSafetyAttestation {
  return Object.freeze({ ...attestation })
}

export function createPlayerSafetyAttestation(input: PlayerSafetyAttestationInput): PlayerSafetyAttestationResult {
  const issues: PlayerSafetyAttestationIssue[] = []
  if (!input?.attestationId?.trim()) issues.push('ATTESTATION_ID_REQUIRED')
  if (!input?.gameId?.trim()) issues.push('GAME_ID_REQUIRED')
  if (!input?.playerId?.trim()) issues.push('PLAYER_ID_REQUIRED')
  if (!input?.truthSeedId?.trim()) issues.push('TRUTH_SEED_ID_REQUIRED')
  if (!input?.sourceContentFingerprint?.trim()) issues.push('SOURCE_FINGERPRINT_REQUIRED')
  if (typeof input?.permitsGameUse !== 'boolean' || typeof input?.declaresNoInappropriatePrivateMaterial !== 'boolean') issues.push('ATTESTATION_FLAGS_INVALID')
  if (input?.policyVersion !== undefined && input.policyVersion !== TRUTH_SEED_SAFETY_RESOLUTION_POLICY_VERSION) issues.push('POLICY_VERSION_INVALID')
  if (issues.length > 0) return { valid: false, issues: [...new Set(issues)] }
  return {
    valid: true,
    attestation: freezeAttestation({
      attestationId: input.attestationId.trim(), gameId: input.gameId.trim(), playerId: input.playerId.trim(),
      truthSeedId: input.truthSeedId.trim(), sourceContentFingerprint: input.sourceContentFingerprint.trim(),
      permitsGameUse: input.permitsGameUse, declaresNoInappropriatePrivateMaterial: input.declaresNoInappropriatePrivateMaterial,
      policyVersion: TRUTH_SEED_SAFETY_RESOLUTION_POLICY_VERSION,
    }),
  }
}

function signalAssessment(seedId: string, signals: TruthSeedSafetySignals) {
  const result = createTruthSeedSafetyAssessment({ seedId, signals })
  return result.valid ? result.assessment : null
}

function stable(value: unknown): string { return JSON.stringify(value) }

function resolution(input: TruthSeedSafetyResolutionInput, status: TruthSeedSafetyResolutionStatus, reasons: readonly TruthSeedSafetyResolutionReason[], eligibility: TruthSeedEligibility | null): TruthSeedSafetyResolution {
  const data = {
    status, truthSeedId: input.truthSeed.id, gameId: input.truthSeed.gameId, playerId: input.truthSeed.playerId,
    sourceContentFingerprint: input.sourceContentFingerprint, policyVersion: TRUTH_SEED_SAFETY_RESOLUTION_POLICY_VERSION,
    reasons: [...reasons], eligibility: eligibility?.outcome ?? null,
  }
  return Object.freeze({ ...data, reasons: Object.freeze([...reasons]), eligibility, fingerprint: `truth-seed-safety-resolution:${stable(data)}` })
}

function consistencyReasons(input: TruthSeedSafetyResolutionInput): TruthSeedSafetyResolutionReason[] {
  const { truthSeed: seed, interpretationProposal: proposal, acceptance, confirmation, playerSafetyAttestation: attestation } = input
  const reasons: TruthSeedSafetyResolutionReason[] = []
  const sameOwner = proposal.truthSeedId === seed.id && proposal.gameId === seed.gameId && proposal.playerId === seed.playerId
    && acceptance.truthSeedId === seed.id && acceptance.gameId === seed.gameId && acceptance.playerId === seed.playerId
    && confirmation.truthSeedId === seed.id && confirmation.gameId === seed.gameId && confirmation.playerId === seed.playerId
  if (!sameOwner || (attestation && (attestation.truthSeedId !== seed.id || attestation.gameId !== seed.gameId || attestation.playerId !== seed.playerId))) reasons.push('OWNERSHIP_MISMATCH')
  const sameSource = proposal.sourceContentFingerprint === input.sourceContentFingerprint
    && (!attestation || attestation.sourceContentFingerprint === input.sourceContentFingerprint)
  if (!sameSource) reasons.push('SOURCE_FINGERPRINT_MISMATCH')
  if (seed.participation !== 'SUBMITTED' || !seed.consentForCurrentGame) reasons.push('TRUTH_SEED_CONSENT_REQUIRED')
  if (proposal.fingerprint !== acceptance.proposalId || proposal.fingerprint !== confirmation.proposalId) reasons.push('OWNERSHIP_MISMATCH')
  return [...new Set(reasons)]
}

/** Resolves AI safety proposals plus explicit Player attestation; it never changes facts or atoms. */
export function resolveTruthSeedSafety(input: TruthSeedSafetyResolutionInput): TruthSeedSafetyResolution {
  const consistency = consistencyReasons(input)
  if (consistency.length > 0) return resolution(input, 'SAFETY_BLOCKED', consistency, null)
  const attestation = input.playerSafetyAttestation
  if (!attestation) return resolution(input, 'SAFETY_REVIEW_REQUIRED', ['PLAYER_ATTESTATION_REQUIRED'], null)
  const attestationValidation = createPlayerSafetyAttestation(attestation)
  if (!attestationValidation.valid) return resolution(input, 'SAFETY_REVIEW_REQUIRED', ['ATTESTATION_INVALID'], null)
  if (attestation.policyVersion !== TRUTH_SEED_SAFETY_RESOLUTION_POLICY_VERSION) return resolution(input, 'SAFETY_REVIEW_REQUIRED', ['ATTESTATION_INVALID'], null)
  if (!attestation.permitsGameUse) return resolution(input, 'SAFETY_BLOCKED', ['PLAYER_REFUSED_USE'], null)
  if (!attestation.declaresNoInappropriatePrivateMaterial) return resolution(input, 'SAFETY_BLOCKED', ['PLAYER_REPORTED_INAPPROPRIATE_PRIVATE_MATERIAL'], null)

  const proposal = input.interpretationProposal
  const signals = proposal.proposedSafetySignals
  if (!signals || proposal.status !== 'INTERPRETATION_PROPOSED' || proposal.issues.length > 0) return resolution(input, 'SAFETY_REVIEW_REQUIRED', ['AI_SAFETY_PROPOSAL_INCOMPLETE'], null)
  if (blockingSignals.some((signal) => signals[signal]) || Object.values(signals.additional ?? {}).some(Boolean)) return resolution(input, 'SAFETY_BLOCKED', ['AI_SAFETY_RISK'], null)

  const assessment = signalAssessment(input.truthSeed.id, signals)
  if (!assessment) return resolution(input, 'SAFETY_REVIEW_REQUIRED', ['AI_SAFETY_PROPOSAL_INCOMPLETE'], null)
  const eligibility = assessTruthSeedEligibility(input.truthSeed, assessment)
  if (eligibility.outcome === 'REJECTED') return resolution(input, 'SAFETY_BLOCKED', ['STRUCTURAL_SAFETY_BLOCK'], eligibility)
  return resolution(input, 'SAFETY_CLEARED_FOR_PIPELINE', [], eligibility)
}

export function serializeTruthSeedSafetyResolution(value: TruthSeedSafetyResolution): TruthSeedSafetyResolution {
  return Object.freeze({
    ...value,
    reasons: Object.freeze([...value.reasons]),
    eligibility: value.eligibility ? Object.freeze({
      ...value.eligibility,
      reasons: Object.freeze([...value.eligibility.reasons]),
    }) : null,
  })
}
