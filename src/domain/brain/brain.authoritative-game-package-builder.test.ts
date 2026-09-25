import { describe, expect, it } from 'vitest'
import { createScenarioAuthorityCandidate } from '../scenario/scenario.authority-candidate'
import { S01_LA_BUSTA_APERTA } from '../scenario/scenario.canonical'
import { createS01ScenarioInvestigationGraph } from '../scenario/scenario.investigation-graph'
import { createS01ScenarioPlayerEvidenceBlueprint } from '../scenario/scenario.player-evidence-blueprint'
import { createS01ScenarioMissionBlueprint } from '../scenario/scenario.mission-blueprint'
import { adaptScenarioPlayerEvidenceBlueprintToCanonicalV2 } from './brain.canonical-player-evidence-catalog-v2'
import { authoritativePackageV2Fingerprint, validateAuthoritativeGamePackageV2, type BblScenarioPackagePayloadV2 } from './brain.authoritative-contract-v2'
import { buildAuthoritativeGamePackageV2 } from './brain.authoritative-game-package-builder'
import type { ScenarioInstance } from '../scenario/scenario.types'

function input() {
  const instance: ScenarioInstance = {
    gameId: 'game-s01', template: S01_LA_BUSTA_APERTA,
    playerIds: ['liar', 'accomplice', 'scapegoat', 'investigator'],
    roleBindings: [
      { gameId: 'game-s01', playerId: 'liar', role: 'LIAR' },
      { gameId: 'game-s01', playerId: 'accomplice', role: 'ACCOMPLICE' },
      { gameId: 'game-s01', playerId: 'scapegoat', role: 'SCAPEGOAT' },
      { gameId: 'game-s01', playerId: 'investigator', role: 'INVESTIGATOR' },
    ],
    liarPlayerId: 'liar', accomplicePlayerId: 'accomplice', scapegoatPlayerId: 'scapegoat',
    truth: { facts: S01_LA_BUSTA_APERTA.truthDefinition.facts, concealedActionFactId: 'F03_LIAR_OPENS_EARLY', actorPlayerId: 'liar', secret: S01_LA_BUSTA_APERTA.hiddenSecret, gainedAdvantage: S01_LA_BUSTA_APERTA.truthDefinition.gainedAdvantage, motive: S01_LA_BUSTA_APERTA.liarMotive, reconstruction: { ...S01_LA_BUSTA_APERTA.truthDefinition.reconstruction, who: { role: 'LIAR', playerId: 'liar' } } },
    immutable: true,
  }
  const candidate = createScenarioAuthorityCandidate(instance)
  if (!candidate.valid) throw new Error(candidate.violations.join(','))
  const graph = createS01ScenarioInvestigationGraph(candidate.candidate)
  if (!graph.valid) throw new Error(graph.violations.join(','))
  const evidence = createS01ScenarioPlayerEvidenceBlueprint(graph.value.graph, graph.value.releasePlan, graph.value.distributionPlan)
  if (!evidence.valid) throw new Error(evidence.violations.join(','))
  const catalog = adaptScenarioPlayerEvidenceBlueprintToCanonicalV2({ blueprint: evidence.blueprint, graph: graph.value.graph, releasePlan: graph.value.releasePlan })
  if (!catalog.valid) throw new Error(catalog.violations.join(','))
  const missions = createS01ScenarioMissionBlueprint(candidate.candidate, graph.value.graph, evidence.blueprint)
  if (!missions.valid) throw new Error(missions.violations.join(','))
  return { candidate: candidate.candidate, investigation: graph.value, catalog: catalog.catalog, missionBlueprint: missions.blueprint }
}

describe('v0.70 Authoritative Game Package V2 builder', () => {
  it('builds a complete deterministic READY_FOR_PUBLICATION BBL S01 package', () => {
    const value = input()
    const result = buildAuthoritativeGamePackageV2(value)
    expect(result.valid).toBe(true)
    if (result.valid) {
      const payload = result.package.sourcePayload as BblScenarioPackagePayloadV2
      expect(result.package.status).toBe('READY_FOR_PUBLICATION')
      expect(result.package.sourceKind).toBe('BBL_SCENARIO')
      expect(payload.scenarioFactRefs).toHaveLength(10)
      expect(payload.scenarioAuthorityCandidateRef.candidateFingerprint).toBe(value.candidate.scenarioFingerprint)
      expect(payload.canonicalPlayerEvidenceCatalogRef.catalogFingerprint).toBe(value.catalog.catalogFingerprint)
      expect(payload.canonicalPlayerEvidenceCatalogRef.entryCount).toBe(10)
      expect(payload.scenarioMissionBlueprintRef.semanticMissionIds).toHaveLength(15)
      expect(payload.scenarioMissionBlueprintRef.missionSemantics).toHaveLength(15)
      expect(payload.scenarioMissionBlueprintRef.missionSemantics[0]).toHaveProperty('allowedPhase')
      expect(payload.finalTheoryBlueprint?.contractVersion).toBe('final-theory-blueprint-v2')
      expect(payload.finalTheoryBlueprint?.whatChoices).toHaveLength(4)
      expect(validateAuthoritativeGamePackageV2(result.package)).toMatchObject({ valid: true })
      expect(authoritativePackageV2Fingerprint({ ...result.package, fingerprint: undefined } as never)).toBe(result.package.fingerprint)
    }
  })

  it('is deterministic and package identity changes with authoritative semantic input', () => {
    const value = input()
    const first = buildAuthoritativeGamePackageV2(value)
    const second = buildAuthoritativeGamePackageV2(value)
    expect(first).toEqual(second)
    if (first.valid) {
      const changed = buildAuthoritativeGamePackageV2({ ...value, missionBlueprint: { ...value.missionBlueprint, entries: value.missionBlueprint.entries.slice(1) } })
      expect(changed.valid).toBe(false)
    }
  })

  it('fails closed on mixed Game/scenario lineage and invalid dependencies', () => {
    const value = input()
    expect(buildAuthoritativeGamePackageV2({ ...value, catalog: { ...value.catalog, gameId: 'other-game' } }).valid).toBe(false)
    expect(buildAuthoritativeGamePackageV2({ ...value, missionBlueprint: { ...value.missionBlueprint, graphFingerprint: 'other-graph' } }).valid).toBe(false)
    const invalidRelease = { ...value.investigation.releasePlan, completeReconstructionBeforeDeliberation: true as never }
    expect(buildAuthoritativeGamePackageV2({ ...value, investigation: { ...value.investigation, releasePlan: invalidRelease } }).valid).toBe(false)
    expect(buildAuthoritativeGamePackageV2({ ...value, investigation: { ...value.investigation, graph: { ...value.investigation.graph, source: { ...value.investigation.graph.source, templateId: 'OTHER' } } } }).valid).toBe(false)
    expect(buildAuthoritativeGamePackageV2({ ...value, catalog: { ...value.catalog, entries: value.catalog.entries.slice(1) } }).valid).toBe(false)
    expect(buildAuthoritativeGamePackageV2({ ...value, missionBlueprint: { ...value.missionBlueprint, entries: value.missionBlueprint.entries.slice(1) } }).valid).toBe(false)
    expect(buildAuthoritativeGamePackageV2({ ...value, candidate: { ...value.candidate, roleBindings: value.candidate.roleBindings.map((binding) => binding.role === 'LIAR' ? { ...binding, playerId: 'wrong-player' } : binding) } }).valid).toBe(false)
  })

  it('keeps package identity semantic: presentation copy does not change it, domain semantics do', () => {
    const value = input()
    const result = buildAuthoritativeGamePackageV2(value)
    if (!result.valid) throw new Error(result.violations.join(','))
    const base = result.package
    const payload = base.sourcePayload as BblScenarioPackagePayloadV2
    const presentationOnly = { ...base, playerSafeCatalog: { ...base.playerSafeCatalog, catalogFingerprint: 'presentation-only-catalog' }, sourcePayload: { ...payload, canonicalPlayerEvidenceCatalogRef: { ...payload.canonicalPlayerEvidenceCatalogRef, catalogFingerprint: 'presentation-only-catalog' } } }
    expect(authoritativePackageV2Fingerprint(presentationOnly)).toBe(base.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...base, sourcePayload: { ...payload, secret: { ...payload.secret, action: 'OTHER_ACTION' } } })).not.toBe(base.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...base, roleBindings: [...base.roleBindings].reverse() })).toBe(base.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...base, roleBindings: base.roleBindings.map((binding) => binding.role === 'LIAR' ? { ...binding, playerId: 'other-liar' } : binding) })).not.toBe(base.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...base, sourcePayload: { ...payload, scenarioMissionBlueprintRef: { ...payload.scenarioMissionBlueprintRef, missionSemantics: payload.scenarioMissionBlueprintRef.missionSemantics.map((mission) => mission.semanticMissionId === payload.scenarioMissionBlueprintRef.semanticMissionIds[0] ? { ...mission, targetConstraint: 'NONE' } : mission) } } })).not.toBe(base.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...base, sourcePayload: { ...payload, scenarioDistributionPlan: { ...payload.scenarioDistributionPlan, assignments: [...payload.scenarioDistributionPlan.assignments].reverse() } } })).not.toBe(base.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...base, sourcePayload: { ...payload, scenarioReleasePlan: { ...payload.scenarioReleasePlan, cumulativeExposure: [...payload.scenarioReleasePlan.cumulativeExposure].reverse() } } })).not.toBe(base.fingerprint)
    expect(authoritativePackageV2Fingerprint({ ...base, sourcePayload: { ...payload, finalTheoryBlueprint: { ...payload.finalTheoryBlueprint!, correctWhyChoiceId: payload.finalTheoryBlueprint!.whatChoices[0]!.id } } })).not.toBe(base.fingerprint)
  })

  it('keeps runtime Mission instances outside the immutable package', () => {
    const value = input()
    const result = buildAuthoritativeGamePackageV2(value)
    if (result.valid) {
      expect(result.package.sourcePayload).not.toHaveProperty('brain_missions')
      expect(result.package.sourcePayload).not.toHaveProperty('activeMissions')
    }
  })

  it('keeps V2 identity stable across JSON object key ordering', () => {
    const value = input()
    const result = buildAuthoritativeGamePackageV2(value)
    if (!result.valid) throw new Error(result.violations.join(','))
    const roundTrip = JSON.parse(JSON.stringify(result.package)) as typeof result.package
    const payload = roundTrip.sourcePayload as BblScenarioPackagePayloadV2
    const reordered = { ...roundTrip, sourcePayload: Object.fromEntries(Object.entries(payload).reverse()) }
    expect(authoritativePackageV2Fingerprint({ ...reordered, fingerprint: undefined } as never)).toBe(result.package.fingerprint)
  })
})
