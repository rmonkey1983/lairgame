import { describe, expect, it } from 'vitest'
import { createScenarioAuthorityCandidate } from './scenario.authority-candidate'
import { S01_LA_BUSTA_APERTA } from './scenario.canonical'
import { createS01ScenarioInvestigationGraph } from './scenario.investigation-graph'
import { createS01ScenarioPlayerEvidenceBlueprint } from './scenario.player-evidence-blueprint'
import {
  createS01ScenarioMissionBlueprint,
  createScenarioMissionBlueprint,
  getS01ScenarioMissionDefinitions,
  scenarioMissionBlueprintFingerprint,
  scenarioMissionSemanticId,
  validateScenarioMissionBlueprint,
  type ScenarioMissionDefinition,
} from './scenario.mission-blueprint'
import type { ScenarioInstance } from './scenario.types'

function source() {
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
  return { candidate: candidate.candidate, output: graph.value, evidence: evidence.blueprint }
}

function blueprint() {
  const value = source()
  const result = createS01ScenarioMissionBlueprint(value.candidate, value.output.graph, value.evidence)
  if (!result.valid) throw new Error(result.violations.join(','))
  return result.blueprint
}

describe('v0.68 BBL Scenario Mission Blueprint', () => {
  it('creates a valid deterministic S01 catalog without persistence or activation', () => {
    const value = blueprint()
    expect(value.entries).toHaveLength(15)
    expect(value.entries.every((entry) => entry.completionOwner === 'STAFF_CONFIRMED')).toBe(true)
    expect(value.entries.every((entry) => entry.targetType !== 'NONE' || entry.targetConstraint === 'NONE')).toBe(true)
    expect(validateScenarioMissionBlueprint(value)).toEqual([])
  })

  it('covers both paths, shared reasoning, five tables, and cross-table behavior', () => {
    const value = blueprint()
    expect(value.pathCoverage).toEqual({ pathA: true, pathB: true, shared: true })
    expect(value.crossTableInteractionRequired).toBe(true)
    expect(value.supportedTableRefs).toHaveLength(5)
    expect(value.entries.some((entry) => entry.path === 'PATH_A')).toBe(true)
    expect(value.entries.some((entry) => entry.path === 'PATH_B')).toBe(true)
    expect(value.entries.some((entry) => entry.path === 'SHARED' && entry.targetType === 'TABLE')).toBe(true)
    expect(value.entries.every((entry) => entry.supportedTableRefs.length === 5)).toBe(true)
  })

  it('keeps role pools overlapping so mission patterns do not expose a role', () => {
    const value = blueprint()
    expect(value.entries.every((entry) => entry.eligibleRoles.length >= 2)).toBe(true)
    expect(new Set(value.entries.flatMap((entry) => entry.eligibleRoles))).toEqual(new Set(['LIAR', 'ACCOMPLICE', 'SCAPEGOAT', 'INVESTIGATOR']))
    expect(value.entries.filter((entry) => entry.eligibleRoles.includes('LIAR')).length).toBeGreaterThan(1)
    expect(value.entries.filter((entry) => entry.eligibleRoles.includes('SCAPEGOAT')).length).toBeGreaterThan(1)
  })

  it('keeps player copy behavioral, safe, and free of hidden Evidence or role labels', () => {
    const value = blueprint()
    expect(value.entries.every((entry) => !/(F0[1-9]|F10|PATH_A|PATH_B|LIAR|ACCOMPLICE|SCAPEGOAT|INVESTIGATOR|fingerprint|database|ControlledLie)/i.test(entry.playerSafeContent.text))).toBe(true)
    expect(value.entries.every((entry) => !/(testimonianza|fingi|recita|accusa|obbliga|minaccia|tocca|ruba)/i.test(entry.playerSafeContent.text))).toBe(true)
    expect(value.entries.every((entry) => entry.supportsDimensions.length < 3)).toBe(true)
  })

  it('does not reference Evidence released after the Mission phase', () => {
    const value = blueprint()
    expect(value.entries.filter((entry) => entry.allowedPhase === 'DISCOVERY').every((entry) => !entry.relatedEvidenceContentKeys.includes('ACCESS_COMPARISON'))).toBe(true)
    expect(value.entries.filter((entry) => entry.allowedPhase === 'PRESSURE').every((entry) => !entry.relatedEvidenceContentKeys.includes('ACCESS_COMPARISON'))).toBe(true)
    expect(value.entries.filter((entry) => entry.allowedPhase === 'DELIBERATION').some((entry) => entry.relatedEvidenceContentKeys.includes('ACCESS_COMPARISON'))).toBe(true)
  })

  it('rejects scripted dialogue, forced falsehood, future Evidence, invalid targets, and unsafe pressure', () => {
    const value = source()
    const base = getS01ScenarioMissionDefinitions()[0]
    const invalid: ScenarioMissionDefinition = { ...base, text: 'Di\' che non hai aperto la busta e accusa il bugiardo.', targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'DISCOVERY', relatedInformationUnitIds: ['s01-a-access-distinction'], relatedEvidenceContentKeys: ['ACCESS_COMPARISON'], safetyConstraints: [] }
    const result = createScenarioMissionBlueprint({ candidate: value.candidate, graph: value.output.graph, evidenceBlueprint: value.evidence, definitions: [invalid] })
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.violations).toEqual(expect.arrayContaining(['SCRIPTED_DIALOGUE', 'FORCED_FALSE_STATEMENT', 'UNRELEASED_EVIDENCE', 'UNSAFE_SOCIAL_PRESSURE', 'DIRECT_SOLUTION']))
  })

  it('rejects a role-exposing single-role pool and accepts accomplice/scapegoat-safe pools', () => {
    const value = source()
    const base = getS01ScenarioMissionDefinitions()
    const singleRole = { ...base[0]!, eligibleRoles: ['LIAR'] as const }
    const result = createScenarioMissionBlueprint({ candidate: value.candidate, graph: value.output.graph, evidenceBlueprint: value.evidence, definitions: [singleRole] })
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.violations).toContain('INVALID_ROLE_POOL')
    expect(base.some((definition) => definition.eligibleRoles.includes('ACCOMPLICE'))).toBe(true)
    expect(base.some((definition) => definition.eligibleRoles.includes('SCAPEGOAT'))).toBe(true)
  })

  it('gives deterministic semantic IDs and keeps presentation wording identity-neutral', () => {
    const value = blueprint()
    const entry = value.entries[0]!
    expect(scenarioMissionSemanticId(entry)).toBe(entry.semanticMissionId)
    const presentationChanged = { ...value, entries: [{ ...entry, playerSafeContent: { text: `${entry.playerSafeContent.text} `, presentationVersion: 'it-v2' } }, ...value.entries.slice(1)] }
    expect(scenarioMissionBlueprintFingerprint(presentationChanged)).toBe(value.fingerprint)
  })
})
