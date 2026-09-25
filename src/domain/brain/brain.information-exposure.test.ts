import { describe, expect, it } from 'vitest'
import { assessInformationExposure, DEFAULT_INFORMATION_EXPOSURE_POLICY } from './brain.information-exposure'
import { createOperationalSimulationFixture } from './brain.operational-simulation'

describe('LIAR BRAIN v0.48A information exposure gate', () => {
  function fixture() { return createOperationalSimulationFixture() }
  it('allows partial evidence and blocks a cumulative path before FINAL_THEORY', () => {
    const f = fixture(); const path = f.plan.evidencePaths[0]
    const result = assessInformationExposure({ gameId: f.gameId, phase: 'DOUBT', pair: f.pair, graph: f.graph, plan: f.plan,
      currentAccessibleFragmentRefs: [path.fragmentIds[0]!], proposedFragmentRefs: path.fragmentIds.slice(1) })
    expect(result).toMatchObject({ valid: true, assessment: { status: 'EARLY_SOLUTION_EXPOSURE', cause: 'WOULD_CAUSE_EXPOSURE' } })
  })
  it('allows the same completion at FINAL_THEORY and distinguishes already exposed state', () => {
    const f = fixture(); const path = f.plan.evidencePaths[0]
    const complete = assessInformationExposure({ gameId: f.gameId, phase: 'FINAL_THEORY', pair: f.pair, graph: f.graph, plan: f.plan,
      currentAccessibleFragmentRefs: path.fragmentIds, proposedFragmentRefs: [] })
    expect(complete).toMatchObject({ valid: true, assessment: { status: 'SAFE_TO_RELEASE', cause: 'ALREADY_EXPOSED' } })
    const safe = assessInformationExposure({ gameId: f.gameId, phase: 'DOUBT', pair: f.pair, graph: f.graph, plan: f.plan,
      currentAccessibleFragmentRefs: [path.fragmentIds[0]!], proposedFragmentRefs: [] })
    expect(safe).toMatchObject({ valid: true, assessment: { status: 'SAFE_TO_RELEASE', cause: 'REMAINS_PARTIAL' } })
  })
  it('rejects unknown, duplicate, wrong-game, and malformed references', () => {
    const f = fixture(); const base = { gameId: f.gameId, phase: 'DOUBT' as const, pair: f.pair, graph: f.graph, plan: f.plan, currentAccessibleFragmentRefs: [], proposedFragmentRefs: [] }
    expect(assessInformationExposure({ ...base, currentAccessibleFragmentRefs: ['unknown'] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['UNKNOWN_FRAGMENT']) })
    expect(assessInformationExposure({ ...base, proposedFragmentRefs: ['unknown', 'unknown'] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DUPLICATE_FRAGMENT_REFERENCE', 'UNKNOWN_FRAGMENT']) })
    expect(assessInformationExposure({ ...base, gameId: 'other-game' })).toMatchObject({ valid: false, violations: expect.arrayContaining(['GAME_MISMATCH']) })
    expect(assessInformationExposure({ ...base, policy: { ...DEFAULT_INFORMATION_EXPOSURE_POLICY, allowedFullReachabilityPhase: 'DOUBT' as never } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['POLICY_INVALID']) })
  })
  it('is deterministic, immutable, and contains only structured references', () => {
    const f = fixture(); const path = f.plan.evidencePaths[0]
    const input = { gameId: f.gameId, phase: 'DOUBT' as const, pair: f.pair, graph: f.graph, plan: f.plan, currentAccessibleFragmentRefs: [path.fragmentIds[0]!], proposedFragmentRefs: path.fragmentIds.slice(1) }
    const first = assessInformationExposure(input); const second = assessInformationExposure(input)
    expect(first).toEqual(second); expect(Object.isFrozen(first)).toBe(true)
    expect(JSON.stringify(first)).not.toMatch(/story|TruthSeed|provider|Rome|Paris/i)
    expect(JSON.stringify([f.graph, f.plan])).toBe(JSON.stringify([input.graph, input.plan]))
  })
})
