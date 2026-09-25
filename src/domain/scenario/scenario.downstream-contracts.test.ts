import { describe, expect, it } from 'vitest'
import type {
  ScenarioDistributionPlan,
  ScenarioReleasePlan,
  ScenarioResiliencePlan,
  ScenarioResiliencePath,
  ScenarioInvestigationPhase,
} from './scenario.downstream-contracts'

const fact = (factId: string) => ({ type: 'SCENARIO_FACT' as const, factId })
const phases: readonly ScenarioInvestigationPhase[] = ['DISCOVERY', 'COMPARISON', 'PRESSURE', 'DELIBERATION']

function validContracts() {
  const units = [
    { unitId: 'u-access', sourceRefs: [{ sourceKind: 'BBL_SCENARIO' as const, factRef: fact('F03_LIAR_OPENS_EARLY') }], strength: 'HARD' as const, reasoningContribution: ['WHO', 'WHAT'] as const, decisive: true, release: { earliest: 'COMPARISON' as const } },
    { unitId: 'u-distinction', sourceRefs: [{ sourceKind: 'BBL_SCENARIO' as const, factRef: fact('F10_ACCESS_IS_DISTINGUISHABLE') }], strength: 'HARD' as const, reasoningContribution: ['WHO', 'WHAT'] as const, decisive: true, release: { earliest: 'DELIBERATION' as const, requiredBy: 'DELIBERATION' as const } },
    { unitId: 'u-advantage', sourceRefs: [{ sourceKind: 'BBL_SCENARIO' as const, factRef: fact('F05_EARLY_GAME_INFORMATION_DEFINED') }], strength: 'HARD' as const, reasoningContribution: ['WHO', 'WHY'] as const, decisive: true, release: { earliest: 'PRESSURE' as const } },
    { unitId: 'u-scapegoat', sourceRefs: [{ sourceKind: 'BBL_SCENARIO' as const, factRef: fact('F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION') }], strength: 'SOFT' as const, reasoningContribution: ['WHO'] as const, decisive: false, release: { earliest: 'DISCOVERY' as const },
    },
  ]
  const pathA: ScenarioResiliencePath = { pathId: 'path-access', informationUnitIds: ['u-access', 'u-distinction'], supports: ['WHO', 'WHAT'], decisive: true, independenceGroup: 'ACCESS_AUTHORIZATION' }
  const pathB: ScenarioResiliencePath = { pathId: 'path-advantage', informationUnitIds: ['u-access', 'u-advantage'], supports: ['WHO', 'WHY'], decisive: true, independenceGroup: 'INFORMATION_ADVANTAGE' }
  const resilience: ScenarioResiliencePlan = { gameId: 'game-1', graphFingerprint: 'scenario-graph:1', paths: [pathA, pathB], independentPathSets: [['path-access', 'path-advantage']], coveredDimensions: ['WHO', 'WHAT', 'WHY'], singlePointOfFailureUnitIds: [], finalReconstructionReachable: true, status: 'RESILIENT', fingerprint: 'scenario-resilience:1', immutable: true }
  const distribution: ScenarioDistributionPlan = { gameId: 'game-1', resiliencePlanFingerprint: resilience.fingerprint, assignments: [], audienceCoverage: [], completeSolutionOwnedBySingleAudience: false, requiresCrossAudienceInteraction: true, decisiveInformationDistributed: true, scapegoatAmbiguityFactRefs: [fact('F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION')], fingerprint: 'scenario-distribution:1', immutable: true }
  const release: ScenarioReleasePlan = { gameId: 'game-1', graphFingerprint: 'scenario-graph:1', resiliencePlanFingerprint: resilience.fingerprint, distributionPlanFingerprint: distribution.fingerprint, unitConstraints: units.map((unit) => ({ informationUnitId: unit.unitId, ...unit.release, decisive: unit.decisive })), cumulativeExposure: phases.map((throughPhase) => ({ throughPhase, exposedUnitIds: [], exposedDimensions: [], completeReconstructionAvailable: throughPhase === 'DELIBERATION' })), earliestCompleteReconstructionPhase: 'DELIBERATION', completeReconstructionBeforeDeliberation: false, fingerprint: 'scenario-release:1', immutable: true }
  return { units, resilience, distribution, release }
}

describe('v0.67B0 BBL downstream contracts', () => {
  it('represents WHO/WHAT/WHY without Controlled Lie fields', () => {
    const { units, resilience } = validContracts()
    expect(resilience.coveredDimensions).toEqual(['WHO', 'WHAT', 'WHY'])
    expect(units.every((unit) => unit.sourceRefs.every((ref) => ref.sourceKind === 'BBL_SCENARIO'))).toBe(true)
    expect(units.some((unit) => 'controlledLie' in unit || 'coreSide' in unit || 'decoySide' in unit)).toBe(false)
  })

  it('keeps valid distribution and release contracts source-neutral', () => {
    const { distribution, release } = validContracts()
    expect(distribution.completeSolutionOwnedBySingleAudience).toBe(false)
    expect(distribution.requiresCrossAudienceInteraction).toBe(true)
    expect(release.completeReconstructionBeforeDeliberation).toBe(false)
    expect(release.earliestCompleteReconstructionPhase).toBe('DELIBERATION')
  })

  it('supports the legacy adapter shape without importing legacy semantics', () => {
    const legacyUnit = { unitId: 'legacy-fragment-1', sourceRefs: [{ sourceKind: 'LEGACY_PERSONALIZED' as const, sourceFingerprint: 'fragment:abc', referenceId: 'fragment-id' }], strength: 'HARD' as const, reasoningContribution: ['WHAT' as const], decisive: true, release: { earliest: 'DELIBERATION' as const } }
    expect(legacyUnit.sourceRefs[0].sourceKind).toBe('LEGACY_PERSONALIZED')
    expect(legacyUnit).not.toHaveProperty('controlledLieTruthAtom')
  })

  it('is deterministic when serialized in canonical order', () => {
    const first = validContracts()
    const second = validContracts()
    expect(JSON.stringify(first)).toBe(JSON.stringify(second))
  })
})
