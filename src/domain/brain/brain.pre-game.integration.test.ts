import { describe, expect, it } from 'vitest'
import { derivePlayerGameProfile } from './brain.profile'
import { assignRoles, type RoleAssignmentInput } from './brain.roles'
import { preparePersonalizedPreGame, type PersonalizedPreGameInput } from './brain.pre-game.integration'
import type { ScenarioLieSlot, ScenarioSkeletonReference } from './brain.scenario-compiler'
import type { TruthSeedSafetySignal } from './brain.truth-seed.safety'
import type { ScenarioIntegrityMetadata } from './brain.scenario-integrity'
const signals = Object.fromEntries(['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'].map((key) => [key, false])) as Record<TruthSeedSafetySignal, boolean>
const base: ScenarioSkeletonReference = { id: 'skeleton-1', scenarioId: 'scenario-1', scenarioVersionId: 'version-1', gameId: 'game-1', contentFingerprint: 'base-fp', immutable: true }
const slot: ScenarioLieSlot = { slotId: 'slot-1', scenarioVersionId: 'version-1', acceptedAtomKeys: ['destination'], acceptedValueTypes: ['STRING'], allowedTransformationKinds: ['VALUE_SUBSTITUTION'], subjectPolicy: 'SOURCE_PLAYER_MUST_BE_LIAR' }
const players = [
  derivePlayerGameProfile({ playerId: 'p1', groupBehavior: 'warms_up', publicExposureComfort: 'high', participationComfort: 'high' }),
  derivePlayerGameProfile({ playerId: 'p2', groupBehavior: 'breaks_ice' }),
  derivePlayerGameProfile({ playerId: 'p3', groupBehavior: 'observes_first' }),
]
const roleInput: RoleAssignmentInput = { players, tables: [{ tableId: 'table-1', playerIds: ['p1', 'p2', 'p3'], score: 1, metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] }], config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 1 } }
const integrityMetadata: ScenarioIntegrityMetadata = { scenarioVersionId: 'version-1', controlledLieSlotIds: ['slot-1'], fixedFacts: [], constraints: [] }

function validInput(overrides: Partial<PersonalizedPreGameInput> = {}): PersonalizedPreGameInput {
  return {
    truthSeed: { id: 'seed-1', gameId: 'game-1', playerId: 'p1', participation: 'SUBMITTED', storyText: 'private story', knownByPresentGuest: 'NO', consentForCurrentGame: true },
    safetyAssessment: { seedId: 'seed-1', signals },
    normalizedAtoms: [{ atomId: 'atom-1', key: 'destination', value: 'London', valueType: 'STRING', transformable: true }],
    controlledLie: { sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } },
    baseScenario: base,
    lieSlot: slot,
    roleContext: { gameId: 'game-1', roleAssignmentInput: roleInput },
    ...overrides,
  }
}

describe('Pre-Game Integration v0.31', () => {
  it('prepares the complete Truth Seed to role-bound candidate chain', () => {
    const result = preparePersonalizedPreGame(validInput())
    expect(result).toMatchObject({ status: 'PERSONALIZATION_READY', gameId: 'game-1', scenarioCandidate: { sourcePlayerId: 'p1', requiredRole: 'LIAR' } })
    if (result.status !== 'PERSONALIZATION_READY') throw new Error('expected ready')
    expect(result.scenarioDraft.truthAtom.value).toBe('London')
    expect(result.scenarioCandidate.falseAtom.value).toBe('Paris')
    expect(JSON.stringify(result)).not.toContain('private story')
    expect(Object.isFrozen(result)).toBe(true)
  })

  it.each([
    ['declined', { truthSeed: { id: 'seed-1', gameId: 'game-1', playerId: 'p1', participation: 'DECLINED' as const } }, 'SAFETY'],
    ['missing consent', { truthSeed: { id: 'seed-1', gameId: 'game-1', playerId: 'p1', participation: 'SUBMITTED' as const, storyText: 'private story', knownByPresentGuest: 'NO' as const, consentForCurrentGame: false } }, 'TRUTH_SEED'],
    ['unsafe', { safetyAssessment: { seedId: 'seed-1', signals: { ...signals, HEALTH_MEDICAL_CONTENT: true } } }, 'SAFETY'],
    ['third-party exposure', { safetyAssessment: { seedId: 'seed-1', signals: { ...signals, IDENTIFIABLE_THIRD_PARTY: true } } }, 'SAFETY'],
    ['missing assessment', { safetyAssessment: undefined }, 'SAFETY'],
    ['known by guest', { truthSeed: { id: 'seed-1', gameId: 'game-1', playerId: 'p1', participation: 'SUBMITTED' as const, storyText: 'private story', knownByPresentGuest: 'POSSIBLY' as const, consentForCurrentGame: true } }, 'SAFETY'],
  ] as const)('keeps %s on the fallback path at %s', (_, overrides, stage) => {
    const result = preparePersonalizedPreGame(validInput(overrides))
    expect(result).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: stage, fallbackScenario: { available: true, baseScenario: base } })
  })

  it('reports controlled lie, compilation, and role failures without invalidating base game', () => {
    expect(preparePersonalizedPreGame(validInput({ normalizedAtoms: [] }))).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'CONTROLLED_LIE' })
    expect(preparePersonalizedPreGame(validInput({ controlledLie: { sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'London' } } }))).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'CONTROLLED_LIE' })
    expect(preparePersonalizedPreGame(validInput({ controlledLie: { sourceAtomId: 'atom-1', transformation: { kind: 'NUMBER_CHANGE', replacementValue: 42 } } }))).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'CONTROLLED_LIE' })
    expect(preparePersonalizedPreGame(validInput({ lieSlot: { ...slot, acceptedAtomKeys: ['age'] } }))).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'SCENARIO_COMPILATION' })
    expect(preparePersonalizedPreGame(validInput({ baseScenario: { ...base, gameId: 'other-game' } }))).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'SCENARIO_COMPILATION' })
    const anotherGame = { ...roleInput, players: roleInput.players.slice(1) }
    expect(preparePersonalizedPreGame(validInput({ roleContext: { gameId: 'game-1', roleAssignmentInput: anotherGame } }))).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'ROLE_BINDING' })
    expect(preparePersonalizedPreGame(validInput({ roleContext: { gameId: 'other-game', roleAssignmentInput: roleInput } }))).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'ROLE_BINDING' })
  })

  it('uses existing role results, keeps deterministic output, and reserves invalid input', () => {
    const roleResult = assignRoles(roleInput)
    const first = preparePersonalizedPreGame(validInput({ roleContext: { ...validInput().roleContext, roleAssignmentResult: roleResult } }))
    const second = preparePersonalizedPreGame(validInput({ roleContext: { ...validInput().roleContext, roleAssignmentResult: roleResult } }))
    expect(first).toEqual(second)
    expect(preparePersonalizedPreGame({ normalizedAtoms: [] } as never)).toMatchObject({ status: 'INVALID_INPUT', reason: 'INTEGRATION_INPUT_INVALID' })
  })

  it('maps integrity rejection to personalization unavailable while preserving the base scenario', () => {
    const result = preparePersonalizedPreGame(validInput({ integrityMetadata: { ...integrityMetadata, constraints: [{ constraintId: 'blocked', key: 'destination', forbiddenValues: ['Paris'] }] } }))
    expect(result).toMatchObject({ status: 'PERSONALIZATION_UNAVAILABLE', failedStage: 'INTEGRITY', fallbackScenario: { available: true, baseScenario: base } })
  })
})
