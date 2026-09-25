import { describe, expect, it } from 'vitest'
import { createOperationalSimulationFixture } from './brain.operational-simulation'
import { createAuthoritativeGamePackage } from './brain.authoritative-game-package'

describe('v0.50 authoritative package gate', () => {
  it('publishes a complete immutable reference package deterministically', () => {
    const f = createOperationalSimulationFixture()
    const input = { gameId: f.gameId, selectedCandidate: f.selectedCandidate, roleAssignment: f.roleAssignment, roleAssignmentInput: f.roleInput,
      controlledLie: f.pair.coreLine.controlledLie, pair: f.pair, graph: f.graph, resilientEvidencePlan: f.plan, tableDistribution: f.distribution, releasePlan: f.releasePlan }
    const first = createAuthoritativeGamePackage(input); const second = createAuthoritativeGamePackage(input)
    expect(first).toEqual(second)
    expect(first.status).toBe('READY_FOR_PUBLICATION')
    if (first.status !== 'READY_FOR_PUBLICATION') return
    expect(first.package.immutable).toBe(true)
    expect(Object.keys(first.package)).not.toContain('truthSeed')
    expect(first.package.evidenceCatalog.entries.length).toBe(f.graph.fragments.length)
    expect(JSON.stringify(first.package.evidenceCatalog.entries)).not.toMatch(/CORE|DECOY|HARD|SOFT|NOISE|controlledLie|decisiveDimension/i)
  })
  it('fails closed for a non-authoritative liar', () => {
    const f = createOperationalSimulationFixture()
    const input = { gameId: f.gameId, selectedCandidate: f.selectedCandidate, roleAssignment: { ...f.roleAssignment, assignments: f.roleAssignment.assignments.map(a => a.role === 'LIAR' ? { ...a, playerId: f.decoyId } : a) }, roleAssignmentInput: f.roleInput,
      controlledLie: f.pair.coreLine.controlledLie, pair: f.pair, graph: f.graph, resilientEvidencePlan: f.plan, tableDistribution: f.distribution, releasePlan: f.releasePlan }
    expect(createAuthoritativeGamePackage(input)).toMatchObject({ status: 'FALLBACK_REQUIRED', reasons: expect.arrayContaining(['LIAR_AUTHORITY_MISMATCH']), baseGameRemainsValid: true })
  })
})
