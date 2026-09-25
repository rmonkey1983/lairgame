import { describe, expect, it } from 'vitest'
import { buildGameScenarioTruthV2 } from './brain.authoritative-game-truth-v2'
import { bootstrapBblScenarioRuntime } from './brain.live-runtime-bootstrap'
import { createTest01AuthoritativeV2 } from './test01-authoritative-v2.fixture'

function input(phase = 'lobby') {
  const authority = createTest01AuthoritativeV2('game-1')
  const truth = buildGameScenarioTruthV2('game-1', authority.package)
  if (!truth.valid) throw new Error(truth.violations.join(','))
  return { gameId: 'game-1', lifecycle: 'LIVE' as const, narrativePhase: phase, package: authority.package, truth: truth.truth }
}

describe('v0.72 BBL runtime adapter', () => {
  it('boots S01 without legacy lie/fragment requirements and exposes no secret', () => {
    const result = bootstrapBblScenarioRuntime(input('discovery'))
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.snapshot.releasePhase).toBe('DISCOVERY')
      expect(result.snapshot.eligibleInformationUnitIds.length).toBeGreaterThan(0)
      expect(JSON.stringify(result)).not.toContain('F03_LIAR_OPENS_EARLY')
      expect(JSON.stringify(result)).not.toContain('motive')
      expect(Object.isFrozen(result.snapshot)).toBe(true)
    }
  })

  it('keeps lobby and briefing pre-release, then maps the public phases', () => {
    expect(bootstrapBblScenarioRuntime(input('lobby'))).toMatchObject({ valid: true, snapshot: { releasePhase: null, eligibleInformationUnitIds: [] } })
    expect(bootstrapBblScenarioRuntime(input('briefing'))).toMatchObject({ valid: true, snapshot: { releasePhase: null, eligibleInformationUnitIds: [] } })
    expect(bootstrapBblScenarioRuntime(input('comparison'))).toMatchObject({ valid: true, snapshot: { releasePhase: 'COMPARISON' } })
    expect(bootstrapBblScenarioRuntime(input('pressure'))).toMatchObject({ valid: true, snapshot: { releasePhase: 'PRESSURE' } })
    expect(bootstrapBblScenarioRuntime(input('deliberation'))).toMatchObject({ valid: true, snapshot: { releasePhase: 'DELIBERATION' } })
  })

  it('fails closed for source, lineage, distribution and release tampering', () => {
    const f = input('discovery')
    expect(bootstrapBblScenarioRuntime({ ...f, gameId: 'other' })).toMatchObject({ valid: false, violations: expect.arrayContaining(['GAME_MISMATCH']) })
    expect(bootstrapBblScenarioRuntime({ ...f, package: { ...f.package, sourceKind: 'PERSONALIZED' as never } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PACKAGE_INVALID']) })
    expect(bootstrapBblScenarioRuntime({ ...f, package: { ...f.package, sourceLineage: { ...f.package.sourceLineage, sourceFingerprint: 'stale' } } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PACKAGE_INVALID']) })
    const payload = f.package.sourcePayload
    if (payload.sourceKind !== 'BBL_SCENARIO') throw new Error('fixture source')
    expect(bootstrapBblScenarioRuntime({ ...f, package: { ...f.package, sourcePayload: { ...payload, scenarioDistributionPlan: { ...payload.scenarioDistributionPlan, assignments: [] } } } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PACKAGE_INVALID']) })
  })

  it('is deterministic and does not mutate authority', () => {
    const f = input('final_vote')
    const before = JSON.stringify(f)
    expect(bootstrapBblScenarioRuntime(f)).toEqual(bootstrapBblScenarioRuntime(f))
    expect(JSON.stringify(f)).toBe(before)
  })
})
