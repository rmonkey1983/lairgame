import { describe, expect, it } from 'vitest'
import { TEST01_CANONICAL_QA_V1, TEST01_QA_CONTROLLED_LIE, createTest01CanonicalQaAuthority, createTest01QaTrustedMaterial, isLocalQaTarget } from './test01-canonical-qa.fixture'
import { derivePlayerGameProfile } from './brain.profile'
describe('TEST01 canonical QA authority fixture', () => {
  it('is deterministic and uses the trusted-material pipeline', () => { const a=createTest01QaTrustedMaterial('g','p','liar'); const b=createTest01QaTrustedMaterial('g','p','liar'); expect(a.material).toEqual(b.material); expect(a.material.coreLieEligible).toBe(true); expect(TEST01_QA_CONTROLLED_LIE.dimension).toBe('destination'); expect(TEST01_CANONICAL_QA_V1).toBe('TEST01_CANONICAL_QA_V1') })
  it('fails closed outside explicit local TEST01 QA', () => { expect(isLocalQaTarget('http://127.0.0.1:54321','1','TEST01')).toBe(true); expect(isLocalQaTarget('https://project.supabase.co','1','TEST01')).toBe(false); expect(isLocalQaTarget('http://localhost:54321',undefined,'TEST01')).toBe(false); expect(isLocalQaTarget('http://localhost:54321','1','OTHER')).toBe(false) })
  it('builds the complete authority chain from the supplied roster', () => {
    const tables = Array.from({ length: 5 }, (_, tableIndex) => ({ tableId: `qa-table-${tableIndex + 1}`, playerIds: Array.from({ length: 6 }, (_, seat) => `qa-player-${tableIndex * 6 + seat + 1}`), score: 1, metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] }))
    const players = tables.flatMap((table) => table.playerIds.map((playerId) => derivePlayerGameProfile({ playerId, groupBehavior: 'warms_up', preferredGameStyle: 'mixed', participationComfort: 'medium', publicExposureComfort: 'medium' })))
    const first = createTest01CanonicalQaAuthority({ gameId: 'a0000000-0000-0000-0000-000000000050', scenarioVersionId: 'e0000000-0000-0000-0000-000000000015', players, tables })
    const second = createTest01CanonicalQaAuthority({ gameId: 'a0000000-0000-0000-0000-000000000050', scenarioVersionId: 'e0000000-0000-0000-0000-000000000015', players, tables })
    expect(first.roleAssignment.assignments.filter((assignment) => assignment.role === 'LIAR')).toHaveLength(1)
    expect(first.pair.coreLine.sourcePlayerId).toBe(first.liarPlayerId)
    expect(first.controlledLie.truthAtom.key).toBe('destination')
    expect(first.graph.fragments.length).toBeGreaterThan(0)
    expect(first.tableDistribution.status).toBe('PLAYABLE_DISTRIBUTION')
    expect(first.releasePlan.status).toBe('DECISIVE_RELEASE_ALLOWED')
    expect(first.packageResult.status).toBe('READY_FOR_PUBLICATION')
    expect(first.packageResult).toEqual(second.packageResult)
  })
})
