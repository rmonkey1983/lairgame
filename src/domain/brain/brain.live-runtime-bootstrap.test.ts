import { describe, expect, it } from 'vitest'
import { createOperationalSimulationFixture } from './brain.operational-simulation'
import { createGameScenarioTruth } from './brain.game-scenario-truth'
import { bootstrapLiveGameRuntime } from './brain.live-runtime-bootstrap'

function fixture() {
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
  return { ...f, truth: truthResult.truth }
}

function input(phase = 'INVESTIGATION') {
  const f = fixture()
  return { gameId: f.gameId, lifecycle: 'LIVE' as const, currentPhase: phase, truth: f.truth, fragmentGraph: f.graph, resilientEvidencePlan: f.plan, tableDistribution: f.distribution, releasePlan: f.releasePlan }
}

describe('v0.53 authoritative live runtime bootstrap', () => {
  it('boots locked personalized truth and exposes only cumulative phase releases', () => {
    const first = bootstrapLiveGameRuntime(input('INVESTIGATION'))
    const second = bootstrapLiveGameRuntime(input('INVESTIGATION'))
    expect(first).toEqual(second)
    expect(first.valid).toBe(true)
    if (first.valid) {
      expect(first.snapshot.immutable).toBe(true)
      expect(first.snapshot.currentlyReleasedFragmentRefs).toEqual(fixture().releasePlan.phaseCoverage[0]!.cumulativeFragmentRefs)
      expect(JSON.stringify(first.snapshot)).not.toContain('Rome')
    }
  })

  it('maps lifecycle phases to release phases and never marks evidence delivered', () => {
    const f = fixture()
    const doubt = bootstrapLiveGameRuntime(input('DOUBT'))
    const final = bootstrapLiveGameRuntime(input('final_vote'))
    expect(doubt.valid && doubt.snapshot.currentlyReleasedFragmentRefs).toEqual(f.releasePlan.phaseCoverage[1]!.cumulativeFragmentRefs)
    expect(final.valid && final.snapshot.currentlyReleasedFragmentRefs).toEqual(f.releasePlan.phaseCoverage[2]!.cumulativeFragmentRefs)
    expect(JSON.stringify(final)).not.toContain('delivered')
  })

  it('fails closed for missing, draft, mismatched, or tampered authority', () => {
    const f = fixture()
    expect(bootstrapLiveGameRuntime({ ...input(), truth: undefined as never })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TRUTH_MISSING']) })
    expect(bootstrapLiveGameRuntime({ ...input(), truth: { ...f.truth, status: 'DRAFT' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TRUTH_NOT_LOCKED']) })
    expect(bootstrapLiveGameRuntime({ ...input(), gameId: 'other-game' })).toMatchObject({ valid: false, violations: expect.arrayContaining(['GAME_MISMATCH']) })
    expect(bootstrapLiveGameRuntime({ ...input(), truth: { ...f.truth, truthFingerprint: 'tampered' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TRUTH_INVALID']) })
    expect(bootstrapLiveGameRuntime({ ...input(), releasePlan: { ...f.releasePlan, fragmentGraphRef: 'stale' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['REFERENCE_MISMATCH']) })
  })

  it('rejects missing dependencies, stale references, bad plans, and dimension drift', () => {
    const f = fixture()
    expect(bootstrapLiveGameRuntime({ ...input(), fragmentGraph: undefined as never })).toMatchObject({ valid: false, violations: expect.arrayContaining(['INVALID_FRAGMENT_GRAPH']) })
    expect(bootstrapLiveGameRuntime({ ...input(), resilientEvidencePlan: { ...f.plan, immutable: false } as never })).toMatchObject({ valid: false, violations: expect.arrayContaining(['INVALID_RESILIENT_PLAN']) })
    expect(bootstrapLiveGameRuntime({ ...input(), tableDistribution: { ...f.distribution, status: 'CRITICAL_TABLE_PRESENT' } as never })).toMatchObject({ valid: false, violations: expect.arrayContaining(['INVALID_DISTRIBUTION']) })
    expect(bootstrapLiveGameRuntime({ ...input(), releasePlan: { ...f.releasePlan, status: 'INVALID_PLAN' } as never })).toMatchObject({ valid: false, violations: expect.arrayContaining(['INVALID_RELEASE_PLAN']) })
    expect(bootstrapLiveGameRuntime({ ...input(), truth: { ...f.truth, sourceScenarioVersionId: undefined } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['LINEAGE_MISSING']) })
    expect(bootstrapLiveGameRuntime({ ...input(), truth: { ...f.truth, decisiveDimension: 'occupation' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DECISIVE_DIMENSION_MISMATCH']) })
    expect(bootstrapLiveGameRuntime({ ...input(), fragmentGraph: { ...f.graph, gameId: 'other' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['GAME_MISMATCH']) })
  })

  it('fails explicitly for a base truth without the personalized investigation capability', () => {
    const f = fixture()
    const base = { ...f.truth, sourceType: 'BASE_SCENARIO' as const, controlledLieRef: undefined }
    expect(bootstrapLiveGameRuntime({ ...input(), truth: base })).toMatchObject({ valid: false, violations: expect.arrayContaining(['BASE_SCENARIO_UNSUPPORTED']) })
  })

  it('keeps assigned, released, and delivered states distinct', () => {
    const f = fixture(); const final = bootstrapLiveGameRuntime(input('FINAL_THEORY'))
    expect(final.valid).toBe(true)
    if (final.valid) {
      expect(final.snapshot.currentlyReleasedFragmentRefs.length).toBeLessThanOrEqual(f.graph.fragments.length)
      expect('deliveredFragmentRefs' in final.snapshot).toBe(false)
      expect('deliveryState' in final.snapshot).toBe(false)
    }
  })

  it('keeps the bootstrap sequence stable because sequencing is external', () => {
    const a = bootstrapLiveGameRuntime(input()); const b = bootstrapLiveGameRuntime(input());
    expect(a.valid && a.snapshot.runtimeSequence).toBe(0)
    expect(a).toEqual(b)
  })

  it('does not fall back to package or scenario version and preserves upstream immutability', () => {
    const f = fixture(); const before = JSON.stringify([f.truth, f.graph, f.plan, f.distribution, f.releasePlan])
    const result = bootstrapLiveGameRuntime(input())
    expect(result.valid).toBe(true)
    expect(JSON.stringify([f.truth, f.graph, f.plan, f.distribution, f.releasePlan])).toBe(before)
    if (result.valid) expect(result.snapshot.truthFingerprint).toBe(f.truth.truthFingerprint)
    expect(JSON.stringify(result)).not.toContain('provider')
    expect(JSON.stringify(result)).not.toContain('storyText')
  })
})
