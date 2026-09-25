import { describe, expect, it } from 'vitest'
import { createScenarioAuthorityCandidate } from './scenario.authority-candidate'
import { S01_LA_BUSTA_APERTA } from './scenario.canonical'
import { createS01ScenarioInvestigationGraph } from './scenario.investigation-graph'
import {
  createS01ScenarioPlayerEvidenceBlueprint,
  createScenarioPlayerEvidenceBlueprint,
  scenarioPlayerEvidenceBlueprintFingerprint,
  scenarioPlayerEvidenceSemanticId,
  validateScenarioPlayerEvidenceBlueprint,
  type ScenarioPlayerEvidenceProjection,
} from './scenario.player-evidence-blueprint'
import type { ScenarioInstance } from './scenario.types'

function graphOutput() {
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
  return graph.value
}

function blueprint() {
  const output = graphOutput()
  const result = createS01ScenarioPlayerEvidenceBlueprint(output.graph, output.releasePlan, distributionReadyPlan(output))
  if (!result.valid) throw new Error(result.violations.join(','))
  expect(result.valid).toBe(true)
  return result.blueprint
}

function distributionReadyPlan(output: ReturnType<typeof graphOutput>) {
  return {
    ...output.distributionPlan,
    assignments: output.distributionPlan.assignments.map((assignment) => ({
      ...assignment,
      audience: { ...assignment.audience, audienceRef: assignment.informationUnitId === 's01-a-access-distinction' ? 'SCENARIO_PATH_A' : assignment.informationUnitId === 's01-a-concealment' ? 'SCENARIO_PATH_B' : assignment.audience.audienceRef },
    })),
  }
}

function projections() {
  const output = graphOutput()
  const result = createS01ScenarioPlayerEvidenceBlueprint(output.graph, output.releasePlan, distributionReadyPlan(output))
  if (!result.valid) throw new Error(result.violations.join(','))
  return { output, blueprint: result.blueprint }
}

describe('v0.67C BBL Scenario Player Evidence Blueprint', () => {
  it('creates a complete S01 player-safe evidence set from the validated graph', () => {
    const value = blueprint()
    expect(value.entries).toHaveLength(10)
    expect(value.entries.every((entry) => entry.sourceScenarioFactRefs.length > 0)).toBe(true)
    expect(value.entries.some((entry) => entry.pathMembership.includes('PATH_A'))).toBe(true)
    expect(value.entries.some((entry) => entry.pathMembership.includes('PATH_B'))).toBe(true)
    expect(value.entries.every((entry) => !/(HARD|SOFT|NOISE|F01|FINGERPRINT|PATH_A|WHO|WHAT|WHY|LIAR|SCAPEGOAT)/i.test(entry.playerSafeContent.text))).toBe(true)
    expect(value.entries.every((entry) => !/testimonianza|testimony/i.test(entry.playerSafeContent.text))).toBe(true)
  })

  it('projects truthful Italian content for both paths without exposing the final answer', () => {
    const value = blueprint()
    const byUnit = new Map(value.entries.map((entry) => [entry.semantic.contentKey, entry.playerSafeContent.text]))
    expect(byUnit.get('AUTHORIZED_MATERIAL_INTERACTION')).toContain('materiale BBL autorizzato')
    expect(byUnit.get('ACCESS_COMPARISON')).toContain('distinguibili')
    expect(byUnit.get('ADVANTAGE_OBTAINED')).toContain('Round 1')
    expect(byUnit.get('SAME_UNAUTHORIZED_ACCESS')).toContain('stessa azione non autorizzata')
    expect(value.entries.every((entry) => entry.reasoningContribution.length < 3)).toBe(true)
    expect(value.entries.every((entry) => !/chiunque.*LIAR|Player.*ha aperto|bugiardo/i.test(entry.playerSafeContent.text))).toBe(true)
  })

  it('enforces actual cumulative exposure safety and final solvability', () => {
    const value = blueprint()
    expect(value.cumulativeExposure.map((boundary) => boundary.completeReconstructionAvailable)).toEqual([false, false, false, true])
    expect(value.cumulativeExposure[0]?.exposedEvidenceIds.length).toBe(3)
    expect(value.cumulativeExposure[1]?.exposedEvidenceIds.length).toBe(4)
    expect(value.cumulativeExposure[2]?.exposedEvidenceIds.length).toBe(6)
    expect(value.cumulativeExposure[3]?.exposedEvidenceIds.length).toBe(10)
  })

  it('proves distribution readiness through the existing ScenarioDistributionPlan', () => {
    const value = blueprint()
    expect(value.distributionReadiness.pathARepresented).toBe(true)
    expect(value.distributionReadiness.pathBRepresented).toBe(true)
    expect(value.distributionReadiness.decisiveInformationSplit).toBe(true)
    expect(value.distributionReadiness.scapegoatAmbiguityAudienceCount).toBeGreaterThan(1)
    expect(value.distributionReadiness.requiresCrossAudienceInteraction).toBe(true)
  })

  it('keeps access distinction atomic with exact lineage and deterministic semantic identities', () => {
    const value = blueprint()
    const context = value.entries.find((entry) => entry.semantic.contentKey === 'AUTHORIZED_ACCESS_CONTEXT')!
    const comparison = value.entries.find((entry) => entry.semantic.contentKey === 'ACCESS_COMPARISON')!
    expect(context.sourceInformationUnitId).toBe('s01-a-access-distinction')
    expect(context.sourceScenarioFactRefs.map((ref) => ref.factId)).toEqual(['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION'])
    expect(comparison.sourceScenarioFactRefs.map((ref) => ref.factId)).toEqual(['F10_ACCESS_IS_DISTINGUISHABLE'])
    expect(context.semantic.semanticEvidenceId).not.toBe(comparison.semantic.semanticEvidenceId)
    expect(value.entries.filter((entry) => entry.sourceInformationUnitId === 's01-a-access-distinction')).toHaveLength(2)
    expect(value.entries.find((entry) => entry.semantic.contentKey === 'AUTHORIZED_ACCESS_CONTEXT')?.distributionEligibility).toEqual([{ audienceRef: 'SCENARIO_TABLE_2' }])
    expect(value.entries.find((entry) => entry.semantic.contentKey === 'ACCESS_COMPARISON')?.distributionEligibility).toEqual([{ audienceRef: 'SCENARIO_TABLE_4' }])
  })

  it('accepts the v0.67B plan after the blueprint splits SCAPEGOAT semantics', () => {
    const output = graphOutput()
    const result = createS01ScenarioPlayerEvidenceBlueprint(output.graph, output.releasePlan, output.distributionPlan)
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.blueprint.distributionReadiness.audienceCount).toBe(5)
      expect(result.blueprint.distributionReadiness.audienceRefs).toEqual(expect.arrayContaining([
        'SCENARIO_TABLE_1', 'SCENARIO_TABLE_2', 'SCENARIO_TABLE_3', 'SCENARIO_TABLE_4', 'SCENARIO_TABLE_5',
      ]))
    }
  })

  it('rejects unknown units, unsupported wording, fictional testimony, and direct solutions', () => {
    const { output } = projections()
    const base = output.graph.units.map((unit) => ({ sourceInformationUnitId: unit.unitId, contentKey: 'RESERVED_MATERIAL_EXISTS' as const, pathMembership: [] as const }))
    const plan = distributionReadyPlan(output)
    const unknown = createScenarioPlayerEvidenceBlueprint({ graph: output.graph, releasePlan: output.releasePlan, distributionPlan: plan, projections: [...base, { sourceInformationUnitId: 'missing', contentKey: 'RESERVED_MATERIAL_EXISTS', pathMembership: [] }] })
    expect(unknown.valid).toBe(false)
    if (!unknown.valid) expect(unknown.violations).toContain('UNKNOWN_INFORMATION_UNIT')
    const unsupported: ScenarioPlayerEvidenceProjection[] = base.map((projection, index) => index === 0 ? { ...projection, text: 'Una testimonianza verificata riporta che Player liar ha aperto la busta per conservare il vantaggio.' } : projection)
    const invalid = createScenarioPlayerEvidenceBlueprint({ graph: output.graph, releasePlan: output.releasePlan, distributionPlan: plan, projections: unsupported })
    expect(invalid.valid).toBe(false)
    if (!invalid.valid) expect(invalid.violations).toEqual(expect.arrayContaining(['UNSUPPORTED_CONTENT_PROJECTION', 'FICTIONAL_TESTIMONY', 'DIRECT_SOLUTION']))
  })

  it('keeps scapegoat ambiguity true and rejects false scapegoat implication', () => {
    const value = blueprint()
    const early = value.entries.find((entry) => entry.sourceInformationUnitId === 's01-a-authorized-scapegoat')!
    const later = value.entries.find((entry) => entry.semantic.contentKey === 'ACCESS_COMPARISON')!
    expect(early.playerSafeContent.text).toContain('autorizzato')
    expect(early.playerSafeContent.text).not.toContain('innocente')
    expect(later.playerSafeContent.text).toContain('distinguibili')
    const { output } = projections()
    const plan = distributionReadyPlan(output)
    const bad = output.graph.units.map((unit) => ({ sourceInformationUnitId: unit.unitId, contentKey: unit.unitId === 's01-a-authorized-scapegoat' ? 'UNAUTHORIZED_OPENING' as const : ({
      's01-a-context': 'RESERVED_MATERIAL_EXISTS', 's01-a-unauthorized-open': 'UNAUTHORIZED_OPENING', 's01-a-access-distinction': 'AUTHORIZED_ACCESS_DISTINCTION', 's01-a-concealment': 'ADVANTAGE_CONCEALED', 's01-b-advantage-exists': 'ADVANTAGE_EXISTS', 's01-b-advantage-obtained': 'ADVANTAGE_OBTAINED', 's01-b-concealment': 'ADVANTAGE_CONCEALED', 's01-b-actor': 'SAME_UNAUTHORIZED_ACCESS',
    } as Record<string, ScenarioPlayerEvidenceProjection['contentKey']>)[unit.unitId], pathMembership: [] as const }))
    const invalid = createScenarioPlayerEvidenceBlueprint({ graph: output.graph, releasePlan: output.releasePlan, distributionPlan: plan, projections: bad })
    expect(invalid.valid).toBe(false)
    if (!invalid.valid) expect(invalid.violations).toContain('UNSUPPORTED_CONTENT_PROJECTION')
  })

  it('keeps semantic IDs stable for presentation-only changes and changes them for semantic changes', () => {
    const value = blueprint()
    const entry = value.entries[0]!
    const semanticBase = { contentKey: entry.semantic.contentKey, claim: entry.semantic.claim, sourceInformationUnitId: entry.semantic.sourceInformationUnitId, sourceScenarioFactRefs: entry.semantic.sourceScenarioFactRefs, reasoningContribution: entry.semantic.reasoningContribution, decisive: entry.semantic.decisive, earliestRelease: entry.semantic.earliestRelease, pathMembership: entry.semantic.pathMembership }
    const alteredPresentation = { ...value, entries: [{ ...entry, playerSafeContent: { text: `${entry.playerSafeContent.text} `, presentationVersion: 'it-v2' } }, ...value.entries.slice(1)] }
    expect(scenarioPlayerEvidenceBlueprintFingerprint(alteredPresentation)).toBe(value.fingerprint)
    expect(scenarioPlayerEvidenceSemanticId(semanticBase)).toBe(entry.semantic.semanticEvidenceId)
    expect(scenarioPlayerEvidenceSemanticId({ ...semanticBase, sourceInformationUnitId: 'changed-unit' })).not.toBe(entry.semantic.semanticEvidenceId)
    expect(validateScenarioPlayerEvidenceBlueprint(value)).toEqual([])
  })

  it('preserves graph lineage and rejects a tampered blueprint fingerprint', () => {
    const value = blueprint()
    expect(value.graphFingerprint).toMatch(/^scenario-investigation-graph:/)
    expect(validateScenarioPlayerEvidenceBlueprint(value)).toEqual([])
    expect(validateScenarioPlayerEvidenceBlueprint({ ...value, fingerprint: 'tampered' })).toContain('BLUEPRINT_FINGERPRINT_INVALID')
  })
})
