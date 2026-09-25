import { describe, expect, it } from 'vitest'
import { createOperationalSimulationFixture } from './brain.operational-simulation'
import { createGameScenarioTruth } from './brain.game-scenario-truth'
import { bootstrapLiveGameRuntime } from './brain.live-runtime-bootstrap'
import { createPlayerEvidenceProjection } from './brain.player-evidence-projection'

function fixture(phase = 'INVESTIGATION') {
  const f = createOperationalSimulationFixture()
  const truthResult = createGameScenarioTruth({
    gameId: f.gameId, sourceType: 'PERSONALIZED_PACKAGE', sourceScenarioVersionId: 'scenario-version-1', liarPlayerId: f.liarId,
    facts: f.pair.coreLine.trustedFacts.map(fact => ({ id: fact.atomId, statement: `${fact.key}:${String(fact.value)}` })),
    lies: [{ id: 'lie-1', statement: 'controlled lie' }], controlledLie: f.pair.coreLine.controlledLie,
    controlledLieRef: f.pair.coreLine.controlledLie.id, decisiveDimension: f.pair.decisiveDimension,
    investigationPairRef: f.pair.fingerprint, fragmentGraphRef: f.graph.fingerprint, resilientEvidencePlanRef: f.plan.fingerprint,
    tableDistributionRef: f.distribution.fingerprint, releasePlanRef: f.releasePlan.fingerprint, packageFingerprint: 'package-1', status: 'LOCKED',
  })
  if (!truthResult.valid) throw new Error('truth fixture invalid')
  const runtime = bootstrapLiveGameRuntime({ gameId: f.gameId, lifecycle: 'LIVE', currentPhase: phase, truth: truthResult.truth,
    fragmentGraph: f.graph, resilientEvidencePlan: f.plan, tableDistribution: f.distribution, releasePlan: f.releasePlan })
  if (!runtime.valid) throw new Error('runtime fixture invalid')
  const table = f.tables[0]!
  return { ...f, runtime: runtime.snapshot, player: { playerId: table.playerIds[0]!, gameId: f.gameId, active: true }, assignment: { playerId: table.playerIds[0]!, gameId: f.gameId, tableId: table.tableId } }
}

function input(phase = 'INVESTIGATION') {
  const f = fixture(phase)
  return { gameId: f.gameId, player: f.player, tableAssignment: f.assignment, runtimeSnapshot: f.runtime, fragmentGraph: f.graph, distribution: f.distribution, releasePlan: f.releasePlan }
}

describe('v0.54 Player Evidence Projection', () => {
  it('intersects assigned fragments with the released cumulative phase set', () => {
    const result = createPlayerEvidenceProjection(input())
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.projection.availableEvidenceRefs.every(item => typeof item.evidenceId === 'string')).toBe(true)
      expect(result.projection.releasePhase).toBe('INVESTIGATION')
      expect(JSON.stringify(result)).not.toMatch(/liarPlayerId|controlledLie|decisiveDimension|truthFingerprint|packageFingerprint|fragmentGraphRef|distributionRef|HARD|SOFT|NOISE|provider|story|Diary|suspicion/i)
    }
  })

  it('grows monotonically through DOUBT and FINAL_THEORY without social sharing', () => {
    const investigation = createPlayerEvidenceProjection(input('INVESTIGATION'))
    const doubt = createPlayerEvidenceProjection(input('DOUBT'))
    const final = createPlayerEvidenceProjection(input('FINAL_THEORY'))
    expect(investigation.valid && doubt.valid && final.valid).toBe(true)
    if (investigation.valid && doubt.valid && final.valid) {
      const ids = (value: typeof investigation.projection) => value.availableEvidenceRefs.map(item => item.evidenceId)
      expect(ids(doubt.projection).every(id => ids(final.projection).includes(id))).toBe(true)
      expect(ids(investigation.projection).every(id => ids(doubt.projection).includes(id))).toBe(true)
    }
  })

  it('rejects missing, inactive, cross-game, unassigned, and unreleased authority', () => {
    const f = fixture()
    const base = input()
    expect(createPlayerEvidenceProjection({ ...base, player: undefined })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PLAYER_MISSING']) })
    expect(createPlayerEvidenceProjection({ ...base, player: { ...f.player, active: false } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PLAYER_INACTIVE']) })
    expect(createPlayerEvidenceProjection({ ...base, player: { ...f.player, gameId: 'other' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PLAYER_GAME_MISMATCH']) })
    expect(createPlayerEvidenceProjection({ ...base, tableAssignment: undefined })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TABLE_ASSIGNMENT_MISSING']) })
    expect(createPlayerEvidenceProjection({ ...base, tableAssignment: { ...f.assignment, tableId: 'other-table' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TABLE_GAME_MISMATCH']) })
    expect(createPlayerEvidenceProjection({ ...base, runtimeSnapshot: { ...f.runtime, currentlyReleasedFragmentRefs: [...f.graph.fragments.map(fragment => fragment.fragmentId), 'unknown'] } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['INVALID_RUNTIME_SNAPSHOT']) })
  })

  it('excludes another table and unreleased evidence, and rejects unknown references', () => {
    const f = fixture('INVESTIGATION')
    const result = createPlayerEvidenceProjection(input())
    expect(result.valid).toBe(true)
    if (result.valid) {
      const own = new Set(f.distribution.assignments.filter(a => a.tableId === f.assignment.tableId).map(a => a.fragmentId))
      expect(result.projection.availableEvidenceRefs.every(item => own.has(item.evidenceId))).toBe(true)
    }
    expect(createPlayerEvidenceProjection({ ...input(), distribution: { ...f.distribution, assignments: [...f.distribution.assignments, { fragmentId: 'unknown', tableId: f.assignment.tableId }] } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['UNKNOWN_FRAGMENT']) })
  })

  it('is role-neutral, immutable, deterministic, and leaves upstream objects untouched', () => {
    const a = createPlayerEvidenceProjection(input()); const b = createPlayerEvidenceProjection(input());
    expect(a).toEqual(b)
    if (a.valid) {
      expect(a.projection.immutable).toBe(true)
      expect(Object.isFrozen(a.projection)).toBe(true)
      expect(a.projection.projectionFingerprint).toBe(b.valid ? b.projection.projectionFingerprint : '')
      expect(Object.keys(a.projection).sort()).toEqual(['availableEvidenceRefs', 'gameId', 'immutable', 'playerId', 'projectionFingerprint', 'releasePhase', 'tableId'].sort())
    }
  })
})
