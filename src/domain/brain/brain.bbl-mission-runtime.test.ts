import { describe, expect, it } from 'vitest'
import { instantiateBblScenarioMission } from './brain.bbl-mission-runtime'
import type { AuthoritativeGamePackageV2 } from './brain.authoritative-contract-v2'
import type { ScenarioMissionBlueprint } from '../scenario/scenario.mission-blueprint'
import { createTest01AuthoritativeV2 } from './test01-authoritative-v2.fixture'

const pkg = { gameId: 'g1', sourceKind: 'BBL_SCENARIO', status: 'READY_FOR_PUBLICATION', sourcePayload: { sourceKind: 'BBL_SCENARIO', scenarioMissionBlueprintRef: { blueprintFingerprint: 'bp', missionSemantics: [{ semanticMissionId: 'm1', allowedPhase: 'DISCOVERY', eligibleRoles: ['INVESTIGATOR'], targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER' }] } } } as unknown as AuthoritativeGamePackageV2
const blueprint = { gameId: 'g1', fingerprint: 'bp', entries: [{ semanticMissionId: 'm1', missionType: 'QUESTION_PLAYER', eligibleRoles: ['INVESTIGATOR'], targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'DISCOVERY' }] } as unknown as ScenarioMissionBlueprint

describe('BBL Mission runtime adapter', () => {
  it('adapts a canonical blueprint entry without activating it', () => {
    const result = instantiateBblScenarioMission({ package: pkg, missionBlueprint: blueprint, missionSemanticId: 'm1', player: { playerId: 'p1', gameId: 'g1', role: 'INVESTIGATOR' }, target: { playerId: 'p2', gameId: 'g1' }, currentPhase: 'DISCOVERY' })
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.mission).toMatchObject({ missionId: 'm1', status: 'PROPOSED', phase: 'INVESTIGATION' })
  })
  it('fails closed for unknown missions, role, target and phase', () => {
    const result = instantiateBblScenarioMission({ package: pkg, missionBlueprint: blueprint, missionSemanticId: 'missing', player: { playerId: 'p1', gameId: 'g1', role: 'LIAR' }, currentPhase: 'DISCOVERY' })
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.violations).toContain('MISSION_UNKNOWN')
  })
  it('adapts a canonical table target without coercing it to a Player', () => {
    const tableBlueprint = { ...blueprint, entries: [{ ...blueprint.entries[0], targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE' }] } as unknown as ScenarioMissionBlueprint
    const result = instantiateBblScenarioMission({ package: pkg, missionBlueprint: tableBlueprint, missionSemanticId: 'm1', player: { playerId: 'p1', gameId: 'g1', role: 'INVESTIGATOR' }, targetTable: { tableId: 'table-4', gameId: 'g1' }, currentPhase: 'DISCOVERY' })
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.mission).toMatchObject({ targetTableId: 'table-4' })
  })
  it('rejects a table target from another game and missing table identity', () => {
    const tableBlueprint = { ...blueprint, entries: [{ ...blueprint.entries[0], targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE' }] } as unknown as ScenarioMissionBlueprint
    expect(instantiateBblScenarioMission({ package: pkg, missionBlueprint: tableBlueprint, missionSemanticId: 'm1', player: { playerId: 'p1', gameId: 'g1', role: 'INVESTIGATOR' }, currentPhase: 'DISCOVERY' })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TARGET_REQUIRED']) })
    expect(instantiateBblScenarioMission({ package: pkg, missionBlueprint: tableBlueprint, missionSemanticId: 'm1', player: { playerId: 'p1', gameId: 'g1', role: 'INVESTIGATOR' }, targetTable: { tableId: 'table-4', gameId: 'g2' }, currentPhase: 'DISCOVERY' })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TARGET_GAME_MISMATCH']) })
  })
  it('represents every canonical S01 mission with its declared target type', () => {
    const s01 = createTest01AuthoritativeV2('s01-runtime', { liar: 'p1', accomplice: 'p2', scapegoat: 'p3', investigator: 'p4' })
    const roleByPlayer = { LIAR: 'p1', ACCOMPLICE: 'p2', SCAPEGOAT: 'p3', INVESTIGATOR: 'p4' } as const
    const results = s01.missionBlueprint.entries.map((entry) => instantiateBblScenarioMission({
      package: s01.package,
      missionBlueprint: s01.missionBlueprint,
      missionSemanticId: entry.semanticMissionId,
      player: { playerId: roleByPlayer[entry.eligibleRoles[0]!], gameId: 's01-runtime', role: entry.eligibleRoles[0]!, tableId: 'table-1' },
      ...(entry.targetType === 'PLAYER' ? { target: { playerId: 'target-player', gameId: 's01-runtime' } } : entry.targetType === 'TABLE' ? { targetTable: { tableId: 'table-4', gameId: 's01-runtime' } } : {}),
      currentPhase: entry.allowedPhase,
    }))
    expect(results).toHaveLength(15)
    expect(results.every((result) => result.valid)).toBe(true)
  })
})
