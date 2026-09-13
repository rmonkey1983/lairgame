import { describe, expect, it } from 'vitest'
import { derivePlayerGameProfile } from './brain.profile'
import { assignRoles, type RoleAssignmentInput } from './brain.roles'
import { compilePreGameScenario, type PreGameScenarioDraft, type ScenarioLieSlot, type ScenarioSkeletonReference } from './brain.scenario-compiler'
import { createTruthSeed } from './brain.truth-seed'
import { assessTruthSeedEligibility, createTruthSeedSafetyAssessment, type TruthSeedSafetySignal } from './brain.truth-seed.safety'
import { createControlledLieCandidate } from './brain.truth-seed.lie'
import { bindPersonalizedScenarioToLiar, serializePersonalizedScenarioCandidate } from './brain.scenario-role-binding'

const signals = Object.fromEntries(['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'].map((key) => [key, false])) as Record<TruthSeedSafetySignal, boolean>
const base: ScenarioSkeletonReference = { id: 'skeleton-1', scenarioId: 'scenario-1', scenarioVersionId: 'version-1', gameId: 'game-1', contentFingerprint: 'base-fp', immutable: true }
const slot: ScenarioLieSlot = { slotId: 'slot-1', scenarioVersionId: 'version-1', acceptedAtomKeys: ['destination'], acceptedValueTypes: ['STRING'], allowedTransformationKinds: ['VALUE_SUBSTITUTION'], subjectPolicy: 'SOURCE_PLAYER_MUST_BE_LIAR' }

const players = [
  derivePlayerGameProfile({ playerId: 'p1', groupBehavior: 'warms_up', publicExposureComfort: 'high', participationComfort: 'high' }),
  derivePlayerGameProfile({ playerId: 'p2', groupBehavior: 'breaks_ice' }),
  derivePlayerGameProfile({ playerId: 'p3', groupBehavior: 'observes_first' }),
]
const roleInput: RoleAssignmentInput = {
  players,
  tables: [{ tableId: 'table-1', playerIds: ['p1', 'p2', 'p3'], score: 1, metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] }],
  config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 1 },
}

function draftFor(playerId = 'p1'): PreGameScenarioDraft {
  const seed = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId, participation: 'SUBMITTED', storyText: 'do not copy', knownByPresentGuest: 'NO', consentForCurrentGame: true })
  if (!seed.valid) throw new Error('seed')
  const truthSeed = { ...seed.truthSeed, normalizedAtoms: [{ atomId: 'atom-1', key: 'destination', value: 'London', valueType: 'STRING' as const, transformable: true }] }
  const assessment = createTruthSeedSafetyAssessment({ seedId: 'seed-1', signals })
  if (!assessment.valid) throw new Error('assessment')
  const eligibility = assessTruthSeedEligibility(truthSeed, assessment.assessment)
  const lie = createControlledLieCandidate({ truthSeed, eligibility, sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } })
  if (!lie.valid) throw new Error('lie')
  const compiled = compilePreGameScenario({ baseScenario: base, controlledLieCandidates: [lie.candidate], lieSlot: slot })
  if (!compiled.valid) throw new Error('draft')
  return compiled.draft
}

function context(overrides: Partial<{ gameId: string; existingRoleAssignments: RoleAssignmentInput['players'] }> = {}) {
  return { gameId: overrides.gameId ?? 'game-1', roleAssignmentInput: roleInput }
}

describe('Role Binding + Personalized Scenario Integration v0.30', () => {
  it('binds a valid draft to the existing Role Engine eligible Liar candidate', () => {
    const result = bindPersonalizedScenarioToLiar(draftFor(), context())
    expect(result).toMatchObject({ valid: true, candidate: { gameId: 'game-1', sourcePlayerId: 'p1', requiredRole: 'LIAR', roleBindingStatus: 'BOUND' } })
    if (!result.valid) throw new Error('binding')
    expect(result.candidate.truthAtom.value).toBe('London')
    expect(result.candidate.falseAtom.value).toBe('Paris')
    expect(JSON.stringify(result.candidate)).not.toContain('do not copy')
  })

  it('fails closed as personalization unavailable for missing, ineligible, or mismatched source', () => {
    expect(bindPersonalizedScenarioToLiar(draftFor('missing'), context())).toMatchObject({ valid: false, status: 'PERSONALIZATION_UNAVAILABLE', violations: expect.arrayContaining(['SOURCE_PLAYER_MISSING']) })
    expect(bindPersonalizedScenarioToLiar(draftFor(), context({ gameId: 'other-game' }))).toMatchObject({ valid: false, status: 'PERSONALIZATION_UNAVAILABLE', violations: expect.arrayContaining(['GAME_OWNERSHIP_MISMATCH']) })
    const roleResult = assignRoles(roleInput)
    const resultWithAnotherLiar = { ...roleResult, assignments: roleResult.assignments.map((assignment) => assignment.playerId === 'p1' ? { ...assignment, playerId: 'p2', role: 'LIAR' as const } : assignment) }
    expect(bindPersonalizedScenarioToLiar(draftFor(), { gameId: 'game-1', roleAssignmentInput: roleInput, roleAssignmentResult: resultWithAnotherLiar })).toMatchObject({ valid: false, status: 'PERSONALIZATION_UNAVAILABLE', violations: expect.arrayContaining(['SOURCE_PLAYER_NOT_LIAR_ELIGIBLE']) })
  })

  it('rejects conflicting or multiple Liar assignments and invalid role context', () => {
    const assignments = assignRoles(roleInput).assignments
    expect(bindPersonalizedScenarioToLiar(draftFor(), { gameId: 'game-1', roleAssignmentInput: roleInput, existingRoleAssignments: [{ playerId: 'p1', role: 'ACCOMPLICE', compatibilityScore: 1 }] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['CONFLICTING_ROLE_ASSIGNMENT', 'ROLE_CONTEXT_INVALID']) })
    expect(bindPersonalizedScenarioToLiar(draftFor(), { gameId: 'game-1', roleAssignmentInput: roleInput, existingRoleAssignments: [...assignments, { playerId: 'p2', role: 'LIAR', compatibilityScore: 1 }] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['MULTIPLE_LIARS_WOULD_RESULT']) })
    expect(bindPersonalizedScenarioToLiar(draftFor(), { gameId: 'game-1', roleAssignmentInput: { ...roleInput, config: { liarCount: 2, accompliceCount: 1, scapegoatCount: 0 } } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['ROLE_QUOTA_CONFLICT']) })
  })

  it('is deterministic, immutable, and does not mutate the draft or atoms', () => {
    const draft = draftFor()
    const first = bindPersonalizedScenarioToLiar(draft, context())
    const second = bindPersonalizedScenarioToLiar(draft, context())
    expect(first).toEqual(second)
    if (!first.valid) throw new Error('binding')
    expect(Object.isFrozen(first.candidate)).toBe(true)
    expect(Object.isFrozen(first.candidate.truthAtom)).toBe(true)
    expect(serializePersonalizedScenarioCandidate(first.candidate)).toEqual(first.candidate)
    expect(draft.falseAtom.value).toBe('Paris')
  })
})
