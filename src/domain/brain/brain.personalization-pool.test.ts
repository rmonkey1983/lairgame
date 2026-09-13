import { describe, expect, it } from 'vitest'
import { derivePlayerGameProfile } from './brain.profile'
import { preparePersonalizedPreGame, type PersonalizationReadyResult } from './brain.pre-game.integration'
import { type ScenarioIntegrityResult } from './brain.scenario-integrity'
import { buildPersonalizationCandidatePool, type PersonalizationChainResult } from './brain.personalization-pool'
import { type ScenarioLieSlot, type ScenarioSkeletonReference } from './brain.scenario-compiler'
import { type RoleAssignmentInput } from './brain.roles'

const base: ScenarioSkeletonReference = { id: 'skeleton-1', scenarioId: 'scenario-1', scenarioVersionId: 'version-1', gameId: 'game-1', contentFingerprint: 'base-fp', immutable: true }
const slot: ScenarioLieSlot = { slotId: 'slot-1', scenarioVersionId: 'version-1', acceptedAtomKeys: ['destination'], acceptedValueTypes: ['STRING'], allowedTransformationKinds: ['VALUE_SUBSTITUTION'], subjectPolicy: 'SOURCE_PLAYER_MUST_BE_LIAR' }
const players = [derivePlayerGameProfile({ playerId: 'p1', groupBehavior: 'warms_up', publicExposureComfort: 'high', participationComfort: 'high' }), derivePlayerGameProfile({ playerId: 'p2' }), derivePlayerGameProfile({ playerId: 'p3' })]
const roles: RoleAssignmentInput = { players, tables: [{ tableId: 'table-1', playerIds: ['p1', 'p2', 'p3'], score: 1, metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] }], config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 1 } }
const truthSeed = { id: 'seed-1', gameId: 'game-1', playerId: 'p1', participation: 'SUBMITTED' as const, storyText: 'raw', knownByPresentGuest: 'NO' as const, consentForCurrentGame: true }

function ready(): PersonalizationReadyResult {
  const result = preparePersonalizedPreGame({ truthSeed, safetyAssessment: { seedId: 'seed-1', signals: Object.fromEntries(['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'].map((key) => [key, false])) }, normalizedAtoms: [{ atomId: 'atom-1', key: 'destination', value: 'London', valueType: 'STRING', transformable: true }], controlledLie: { sourceAtomId: 'atom-1', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: 'Paris' } }, baseScenario: base, lieSlot: slot, roleContext: { gameId: 'game-1', roleAssignmentInput: roles } })
  if (result.status !== 'PERSONALIZATION_READY') throw new Error('expected ready')
  return result
}

function integrity(candidate: PersonalizationReadyResult['scenarioCandidate']): ScenarioIntegrityResult {
  return { status: 'SOLVABLE', reasons: [], fingerprint: `integrity:${candidate.id}`, baseScenarioRemainsValid: true, reconstruction: { scenarioVersionId: 'version-1', scenarioDraftId: candidate.scenarioDraftId, controlledLieId: candidate.controlledLieId, sourceTruthSeedId: candidate.sourceTruthSeedId, sourcePlayerId: candidate.sourcePlayerId, sourceAtomId: candidate.sourceAtomId, lieSlotId: 'slot-1' } }
}

describe('Personalization Candidate Pool + Yield v0.33', () => {
  it('marks a complete solvable chain ready and exposes aggregate yield', () => {
    const candidate = ready()
    const result = buildPersonalizationCandidatePool('game-1', [{ gameId: 'game-1', pipelineResult: candidate, integrityResult: integrity(candidate.scenarioCandidate), submittedTruthSeed: true }])
    expect(result).toMatchObject({ valid: true, pool: { totalCandidates: 1, readyCandidates: 1, safetyPassed: 1, controlledLieReady: 1, scenarioCompatible: 1, roleBound: 1, solvable: 1, personalizationAvailable: true, fallbackRequired: false } })
  })

  it('requires integrity and keeps rejected chains aggregate-only', () => {
    const candidate = ready()
    const result = buildPersonalizationCandidatePool('game-1', [{ gameId: 'game-1', pipelineResult: candidate }])
    expect(result).toMatchObject({ valid: true, pool: { readyCandidates: 0, personalizationAvailable: false, fallbackRequired: true, rejectedByStage: { INTEGRITY: 1 }, rejectedByReason: { INTEGRITY_RESULT_REQUIRED: 1 } } })
    if (!result.valid) throw new Error('pool')
    expect(JSON.stringify(result.pool)).not.toContain('raw')
    expect(Object.isFrozen(result.pool)).toBe(true)
  })

  it('counts drop-off by declared stage without inferring reasons', () => {
    const candidate = ready()
    const unavailable = { status: 'PERSONALIZATION_UNAVAILABLE' as const, failedStage: 'SAFETY' as const, reason: 'SENSITIVE_PRIVATE_CONTENT', reasons: ['SENSITIVE_PRIVATE_CONTENT'], fallbackScenario: { available: true, baseScenario: base } }
    const result = buildPersonalizationCandidatePool('game-1', [{ gameId: 'game-1', pipelineResult: unavailable, submittedTruthSeed: true }, { gameId: 'game-1', pipelineResult: candidate, integrityResult: { ...integrity(candidate.scenarioCandidate), status: 'UNSOLVABLE', reasons: ['FIXED_FACT_CONTRADICTION'] } }])
    expect(result).toMatchObject({ valid: true, pool: { totalCandidates: 2, submittedTruthSeeds: 1, safetyPassed: 1, controlledLieReady: 1, scenarioCompatible: 1, roleBound: 1, solvable: 0, fallbackRequired: true, rejectedByStage: { SAFETY: 1, INTEGRITY: 1 }, rejectedByReason: { SENSITIVE_PRIVATE_CONTENT: 1, FIXED_FACT_CONTRADICTION: 1 } } })
  })

  it('is deterministic, sorted, and rejects mixed-game input structurally', () => {
    const candidate = ready()
    const chains: PersonalizationChainResult[] = [{ gameId: 'game-1', pipelineResult: candidate, integrityResult: integrity(candidate.scenarioCandidate) }]
    const first = buildPersonalizationCandidatePool('game-1', chains)
    expect(buildPersonalizationCandidatePool('game-1', chains)).toEqual(first)
    expect(buildPersonalizationCandidatePool('game-1', [{ ...chains[0], gameId: 'other-game' }])).toEqual({ valid: false, reason: 'INVALID_INPUT' })
  })
})
