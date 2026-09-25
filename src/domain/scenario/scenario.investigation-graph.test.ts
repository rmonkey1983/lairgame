import { describe, expect, it } from 'vitest'
import { createScenarioAuthorityCandidate } from './scenario.authority-candidate'
import { S01_LA_BUSTA_APERTA } from './scenario.canonical'
import {
  createS01ScenarioInvestigationGraph,
  createScenarioInvestigationGraph,
  scenarioInvestigationGraphFingerprint,
  validateScenarioInvestigationGraph,
  type ScenarioGraphDerivation,
  type ScenarioGraphUnit,
  type ScenarioInvestigationPath,
} from './scenario.investigation-graph'
import type { ScenarioInstance } from './scenario.types'

function candidate() {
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
    truth: {
      facts: S01_LA_BUSTA_APERTA.truthDefinition.facts,
      concealedActionFactId: 'F03_LIAR_OPENS_EARLY', actorPlayerId: 'liar', secret: S01_LA_BUSTA_APERTA.hiddenSecret,
      gainedAdvantage: S01_LA_BUSTA_APERTA.truthDefinition.gainedAdvantage, motive: S01_LA_BUSTA_APERTA.liarMotive,
      reconstruction: { ...S01_LA_BUSTA_APERTA.truthDefinition.reconstruction, who: { role: 'LIAR', playerId: 'liar' } },
    }, immutable: true,
  }
  const result = createScenarioAuthorityCandidate(instance)
  if (!result.valid) throw new Error(result.violations.join(','))
  return result.candidate
}

function graph() {
  const result = createS01ScenarioInvestigationGraph(candidate())
  if (!result.valid) throw new Error(result.violations.join(','))
  expect(result.valid).toBe(true)
  return result.value
}

describe('v0.67B ScenarioInvestigationGraph', () => {
  it('builds the S01 graph and all downstream domain outputs', () => {
    const output = graph()
    expect(output.graph.source).toEqual({ type: 'BBL_SCENARIO', templateId: 'S01', templateVersion: 1 })
    expect(output.graph.target.targetKind).toBe('SCENARIO_SECRET_RECONSTRUCTION')
    expect(output.graph.units.every((unit) => unit.sourceRefs.every((source) => source.sourceKind === 'BBL_SCENARIO'))).toBe(true)
    expect(output.resiliencePlan.coveredDimensions).toEqual(['WHO', 'WHAT', 'WHY'])
    expect(output.resiliencePlan.paths).toHaveLength(2)
    expect(output.releasePlan.completeReconstructionBeforeDeliberation).toBe(false)
    expect(output.releasePlan.cumulativeExposure.at(-1)?.completeReconstructionAvailable).toBe(true)
    expect(output.runtimePlan.sourceKind).toBe('BBL_SCENARIO')
    expect(output.runtimePlan.target.dimensions).toEqual(['WHO', 'WHAT', 'WHY'])
  })

  it('keeps Path A access/authorization and Path B information advantage independent', () => {
    const output = graph()
    const [access, advantage] = output.graph.paths
    expect(access.label).toBe('ACCESS_AUTHORIZATION')
    expect(access.independenceGroup).toBe('ACCESS_AUTHORIZATION')
    expect(access.supports).toEqual(['WHO', 'WHAT', 'WHY'])
    expect(advantage.label).toBe('INFORMATION_ADVANTAGE')
    expect(advantage.independenceGroup).toBe('INFORMATION_ADVANTAGE')
    expect(advantage.supports).toEqual(['WHO', 'WHAT', 'WHY'])
    expect(access.decisiveUnitIds.filter((unitId) => advantage.decisiveUnitIds.includes(unitId))).toHaveLength(0)
    expect(output.graph.units.find((unit) => unit.unitId === 's01-a-authorized-scapegoat')?.claim).toBe('AUTHORIZED_MATERIAL_INTERACTION')
    expect(output.graph.units.find((unit) => unit.unitId === 's01-a-authorized-scapegoat')?.strength).toBe('NOISE')
  })

  it('uses only S01 facts, preserves scapegoat ambiguity, and excludes private accomplice knowledge', () => {
    const output = graph()
    const ids = output.graph.factRefs.map((factRef) => factRef.factId)
    expect(ids).toHaveLength(10)
    expect(ids).toContain('F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION')
    expect(ids).toContain('F09_SCAPEGOAT_ACTION_IS_NOT_SECRET')
    expect(ids).toContain('F10_ACCESS_IS_DISTINGUISHABLE')
    expect(output.graph.units.some((unit) => unit.claim === 'UNAUTHORIZED_SECRET_ACCESS' && unit.sourceRefs.some((source) => source.sourceKind === 'BBL_SCENARIO' && source.factRef.factId.startsWith('F08')))).toBe(false)
    expect(output.graph.units.some((unit) => unit.sourceRefs.some((source) => source.sourceKind === 'BBL_SCENARIO' && source.factRef.factId === 'F03_LIAR_OPENS_EARLY'))).toBe(true)
    expect(output.graph.units.some((unit) => unit.claim === 'LIAR_IS_SECRET_ACTOR')).toBe(true)
  })

  it('rejects unknown refs, unsupported derivations, missing coverage, fragile paths, and full-answer units', () => {
    const valid = graph().graph
    const badUnit: ScenarioGraphUnit = { ...valid.units[0], unitId: 'bad-unit', reasoningContribution: ['WHO', 'WHAT', 'WHY'], sourceRefs: [{ sourceKind: 'BBL_SCENARIO', factRef: { type: 'SCENARIO_FACT', factId: 'UNKNOWN' } }] }
    const badDerivation: ScenarioGraphDerivation = { ...valid.derivations[0], derivationId: 'bad-derivation', type: 'ADVANTAGE_LINK', sourceFactRefs: [{ type: 'SCENARIO_FACT', factId: 'UNKNOWN' }] }
    const badPath: ScenarioInvestigationPath = { ...valid.paths[0], pathId: 'bad-path', informationUnitIds: ['bad-unit'], derivationIds: ['bad-derivation'] }
    const invalid = createScenarioInvestigationGraph({ candidate: candidate(), target: valid.target, units: [...valid.units, badUnit], derivations: [...valid.derivations, badDerivation], paths: [...valid.paths, badPath] })
    expect(invalid.valid).toBe(false)
    if (invalid.valid) throw new Error('expected invalid graph')
    expect(invalid.violations).toEqual(expect.arrayContaining(['UNKNOWN_FACT_REF', 'UNSUPPORTED_DERIVATION', 'FULL_ANSWER_IN_SINGLE_UNIT']))
  })

  it('rejects an early complete path and a false scapegoat guilt assertion', () => {
    const valid = graph().graph
    const earlyPath = { ...valid.paths[1], pathId: 'early', informationUnitIds: valid.paths[1].informationUnitIds.filter((unitId) => unitId !== 's01-b-actor'), decisiveUnitIds: ['s01-b-advantage-obtained'], completeReconstructionReachable: true }
    const early = createScenarioInvestigationGraph({ candidate: candidate(), target: valid.target, units: valid.units, derivations: valid.derivations, paths: [valid.paths[0], earlyPath] })
    expect(early.valid).toBe(false)
    const scapegoat = { ...valid.units[1], unitId: 'false-scapegoat', claim: 'UNAUTHORIZED_SECRET_ACCESS' as const, reasoningContribution: ['WHAT'] as const }
    const falseGuilt = createScenarioInvestigationGraph({ candidate: candidate(), target: valid.target, units: [...valid.units, scapegoat], derivations: valid.derivations, paths: valid.paths })
    expect(falseGuilt.valid).toBe(false)
    if (!falseGuilt.valid) expect(falseGuilt.violations).toContain('FALSE_SCAPEGOAT_GUILT')
  })

  it('is deterministic and presentation copy does not affect identity', () => {
    const first = graph()
    const second = graph()
    expect(second.graph.fingerprint).toBe(first.graph.fingerprint)
    const changed = { ...first.graph.units[0], label: 'copy-only' }
    const withCopy = { ...first.graph, units: [changed, ...first.graph.units.slice(1)] }
    const { fingerprint, ...withoutFingerprint } = withCopy
    expect(scenarioInvestigationGraphFingerprint(withoutFingerprint)).toBe(fingerprint)
  })

  it('validates the immutable graph and detects fingerprint tampering', () => {
    const output = graph()
    expect(validateScenarioInvestigationGraph(output.graph)).toEqual([])
    expect(validateScenarioInvestigationGraph({ ...output.graph, fingerprint: 'tampered' })).toContain('FINGERPRINT_INVALID')
  })
})
