import { describe, expect, it } from 'vitest'
import { S01_LA_BUSTA_APERTA } from '../scenario/scenario.canonical'
import { createScenarioAuthorityCandidate } from '../scenario/scenario.authority-candidate'
import type { ScenarioInstance } from '../scenario/scenario.types'
import {
  authoritativePackageV2Fingerprint,
  gameScenarioTruthV2Fingerprint,
  validateAuthoritativeGamePackageV2,
  validateGameScenarioTruthV2,
  type AuthoritativeGamePackageV2,
  type GameScenarioTruthV2,
} from './brain.authoritative-contract-v2'

const bindings = [
  { playerId: 'liar', role: 'LIAR' as const },
  { playerId: 'accomplice', role: 'ACCOMPLICE' as const },
  { playerId: 'scapegoat', role: 'SCAPEGOAT' as const },
  { playerId: 'investigator', role: 'INVESTIGATOR' as const },
]
const lineage = { sourceKind: 'BBL_SCENARIO' as const, sourceId: 'S01', sourceVersion: 1, sourceFingerprint: 'bbl-scenario-authority:s01' }
const runtimePlan = { gameId: 'game-1', sourceKind: 'BBL_SCENARIO' as const, sourceFingerprint: 'scenario-graph:s01', target: { targetKind: 'SCENARIO_SECRET_RECONSTRUCTION', targetFingerprint: 'reconstruction:s01', dimensions: ['WHO', 'WHAT', 'WHY'] }, informationUnits: [], decisivePaths: [], distributionPlanRef: 'scenario-distribution:s01', releasePlanRef: 'scenario-release:s01', fingerprint: 'runtime-plan:s01', immutable: true as const }
const plans = {
  scenarioResiliencePlan: { gameId: 'game-1', graphFingerprint: 'scenario-graph:s01', paths: [], independentPathSets: [], coveredDimensions: ['WHO', 'WHAT', 'WHY'] as const, singlePointOfFailureUnitIds: [], finalReconstructionReachable: true, status: 'RESILIENT' as const, fingerprint: 'scenario-resilience:s01', immutable: true as const },
  scenarioDistributionPlan: { gameId: 'game-1', resiliencePlanFingerprint: 'scenario-resilience:s01', assignments: [], audienceCoverage: [], completeSolutionOwnedBySingleAudience: false as const, requiresCrossAudienceInteraction: true as const, decisiveInformationDistributed: true as const, scapegoatAmbiguityFactRefs: [{ type: 'SCENARIO_FACT' as const, factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION' }], fingerprint: 'scenario-distribution:s01', immutable: true as const },
  scenarioReleasePlan: { gameId: 'game-1', graphFingerprint: 'scenario-graph:s01', resiliencePlanFingerprint: 'scenario-resilience:s01', distributionPlanFingerprint: 'scenario-distribution:s01', unitConstraints: [], cumulativeExposure: [], earliestCompleteReconstructionPhase: 'DELIBERATION' as const, completeReconstructionBeforeDeliberation: false as const, fingerprint: 'scenario-release:s01', immutable: true as const },
}

function s01Candidate() {
  const instance: ScenarioInstance = {
    gameId: 'game-1', template: S01_LA_BUSTA_APERTA, playerIds: bindings.map(({ playerId }) => playerId), roleBindings: bindings.map(({ playerId, role }) => ({ gameId: 'game-1', playerId, role })), liarPlayerId: 'liar', accomplicePlayerId: 'accomplice', scapegoatPlayerId: 'scapegoat',
    truth: { facts: S01_LA_BUSTA_APERTA.truthDefinition.facts, concealedActionFactId: S01_LA_BUSTA_APERTA.truthDefinition.concealedActionFactId, actorPlayerId: 'liar', secret: S01_LA_BUSTA_APERTA.hiddenSecret, gainedAdvantage: S01_LA_BUSTA_APERTA.truthDefinition.gainedAdvantage, motive: S01_LA_BUSTA_APERTA.liarMotive, reconstruction: { ...S01_LA_BUSTA_APERTA.truthDefinition.reconstruction, who: { role: 'LIAR', playerId: 'liar' } } }, immutable: true,
  }
  const result = createScenarioAuthorityCandidate(instance)
  if (!result.valid) throw new Error(result.violations.join(','))
  return result.candidate
}

function bblPackage(): AuthoritativeGamePackageV2 {
  const candidate = s01Candidate()
  const factRefs = candidate.truth.facts.map(({ factId }) => ({ type: 'SCENARIO_FACT' as const, factId }))
  const sourcePayload = { sourceKind: 'BBL_SCENARIO' as const, scenarioTemplateId: 'S01', scenarioTemplateVersion: 1, scenarioAuthorityCandidateRef: { gameId: 'game-1', candidateFingerprint: candidate.scenarioFingerprint, sourceKind: 'BBL_SCENARIO' as const, scenarioTemplateId: 'S01', scenarioTemplateVersion: 1 }, scenarioCandidateFingerprint: candidate.scenarioFingerprint, scenarioFactSetFingerprint: 'scenario-fact-set:s01', scenarioFacts: candidate.truth.facts, scenarioFactRefs: factRefs, roleBoundFactRefs: { liar: candidate.roleTruthRefs.liar.factIds.map((factId) => ({ type: 'SCENARIO_FACT' as const, factId })), accomplice: candidate.roleTruthRefs.accomplice.factIds.map((factId) => ({ type: 'SCENARIO_FACT' as const, factId })), scapegoat: candidate.roleTruthRefs.scapegoat.factRefs }, secret: candidate.truth.secret, motive: { type: candidate.truth.motive.type, explanation: candidate.truth.motive.reason }, reconstruction: candidate.truth.reconstruction, scenarioInvestigationGraphRef: 'scenario-graph:s01', canonicalPlayerEvidenceCatalogRef: { gameId: 'game-1', catalogFingerprint: 'catalog:s01', semanticFingerprint: 'catalog-semantic:s01', entryCount: 10, contentVersion: 'canonical-player-evidence-catalog-v2', contractVersion: 'canonical-player-evidence-catalog-v2', sourceKind: 'BBL_SCENARIO' as const, sourceFingerprint: 'blueprint:s01' }, scenarioMissionBlueprintRef: { gameId: 'game-1', blueprintFingerprint: 'mission-blueprint:s01', schemaVersion: 'scenario-mission-blueprint-v0.68', scenarioCandidateFingerprint: candidate.scenarioFingerprint, graphFingerprint: 'scenario-graph:s01', semanticMissionIds: ['mission:s01'], missionSemantics: [{ semanticMissionId: 'mission:s01', allowedPhase: 'DISCOVERY', eligibleRoles: ['INVESTIGATOR' as const], targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE' }] }, ...plans }
  const base = { contractVersion: 'authoritative-game-package-v2' as const, gameId: 'game-1', sourceKind: 'BBL_SCENARIO' as const, sourceLineage: { ...lineage, sourceFingerprint: candidate.scenarioFingerprint }, roleBindings: bindings, investigationRuntimePlan: runtimePlan, distributionPlanRef: plans.scenarioDistributionPlan.fingerprint, releasePlanRef: plans.scenarioReleasePlan.fingerprint, playerSafeCatalog: { gameId: 'game-1', catalogFingerprint: 'catalog:s01', semanticFingerprint: 'catalog-semantic:s01', entryCount: 10, contentVersion: 'scenario-catalog-v1' }, sourcePayload, status: 'READY_FOR_PUBLICATION' as const, immutable: true as const }
  return { ...base, fingerprint: authoritativePackageV2Fingerprint(base) }
}

function bblTruth(): GameScenarioTruthV2 {
  const candidate = s01Candidate()
  const payload = { sourceKind: 'BBL_SCENARIO' as const, scenarioTemplateId: 'S01', scenarioTemplateVersion: 1, scenarioCandidateFingerprint: candidate.scenarioFingerprint, facts: candidate.truth.facts, secret: candidate.truth.secret, motive: { type: candidate.truth.motive.type, explanation: candidate.truth.motive.reason }, reconstruction: candidate.truth.reconstruction, roleBoundFactRefs: { liar: candidate.truth.facts.map(({ factId }) => ({ type: 'SCENARIO_FACT' as const, factId })), accomplice: [{ type: 'SCENARIO_FACT' as const, factId: 'F03_LIAR_OPENS_EARLY' }], scapegoat: [{ type: 'SCENARIO_FACT' as const, factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION' }] }, investigationRuntimePlanRef: runtimePlan.fingerprint }
  const base = { contractVersion: 'game-scenario-truth-v2' as const, gameId: 'game-1', sourceKind: 'BBL_SCENARIO' as const, sourceLineage: lineage, roleBindings: bindings, status: 'LOCKED' as const, payload, immutable: true as const }
  return { ...base, truthFingerprint: gameScenarioTruthV2Fingerprint(base), immutable: true as const }
}

describe('v0.67B1 versioned authoritative contracts', () => {
  it('represents S01 as a valid BBL package and truth without Controlled Lie', () => {
    const pkg = bblPackage()
    const truth = bblTruth()
    expect(validateAuthoritativeGamePackageV2(pkg)).toMatchObject({ valid: true })
    expect(validateGameScenarioTruthV2(truth)).toMatchObject({ valid: true })
    expect(pkg.sourceKind).toBe('BBL_SCENARIO')
    expect(pkg.sourcePayload).not.toHaveProperty('controlledLie')
    expect(truth.payload).not.toHaveProperty('lies')
    expect(truth.payload.facts).toHaveLength(10)
  })

  it('accepts a personalized V2 shape while preserving its legacy semantics', () => {
    const base = { contractVersion: 'authoritative-game-package-v2' as const, gameId: 'game-1', sourceKind: 'PERSONALIZED' as const, sourceLineage: { sourceKind: 'PERSONALIZED' as const, sourceId: 'candidate-1', sourceVersion: 1, sourceFingerprint: 'candidate:1' }, roleBindings: bindings, investigationRuntimePlan: { ...runtimePlan, sourceKind: 'LEGACY_PERSONALIZED' as const, sourceFingerprint: 'legacy-plan:1' }, distributionPlanRef: 'distribution:1', releasePlanRef: 'release:1', playerSafeCatalog: { gameId: 'game-1', catalogFingerprint: 'catalog:1', semanticFingerprint: 'catalog-semantic:1', entryCount: 1, contentVersion: 'legacy-v1' }, sourcePayload: { sourceKind: 'PERSONALIZED' as const, controlledLieRef: 'controlled-lie:1', controlledLie: { id: 'cl:1', truthAtom: { atomId: 'truth', key: 'k', value: 'a', valueType: 'STRING' as const, transformable: true }, falseAtom: { atomId: 'false', key: 'k', value: 'b', valueType: 'STRING' as const, transformable: true } }, investigationPairRef: 'pair:1', legacyFragmentGraphRef: 'graph:1', decisiveDimension: 'k', legacySourceFingerprint: 'legacy:1' }, status: 'READY_FOR_PUBLICATION' as const, immutable: true as const }
    const value = { ...base, fingerprint: authoritativePackageV2Fingerprint(base) }
    expect(validateAuthoritativeGamePackageV2(value)).toMatchObject({ valid: true })
    expect(value.sourcePayload.controlledLie.truthAtom.value).toBe('a')
  })

  it('rejects mixed source payloads, missing BBL secret and invalid version', () => {
    const pkg = bblPackage()
    expect(validateAuthoritativeGamePackageV2({ ...pkg, contractVersion: 'authoritative-game-package-v1' } as never).valid).toBe(false)
    expect(validateAuthoritativeGamePackageV2({ ...pkg, sourcePayload: { ...pkg.sourcePayload, controlledLie: {} } } as never).valid).toBe(false)
    expect(validateGameScenarioTruthV2({ ...bblTruth(), payload: { ...bblTruth().payload, secret: undefined } } as never).valid).toBe(false)
  })

  it('includes source kind in identity but excludes presentation-only top-level copy', () => {
    const pkg = bblPackage()
    expect(authoritativePackageV2Fingerprint({ ...pkg, sourceKind: 'PERSONALIZED', sourceLineage: { ...pkg.sourceLineage, sourceKind: 'PERSONALIZED' }, sourcePayload: { sourceKind: 'PERSONALIZED', controlledLieRef: 'x', controlledLie: pkg.sourcePayload as never, investigationPairRef: 'p', legacyFragmentGraphRef: 'g', decisiveDimension: 'd', legacySourceFingerprint: 'l' } } as never)).not.toBe(pkg.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...pkg, title: 'copy-only' } as never).replace('authoritative-game-package-v2:', '')).toBe(pkg.fingerprint.replace('authoritative-game-package-v2:', ''))
    const truth = bblTruth()
    expect(gameScenarioTruthV2Fingerprint({ ...truth, title: 'copy-only' } as never).replace('game-scenario-truth-v2:', '')).toBe(truth.truthFingerprint.replace('game-scenario-truth-v2:', ''))
  })
})
