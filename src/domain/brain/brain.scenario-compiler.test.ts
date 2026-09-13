import { describe, expect, it } from 'vitest'
import { createTruthSeed, type TruthAtom } from './brain.truth-seed'
import { assessTruthSeedEligibility, createTruthSeedSafetyAssessment, type TruthSeedSafetySignal } from './brain.truth-seed.safety'
import { createControlledLieCandidate, type ControlledLieCandidate } from './brain.truth-seed.lie'
import { compilePreGameScenario, serializePreGameScenarioDraft, type ScenarioLieSlot, type ScenarioSkeletonReference } from './brain.scenario-compiler'

const signals = Object.fromEntries([
  'SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE',
].map((key) => [key, false])) as Record<TruthSeedSafetySignal, boolean>
const atom: TruthAtom = { atomId: 'atom-1', key: 'destination', value: 'London', valueType: 'STRING', transformable: true }
const base: ScenarioSkeletonReference = { id: 'skeleton-1', scenarioId: 'scenario-1', scenarioVersionId: 'version-1', gameId: 'game-1', contentFingerprint: 'base-fp', immutable: true }
const slot: ScenarioLieSlot = { slotId: 'lie-slot-1', scenarioVersionId: 'version-1', acceptedAtomKeys: ['destination'], acceptedValueTypes: ['STRING'], allowedTransformationKinds: ['VALUE_SUBSTITUTION'], subjectPolicy: 'SOURCE_PLAYER_MUST_BE_LIAR' }

function candidate(overrides: Partial<ControlledLieCandidate> = {}): ControlledLieCandidate {
  const seedResult = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'Raw story must stay out.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
  if (!seedResult.valid) throw new Error('expected seed')
  const seed = { ...seedResult.truthSeed, normalizedAtoms: [atom] }
  const assessment = createTruthSeedSafetyAssessment({ seedId: seed.id, signals })
  if (!assessment.valid) throw new Error('expected assessment')
  const eligibility = assessTruthSeedEligibility(seed, assessment.assessment)
  const result = createControlledLieCandidate({ truthSeed: seed, eligibility, sourceAtomId: atom.atomId, transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } })
  if (!result.valid) throw new Error('expected candidate')
  return { ...result.candidate, ...overrides }
}

function input(candidateOverride?: ControlledLieCandidate, slotOverride: ScenarioLieSlot = slot) {
  return { baseScenario: base, controlledLieCandidates: [candidateOverride ?? candidate()], lieSlot: slotOverride }
}

describe('Pre-Game Scenario Compiler v0.29', () => {
  it('compiles one compatible candidate into a deterministic draft without raw story', () => {
    const first = compilePreGameScenario(input())
    const second = compilePreGameScenario(input())
    expect(first).toEqual(second)
    if (!first.valid) throw new Error('expected draft')
    expect(first.draft).toMatchObject({ gameId: 'game-1', controlledLieCandidateId: 'controlled-lie:seed-1:atom-1:VALUE_SUBSTITUTION:string:Paris', slotId: 'lie-slot-1', sourcePlayerRequirement: { playerId: 'player-1', requiredRole: 'LIAR' } })
    expect(first.draft).not.toHaveProperty('storyText')
    expect(JSON.stringify(first.draft)).not.toContain('Raw story')
  })

  it.each([
    ['ATOM_KEY_NOT_ACCEPTED', { ...slot, acceptedAtomKeys: ['age'] }],
    ['ATOM_VALUE_TYPE_NOT_ACCEPTED', { ...slot, acceptedValueTypes: ['NUMBER'] as const }],
    ['TRANSFORMATION_KIND_NOT_ALLOWED', { ...slot, allowedTransformationKinds: ['NUMBER_CHANGE'] as const }],
  ] as const)('rejects %s', (violation, badSlot) => {
    expect(compilePreGameScenario(input(undefined, badSlot))).toMatchObject({ valid: false, violations: expect.arrayContaining([violation]) })
  })

  it('rejects ownership, multiple candidates, and non-DRAFT candidates', () => {
    expect(compilePreGameScenario(input({ ...candidate(), gameId: 'other-game' }))).toMatchObject({ valid: false, violations: expect.arrayContaining(['GAME_OWNERSHIP_MISMATCH']) })
    expect(compilePreGameScenario({ ...input(), controlledLieCandidates: [candidate(), candidate({ id: 'second', fingerprint: 'second' })] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['ONLY_ONE_CONTROLLED_LIE_ALLOWED']) })
    expect(compilePreGameScenario(input({ ...candidate(), status: 'APPROVED' as 'DRAFT' }))).toMatchObject({ valid: false, violations: expect.arrayContaining(['CONTROLLED_LIE_NOT_DRAFT']) })
  })

  it('requires an immutable skeleton and preserves inputs', () => {
    const source = { ...candidate() }
    const result = compilePreGameScenario(input(source))
    if (!result.valid) throw new Error('expected draft')
    expect(Object.isFrozen(result.draft)).toBe(true)
    expect(Object.isFrozen(result.draft.truthAtom)).toBe(true)
    expect(source.truthAtom).toEqual(atom)
    expect(compilePreGameScenario({ ...input(), baseScenario: { ...base, immutable: false } as never })).toMatchObject({ valid: false, violations: ['BASE_SCENARIO_NOT_IMMUTABLE'] })
    expect(serializePreGameScenarioDraft(result.draft)).toEqual(result.draft)
  })

  it('changes fingerprint when candidate or slot changes', () => {
    const first = compilePreGameScenario(input())
    const changedCandidate = compilePreGameScenario(input(candidate({ falseAtom: { ...atom, value: 'Rome' }, id: 'candidate-2', fingerprint: 'candidate-2' })))
    const changedSlot = compilePreGameScenario(input(undefined, { ...slot, slotId: 'other-slot' }))
    if (!first.valid || !changedCandidate.valid || !changedSlot.valid) throw new Error('expected drafts')
    expect(changedCandidate.draft.compileFingerprint).not.toBe(first.draft.compileFingerprint)
    expect(changedSlot.draft.compileFingerprint).not.toBe(first.draft.compileFingerprint)
  })
})
