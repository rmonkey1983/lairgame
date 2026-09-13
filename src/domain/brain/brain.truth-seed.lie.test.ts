import { describe, expect, it } from 'vitest'
import { createTruthSeed, type TruthAtom } from './brain.truth-seed'
import { assessTruthSeedEligibility, createTruthSeedSafetyAssessment, type TruthSeedSafetySignal } from './brain.truth-seed.safety'
import { countChangedTruthAtoms, createControlledLieCandidate, serializeControlledLieCandidate, validateControlledLieTransformation } from './brain.truth-seed.lie'

const safeSignals = Object.fromEntries([
  'SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT',
  'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT',
  'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT',
  'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE',
].map((signal) => [signal, false])) as Record<TruthSeedSafetySignal, boolean>

const atom: TruthAtom = { atomId: 'atom-1', key: 'destination', value: 'London', valueType: 'STRING', transformable: true }

function sourceSeed(atomOverride: TruthAtom = atom) {
  const result = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'Una storia vera.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
  if (!result.valid) throw new Error('expected valid seed')
  return { ...result.truthSeed, normalizedAtoms: [atomOverride] }
}

function eligibility(seed = sourceSeed()) {
  const assessment = createTruthSeedSafetyAssessment({ seedId: seed.id, signals: safeSignals })
  if (!assessment.valid) throw new Error('expected valid assessment')
  return assessTruthSeedEligibility(seed, assessment.assessment)
}

describe('Controlled Lie Engine v0.28', () => {
  it('creates one deterministic DRAFT by replacing only the selected value', () => {
    const input = { truthSeed: sourceSeed(), eligibility: eligibility(), sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION' as const, replacementValue: 'Paris' } }
    const first = createControlledLieCandidate(input)
    const second = createControlledLieCandidate({ ...input, transformation: { ...input.transformation } })
    expect(first).toEqual(second)
    if (!first.valid) throw new Error('expected valid candidate')
    expect(first.candidate).toMatchObject({ gameId: 'game-1', sourceTruthSeedId: 'seed-1', sourcePlayerId: 'player-1', sourceAtomId: 'atom-1', transformationKind: 'VALUE_SUBSTITUTION', status: 'DRAFT' })
    expect(first.candidate.truthAtom).toEqual(atom)
    expect(first.candidate.falseAtom).toEqual({ ...atom, value: 'Paris' })
    expect(first.candidate).not.toHaveProperty('storyText')
    expect(first.candidate.fingerprint).toBe(first.candidate.id)
  })

  it.each(['POSSIBLY', 'YES'] as const)('rejects %s eligibility as Core Lie source', (knownByPresentGuest) => {
    const seed = sourceSeed()
    const limitedSeed = { ...seed, knownByPresentGuest }
    expect(createControlledLieCandidate({ truthSeed: limitedSeed, eligibility: eligibility(limitedSeed), sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } })).toMatchObject({ valid: false, violations: ['ELIGIBILITY_NOT_CORE_LIE_ELIGIBLE'] })
  })

  it('fails closed for declined, rejected, or missing eligibility', () => {
    const declined = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'DECLINED' })
    if (!declined.valid) throw new Error('expected valid seed')
    const rejected = createControlledLieCandidate({ truthSeed: sourceSeed(), eligibility: { ...eligibility(), outcome: 'REJECTED', usableAsCoreLieSource: false }, sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } })
    expect(rejected.valid).toBe(false)
    expect(createControlledLieCandidate({ truthSeed: { ...declined.truthSeed, normalizedAtoms: [atom] }, eligibility: undefined as never, sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } })).toMatchObject({ valid: false, violations: ['TRUTH_SEED_NOT_SUBMITTED', 'CURRENT_GAME_CONSENT_REQUIRED', 'ELIGIBILITY_REQUIRED'] })
  })

  it('requires an existing transformable atom and rejects unchanged values', () => {
    expect(createControlledLieCandidate({ truthSeed: sourceSeed(), eligibility: eligibility(), sourceAtomId: 'missing', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } })).toMatchObject({ valid: false, violations: ['SOURCE_ATOM_NOT_FOUND'] })
    expect(createControlledLieCandidate({ truthSeed: sourceSeed({ ...atom, transformable: false }), eligibility: eligibility(sourceSeed({ ...atom, transformable: false })), sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } })).toMatchObject({ valid: false, violations: ['SOURCE_ATOM_NOT_TRANSFORMABLE'] })
    expect(createControlledLieCandidate({ truthSeed: sourceSeed(), eligibility: eligibility(), sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'London' } })).toMatchObject({ valid: false, violations: ['REPLACEMENT_VALUE_UNCHANGED'] })
  })

  it('validates the supported transformation kinds structurally', () => {
    expect(createControlledLieCandidate({ truthSeed: sourceSeed({ atomId: 'number-1', key: 'age', value: 23, valueType: 'NUMBER', transformable: true }), eligibility: eligibility(sourceSeed({ atomId: 'number-1', key: 'age', value: 23, valueType: 'NUMBER', transformable: true })), sourceAtomId: 'number-1', transformation: { kind: 'NUMBER_CHANGE', replacementValue: 27 } }).valid).toBe(true)
    expect(createControlledLieCandidate({ truthSeed: sourceSeed({ atomId: 'bool-1', key: 'member', value: true, valueType: 'BOOLEAN', transformable: true }), eligibility: eligibility(sourceSeed({ atomId: 'bool-1', key: 'member', value: true, valueType: 'BOOLEAN', transformable: true })), sourceAtomId: 'bool-1', transformation: { kind: 'BOOLEAN_FLIP', replacementValue: false } }).valid).toBe(true)
    expect(createControlledLieCandidate({ truthSeed: sourceSeed(), eligibility: eligibility(), sourceAtomId: 'atom-1', transformation: { kind: 'NUMBER_CHANGE', replacementValue: 42 } as never })).toMatchObject({ valid: false, violations: ['REPLACEMENT_VALUE_INVALID', 'ATOM_VALUE_TYPE_CHANGED', 'TRANSFORMATION_KIND_MISMATCH'] })
  })

  it('preserves atom identity and enforces exactly one mutation', () => {
    expect(validateControlledLieTransformation(atom, { ...atom, key: 'city', value: 'Paris' })).toContain('ATOM_KEY_CHANGED')
    expect(validateControlledLieTransformation(atom, { ...atom, atomId: 'other', value: 'Paris' })).toContain('ATOM_IDENTITY_CHANGED')
    expect(countChangedTruthAtoms([atom, { ...atom, atomId: 'atom-2', key: 'age', value: 23, valueType: 'NUMBER' }], [{ ...atom, value: 'Paris' }, { ...atom, atomId: 'atom-2', key: 'age', value: 27, valueType: 'NUMBER' }])).toBe(2)
    expect(validateControlledLieTransformation(atom, { ...atom, value: 'Paris' })).not.toContain('EXACTLY_ONE_ATOM_MUTATION_REQUIRED')
  })

  it('returns immutable output and does not mutate the input', () => {
    const input = { truthSeed: sourceSeed(), eligibility: eligibility(), sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION' as const, replacementValue: 'Paris' } }
    const result = createControlledLieCandidate(input)
    if (!result.valid) throw new Error('expected valid candidate')
    const serialized = serializeControlledLieCandidate(result.candidate)
    expect(Object.isFrozen(serialized)).toBe(true)
    expect(Object.isFrozen(serialized.truthAtom)).toBe(true)
    expect(input.truthSeed.normalizedAtoms).toEqual([atom])
  })
})
