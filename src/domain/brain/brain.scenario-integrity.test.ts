import { describe, expect, it } from 'vitest'
import { derivePlayerGameProfile } from './brain.profile'
import { compilePreGameScenario, type ScenarioLieSlot, type ScenarioSkeletonReference } from './brain.scenario-compiler'
import { preparePersonalizedPreGame, type PersonalizedPreGameInput } from './brain.pre-game.integration'
import { validatePersonalizedScenarioIntegrity, serializeScenarioIntegrityResult, type ScenarioIntegrityMetadata } from './brain.scenario-integrity'
import { assignRoles, type RoleAssignmentInput } from './brain.roles'
import { type TruthSeedSafetySignal } from './brain.truth-seed.safety'

const signals = Object.fromEntries(['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'].map((key) => [key, false])) as Record<TruthSeedSafetySignal, boolean>
const base: ScenarioSkeletonReference = { id: 'skeleton-1', scenarioId: 'scenario-1', scenarioVersionId: 'version-1', gameId: 'game-1', contentFingerprint: 'base-fp', immutable: true }
const slot: ScenarioLieSlot = { slotId: 'slot-1', scenarioVersionId: 'version-1', acceptedAtomKeys: ['destination'], acceptedValueTypes: ['STRING'], allowedTransformationKinds: ['VALUE_SUBSTITUTION'], subjectPolicy: 'SOURCE_PLAYER_MUST_BE_LIAR' }
const players = [derivePlayerGameProfile({ playerId: 'p1', groupBehavior: 'warms_up', publicExposureComfort: 'high', participationComfort: 'high' }), derivePlayerGameProfile({ playerId: 'p2' }), derivePlayerGameProfile({ playerId: 'p3' })]
const roleInput: RoleAssignmentInput = { players, tables: [{ tableId: 'table-1', playerIds: ['p1', 'p2', 'p3'], score: 1, metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] }], config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 1 } }

function validCandidate() {
  const input: PersonalizedPreGameInput = { truthSeed: { id: 'seed-1', gameId: 'game-1', playerId: 'p1', participation: 'SUBMITTED', storyText: 'raw story', knownByPresentGuest: 'NO', consentForCurrentGame: true }, safetyAssessment: { seedId: 'seed-1', signals }, normalizedAtoms: [{ atomId: 'atom-1', key: 'destination', value: 'London', valueType: 'STRING', transformable: true }], controlledLie: { sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } }, baseScenario: base, lieSlot: slot, roleContext: { gameId: 'game-1', roleAssignmentInput: roleInput } }
  const prepared = preparePersonalizedPreGame(input)
  if (prepared.status !== 'PERSONALIZATION_READY') throw new Error('expected candidate')
  return prepared.scenarioCandidate
}

const metadata: ScenarioIntegrityMetadata = { scenarioVersionId: 'version-1', controlledLieSlotIds: ['slot-1'], fixedFacts: [], constraints: [{ constraintId: 'destination-domain', key: 'destination', allowedValues: ['Paris', 'London', 'Rome'] }] }

describe('Personalized Scenario Integrity v0.32', () => {
  it('accepts a solvable personalized candidate and reconstructs the chain', () => {
    const result = validatePersonalizedScenarioIntegrity({ personalizedCandidate: validCandidate(), scenarioSkeleton: base, lieSlot: slot, metadata })
    expect(result).toMatchObject({ status: 'SOLVABLE', baseScenarioRemainsValid: true, reconstruction: { sourceTruthSeedId: 'seed-1', sourcePlayerId: 'p1', sourceAtomId: 'atom-1', lieSlotId: 'slot-1' } })
  })

  it('rejects contradiction, early truth confirmation, and impossible falsehoods', () => {
    const candidate = validCandidate()
    expect(validatePersonalizedScenarioIntegrity({ personalizedCandidate: candidate, scenarioSkeleton: base, lieSlot: slot, metadata: { ...metadata, fixedFacts: [{ factId: 'truth', key: 'destination', value: 'London', valueType: 'STRING', exposure: 'BEFORE_REVEAL' }] } })).toMatchObject({ status: 'UNSOLVABLE', reasons: expect.arrayContaining(['FIXED_FACT_CONTRADICTION', 'TRUTH_HARD_CONFIRM_BEFORE_REVEAL']) })
    expect(validatePersonalizedScenarioIntegrity({ personalizedCandidate: candidate, scenarioSkeleton: base, lieSlot: slot, metadata: { ...metadata, constraints: [{ constraintId: 'blocked', key: 'destination', forbiddenValues: ['Paris'] }] } })).toMatchObject({ status: 'UNSOLVABLE', reasons: expect.arrayContaining(['FALSE_ATOM_VIOLATES_CONSTRAINT']) })
  })

  it('rejects ambiguous controlled-lie interpretations and missing metadata fail-closed', () => {
    expect(validatePersonalizedScenarioIntegrity({ personalizedCandidate: validCandidate(), scenarioSkeleton: base, lieSlot: slot, metadata: { ...metadata, controlledLieSlotIds: ['slot-1', 'slot-2'] } })).toMatchObject({ status: 'UNSOLVABLE', reasons: expect.arrayContaining(['CONTROLLED_FALSEHOOD_COUNT_INVALID', 'MULTIPLE_CONTROLLED_LIE_INTERPRETATIONS']) })
    expect(validatePersonalizedScenarioIntegrity({ personalizedCandidate: validCandidate(), scenarioSkeleton: base, lieSlot: slot })).toMatchObject({ status: 'INSUFFICIENT_INFORMATION', reasons: ['INTEGRITY_METADATA_REQUIRED'] })
  })

  it('rejects ownership/version/chain corruption without invalidating the base scenario', () => {
    const candidate = validCandidate()
    expect(validatePersonalizedScenarioIntegrity({ personalizedCandidate: { ...candidate, gameId: 'other-game' }, scenarioSkeleton: base, lieSlot: slot, metadata })).toMatchObject({ status: 'UNSOLVABLE', baseScenarioRemainsValid: true, reasons: expect.arrayContaining(['OWNERSHIP_CHAIN_INVALID']) })
    expect(validatePersonalizedScenarioIntegrity({ personalizedCandidate: candidate, scenarioSkeleton: base, lieSlot: { ...slot, scenarioVersionId: 'other-version' }, metadata })).toMatchObject({ status: 'UNSOLVABLE', reasons: expect.arrayContaining(['SCENARIO_VERSION_MISMATCH']) })
  })

  it('is deterministic, immutable, and does not leak raw story content', () => {
    const input = { personalizedCandidate: validCandidate(), scenarioSkeleton: base, lieSlot: slot, metadata }
    const first = validatePersonalizedScenarioIntegrity(input)
    expect(validatePersonalizedScenarioIntegrity(input)).toEqual(first)
    expect(Object.isFrozen(first)).toBe(true)
    expect(serializeScenarioIntegrityResult(first)).toEqual(first)
    expect(JSON.stringify(first)).not.toContain('raw story')
    expect(assignRoles(roleInput).assignments).toHaveLength(3)
    expect(compilePreGameScenario).toBeDefined()
  })
})
