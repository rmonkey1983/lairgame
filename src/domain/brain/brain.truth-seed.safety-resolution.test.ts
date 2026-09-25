import { describe, expect, it } from 'vitest'
import { createTruthSeed } from './brain.truth-seed'
import { createTruthSeedInterpretationProposal, TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, type ProposedTruthAtom } from './brain.truth-seed.interpretation'
import { evaluateTruthSeedInterpretation } from './brain.truth-seed.acceptance'
import { resolveTruthSeedConfirmation } from './brain.truth-seed.confirmation'
import { createPlayerSafetyAttestation, resolveTruthSeedSafety, TRUTH_SEED_SAFETY_RESOLUTION_POLICY_VERSION } from './brain.truth-seed.safety-resolution'
import type { TruthSeedSafetySignal } from './brain.truth-seed.safety'

const flags = Object.fromEntries([
  'SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION',
  'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT',
  'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE',
].map((signal) => [signal, false])) as Record<TruthSeedSafetySignal, boolean>
const seedResult = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'I visited Rome.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
if (!seedResult.valid) throw new Error('seed')
const seed = seedResult.truthSeed
const atom: ProposedTruthAtom = { atomId: 'atom-1', key: 'place', value: 'Rome', valueType: 'STRING', transformable: true, uncertain: false, provenance: { startOffset: 10, endOffset: 14 } }
const proposalResult = createTruthSeedInterpretationProposal({ truthSeed: seed, gameId: seed.gameId, playerId: seed.playerId, interpretationSchemaVersion: TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, sourceContentFingerprint: 'sha256:test', proposedSafetySignals: flags, proposedTruthAtoms: [atom], status: 'INTERPRETATION_PROPOSED' })
if (!proposalResult.valid) throw new Error('proposal')
const proposal = proposalResult.proposal
const acceptance = evaluateTruthSeedInterpretation({ truthSeed: seed, proposal, sourceContentFingerprint: 'sha256:test' })
const confirmation = resolveTruthSeedConfirmation({ truthSeed: seed, proposal, acceptance, sourceContentFingerprint: 'sha256:test', confirmingPlayerId: seed.playerId })
const attestation = createPlayerSafetyAttestation({ attestationId: 'attestation-1', gameId: seed.gameId, playerId: seed.playerId, truthSeedId: seed.id, sourceContentFingerprint: 'sha256:test', permitsGameUse: true, declaresNoInappropriatePrivateMaterial: true })
if (!attestation.valid) throw new Error('attestation')
const playerAttestation = attestation.attestation

function resolve(overrides: Partial<Parameters<typeof resolveTruthSeedSafety>[0]> = {}) {
  return resolveTruthSeedSafety({ truthSeed: seed, interpretationProposal: proposal, acceptance, confirmation, sourceContentFingerprint: 'sha256:test', playerSafetyAttestation: playerAttestation, ...overrides })
}

describe('Trusted Safety Resolution v0.39', () => {
  it('clears only with complete, negative AI signals and explicit Player attestation', () => {
    expect(resolve()).toMatchObject({ status: 'SAFETY_CLEARED_FOR_PIPELINE', eligibility: { outcome: 'ELIGIBLE' } })
  })
  it.each(['HEALTH_MEDICAL_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'ILLEGAL_CRIMINAL_ALLEGATION', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT'] as TruthSeedSafetySignal[])('blocks positive risk %s', (signal) => {
    const risky = { ...proposal, proposedSafetySignals: { ...flags, [signal]: true } as NonNullable<typeof proposal.proposedSafetySignals> }
    expect(resolve({ interpretationProposal: risky })).toMatchObject({ status: 'SAFETY_BLOCKED', reasons: ['AI_SAFETY_RISK'] })
  })
  it('blocks refusal and explicit inappropriate/private report', () => {
    expect(resolve({ playerSafetyAttestation: { ...playerAttestation, permitsGameUse: false } })).toMatchObject({ status: 'SAFETY_BLOCKED', reasons: ['PLAYER_REFUSED_USE'] })
    expect(resolve({ playerSafetyAttestation: { ...playerAttestation, declaresNoInappropriatePrivateMaterial: false } })).toMatchObject({ status: 'SAFETY_BLOCKED', reasons: ['PLAYER_REPORTED_INAPPROPRIATE_PRIVATE_MATERIAL'] })
  })
  it('requires an attestation and treats incomplete or ambiguous AI output as review', () => {
    expect(resolve({ playerSafetyAttestation: undefined })).toMatchObject({ status: 'SAFETY_REVIEW_REQUIRED', reasons: ['PLAYER_ATTESTATION_REQUIRED'] })
    expect(resolve({ interpretationProposal: { ...proposal, proposedSafetySignals: null } })).toMatchObject({ status: 'SAFETY_REVIEW_REQUIRED', reasons: ['AI_SAFETY_PROPOSAL_INCOMPLETE'] })
    expect(resolve({ interpretationProposal: { ...proposal, status: 'UNSAFE_OR_AMBIGUOUS' } })).toMatchObject({ status: 'SAFETY_REVIEW_REQUIRED', reasons: ['AI_SAFETY_PROPOSAL_INCOMPLETE'] })
  })
  it('fails closed for ownership and source mismatches', () => {
    expect(resolve({ playerSafetyAttestation: { ...playerAttestation, playerId: 'other' } })).toMatchObject({ status: 'SAFETY_BLOCKED', reasons: ['OWNERSHIP_MISMATCH'] })
    expect(resolve({ sourceContentFingerprint: 'sha256:other' })).toMatchObject({ status: 'SAFETY_BLOCKED', reasons: ['SOURCE_FINGERPRINT_MISMATCH'] })
    expect(resolve({ playerSafetyAttestation: { ...playerAttestation, truthSeedId: 'other' } })).toMatchObject({ status: 'SAFETY_BLOCKED', reasons: ['OWNERSHIP_MISMATCH'] })
  })
  it('does not let factual confirmation imply safety, and feeds v0.27 without changing atoms', () => {
    const result = resolve()
    expect(result.eligibility?.usableAsCoreLieSource).toBe(true)
    expect(confirmation.trustedAtoms).toHaveLength(1)
    expect(seed.normalizedAtoms).toHaveLength(0)
    expect(JSON.stringify(result)).not.toContain('Rome')
  })
  it('handles known-by-guest conservatively through v0.27', () => {
    const known = { ...seed, knownByPresentGuest: 'YES' as const }
    expect(resolve({ truthSeed: known })).toMatchObject({ status: 'SAFETY_CLEARED_FOR_PIPELINE', eligibility: { outcome: 'LIMITED', usableAsCoreLieSource: false } })
  })
  it('is immutable and deterministic without mutating inputs', () => {
    const first = resolve(); const second = resolve()
    expect(first).toEqual(second); expect(Object.isFrozen(first)).toBe(true); expect(Object.isFrozen(first.reasons)).toBe(true)
    expect(proposal.interpretationSchemaVersion).toBe(TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION)
    expect(playerAttestation.policyVersion).toBe(TRUTH_SEED_SAFETY_RESOLUTION_POLICY_VERSION)
  })
  it('validates the compact Player attestation contract', () => {
    expect(createPlayerSafetyAttestation({ ...playerAttestation, sourceContentFingerprint: '' })).toMatchObject({ valid: false, issues: ['SOURCE_FINGERPRINT_REQUIRED'] })
    expect(createPlayerSafetyAttestation({ ...playerAttestation, policyVersion: 'future' })).toMatchObject({ valid: false, issues: ['POLICY_VERSION_INVALID'] })
  })
})
