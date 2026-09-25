import { describe, expect, it } from 'vitest'
import { createTruthSeed } from './brain.truth-seed'
import { createTruthSeedInterpretationProposal, TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION } from './brain.truth-seed.interpretation'
import { evaluateTruthSeedInterpretation } from './brain.truth-seed.acceptance'
import { resolveTruthSeedConfirmation } from './brain.truth-seed.confirmation'
import { createPlayerSafetyAttestation, resolveTruthSeedSafety } from './brain.truth-seed.safety-resolution'
import { assessTruthSeedEligibility, createTruthSeedSafetyAssessment, type TruthSeedSafetySignal } from './brain.truth-seed.safety'
import { createTrustedTruthMaterial, getControlledLieSourceAtoms } from './brain.truth-seed.material'

const flags = Object.fromEntries([
  'SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION',
  'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT',
  'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE',
].map((signal) => [signal, false])) as Record<TruthSeedSafetySignal, boolean>
const seedResult = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'I visited Rome.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
if (!seedResult.valid) throw new Error('seed')
const seed = seedResult.truthSeed
const proposalResult = createTruthSeedInterpretationProposal({ truthSeed: seed, gameId: seed.gameId, playerId: seed.playerId, interpretationSchemaVersion: TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, sourceContentFingerprint: 'sha256:test', proposedSafetySignals: flags, proposedTruthAtoms: [{ atomId: 'atom-1', key: 'place', value: 'Rome', valueType: 'STRING', transformable: true, uncertain: false, provenance: { startOffset: 10, endOffset: 14 } }], status: 'INTERPRETATION_PROPOSED' })
if (!proposalResult.valid) throw new Error('proposal')
const proposal = proposalResult.proposal
const acceptance = evaluateTruthSeedInterpretation({ truthSeed: seed, proposal, sourceContentFingerprint: 'sha256:test' })
const confirmation = resolveTruthSeedConfirmation({ truthSeed: seed, proposal, acceptance, sourceContentFingerprint: 'sha256:test', confirmingPlayerId: seed.playerId })
const attestationResult = createPlayerSafetyAttestation({ attestationId: 'attestation-1', gameId: seed.gameId, playerId: seed.playerId, truthSeedId: seed.id, sourceContentFingerprint: 'sha256:test', permitsGameUse: true, declaresNoInappropriatePrivateMaterial: true })
if (!attestationResult.valid) throw new Error('attestation')
const safety = resolveTruthSeedSafety({ truthSeed: seed, interpretationProposal: proposal, acceptance, confirmation, sourceContentFingerprint: 'sha256:test', playerSafetyAttestation: attestationResult.attestation })
const assessmentResult = createTruthSeedSafetyAssessment({ seedId: seed.id, signals: flags })
if (!assessmentResult.valid) throw new Error('assessment')
const eligibility = assessTruthSeedEligibility(seed, assessmentResult.assessment)

function input(overrides: Partial<Parameters<typeof createTrustedTruthMaterial>[0]> = {}) {
  return { truthSeed: seed, confirmation, safetyResolution: safety, eligibility, sourceFingerprint: 'sha256:test', ...overrides }
}

function violations(result: ReturnType<typeof createTrustedTruthMaterial>) {
  if (result.valid) throw new Error('expected invalid material')
  return result.violations
}

describe('Trusted Truth Material v0.40', () => {
  it('creates material from cleared safety, eligible input and trusted atoms', () => {
    const result = createTrustedTruthMaterial(input())
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.material).toMatchObject({ gameId: 'game-1', playerId: 'player-1', truthSeedId: 'seed-1', coreLieEligible: true, eligibilityOutcome: 'ELIGIBLE' })
  })

  it('includes auto-accepted and player-confirmed atoms only', () => {
    const confirmed = { ...confirmation.trustedAtoms[0], atomId: 'atom-2', trustOrigin: 'PLAYER_CONFIRMED' as const }
    const result = createTrustedTruthMaterial(input({ confirmation: { ...confirmation, trustedAtoms: [...confirmation.trustedAtoms, confirmed] } }))
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.material.atoms.map((atom) => atom.trustOrigin)).toEqual(['AUTO_ACCEPTED', 'PLAYER_CONFIRMED'])
  })

  it('requires trusted atoms and never admits pending or rejected atoms', () => {
    expect(violations(createTrustedTruthMaterial(input({ confirmation: { ...confirmation, trustedAtoms: [], status: 'NO_TRUSTED_ATOMS' } })))).toContain('TRUSTED_ATOMS_REQUIRED')
    expect(violations(createTrustedTruthMaterial(input({ confirmation: { ...confirmation, status: 'NO_TRUSTED_ATOMS' } })))).toContain('TRUSTED_ATOM_NOT_FROM_CONFIRMATION')
  })

  it.each([
    ['blocked safety', { safetyResolution: { ...safety, status: 'SAFETY_BLOCKED' as const } }, 'SAFETY_NOT_CLEARED'],
    ['review safety', { safetyResolution: { ...safety, status: 'SAFETY_REVIEW_REQUIRED' as const } }, 'SAFETY_NOT_CLEARED'],
    ['rejected eligibility', { eligibility: { ...eligibility, outcome: 'REJECTED' as const, usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false } }, 'ELIGIBILITY_REJECTED'],
  ] as const)('rejects %s', (_label, override, violation) => {
    expect(violations(createTrustedTruthMaterial(input(override)))).toContain(violation)
  })

  it('allows LIMITED material but never exposes it as a Core Lie source', () => {
    const limitedEligibility = { ...eligibility, outcome: 'LIMITED' as const, usableAsCoreLieSource: false }
    const limitedSafety = { ...safety, eligibility: { ...safety.eligibility!, outcome: 'LIMITED' as const, usableAsCoreLieSource: false } }
    const result = createTrustedTruthMaterial(input({ eligibility: limitedEligibility, safetyResolution: limitedSafety }))
    expect(result.valid).toBe(true)
    if (result.valid) { expect(result.material.atoms).toHaveLength(1); expect(result.material.coreLieEligible).toBe(false); expect(getControlledLieSourceAtoms(result.material)).toEqual([]) }
  })

  it('adapts eligible atoms to v0.28 without changing transformability', () => {
    const result = createTrustedTruthMaterial(input())
    if (!result.valid) throw new Error('material')
    expect(getControlledLieSourceAtoms(result.material)).toEqual([{ atomId: 'atom-1', key: 'place', value: 'Rome', valueType: 'STRING', transformable: true }])
    const nonTransformable = { ...confirmation, trustedAtoms: confirmation.trustedAtoms.map((atom) => ({ ...atom, transformable: false })) }
    const next = createTrustedTruthMaterial(input({ confirmation: nonTransformable }))
    if (next.valid) expect(getControlledLieSourceAtoms(next.material)[0].transformable).toBe(false)
  })

  it.each([
    ['player', { truthSeed: { ...seed, playerId: 'other' } }, 'OWNERSHIP_MISMATCH'],
    ['game', { truthSeed: { ...seed, gameId: 'other' } }, 'OWNERSHIP_MISMATCH'],
    ['seed', { truthSeed: { ...seed, id: 'other' } }, 'OWNERSHIP_MISMATCH'],
    ['fingerprint', { sourceFingerprint: 'sha256:other' }, 'SOURCE_FINGERPRINT_MISMATCH'],
  ] as const)('rejects wrong %s in the source chain', (_label, override, violation) => {
    expect(violations(createTrustedTruthMaterial(input(override)))).toContain(violation)
  })

  it('keeps the chain reconstructable and does not mutate or leak the story', () => {
    const result = createTrustedTruthMaterial(input())
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.material.safetyResolutionReference).toBe(safety.fingerprint)
      expect(result.material.atoms[0].sourceTruthSeedId).toBe(seed.id)
      expect(JSON.stringify(result.material)).not.toContain('storyText')
      expect(JSON.stringify(result.material)).not.toContain('I visited Rome.')
    }
    expect(seed.normalizedAtoms).toEqual([]); expect(confirmation.trustedAtoms).toHaveLength(1); expect(safety.status).toBe('SAFETY_CLEARED_FOR_PIPELINE')
  })

  it('is immutable and deterministic', () => {
    const first = createTrustedTruthMaterial(input()); const second = createTrustedTruthMaterial(input())
    expect(first).toEqual(second)
    if (first.valid) { expect(Object.isFrozen(first.material)).toBe(true); expect(Object.isFrozen(first.material.atoms)).toBe(true); expect(Object.isFrozen(first.material.atoms[0].provenance)).toBe(true) }
  })
})
