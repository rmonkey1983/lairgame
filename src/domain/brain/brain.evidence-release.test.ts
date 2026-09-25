import { describe, expect, it } from 'vitest'
import { createOperationalSimulationFixture } from './brain.operational-simulation'
import { createEvidenceReleasePlan, type EvidenceReleasePolicy } from './brain.evidence-release'

describe('v0.49 phased evidence release', () => {
  it('creates deterministic progressive release from the operational fixture', () => {
    const f = createOperationalSimulationFixture()
    const first = createEvidenceReleasePlan({ pair: f.pair, graph: f.graph, plan: f.plan, distribution: f.distribution })
    const second = createEvidenceReleasePlan({ pair: f.pair, graph: f.graph, plan: f.plan, distribution: f.distribution })
    expect(first.valid).toBe(true)
    expect(second).toEqual(first)
    if (!first.valid) return
    expect(first.plan.immutable).toBe(true)
    expect(first.plan.phaseCoverage.map(c => c.status)).toEqual(['SAFE_PARTIAL_RELEASE', 'SAFE_PARTIAL_RELEASE', 'DECISIVE_RELEASE_ALLOWED'])
    expect(first.plan.phaseCoverage[0]!.completedDecisivePathIds).toHaveLength(0)
    expect(first.plan.phaseCoverage[1]!.completedDecisivePathIds).toHaveLength(0)
    expect(first.plan.phaseCoverage[2]!.completedDecisivePathIds.length).toBeGreaterThan(0)
    expect(JSON.stringify(first.plan)).not.toContain('Rome')
    expect(JSON.stringify(first.plan)).not.toContain('Paris')
  })
  it('rejects a policy that exposes a decisive path before final theory', () => {
    const f = createOperationalSimulationFixture()
    const path = f.plan.evidencePaths[0]!.fragmentIds
    const all = f.graph.fragments.map(fragment => fragment.fragmentId)
    const policy: EvidenceReleasePolicy = { releases: [
      { phase: 'INVESTIGATION', fragmentRefs: all }, { phase: 'DOUBT', fragmentRefs: [] }, { phase: 'FINAL_THEORY', fragmentRefs: [] },
    ] }
    expect(createEvidenceReleasePlan({ pair: f.pair, graph: f.graph, plan: f.plan, distribution: f.distribution, policy })).toMatchObject({ valid: false, status: 'EARLY_SOLUTION_EXPOSURE' })
    expect(path.length).toBeGreaterThanOrEqual(2)
  })
  it('rejects unknown, duplicate, or unassigned references', () => {
    const f = createOperationalSimulationFixture(); const ids = f.graph.fragments.map(fragment => fragment.fragmentId)
    const policy: EvidenceReleasePolicy = { releases: [
      { phase: 'INVESTIGATION', fragmentRefs: [ids[0]!, 'missing'] }, { phase: 'DOUBT', fragmentRefs: [ids[0]!] }, { phase: 'FINAL_THEORY', fragmentRefs: ids.slice(1) },
    ] }
    expect(createEvidenceReleasePlan({ pair: f.pair, graph: f.graph, plan: f.plan, distribution: f.distribution, policy })).toMatchObject({ valid: false, status: 'INVALID_PLAN', violations: expect.arrayContaining(['UNKNOWN_FRAGMENT', 'DUPLICATE_FRAGMENT_RELEASE']) })
  })
})
