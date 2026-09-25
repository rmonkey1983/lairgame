import { describe, expect, it } from 'vitest'
import { createOperationalSimulationFixture } from '../../domain/brain/brain.operational-simulation'
import { createAuthoritativeGamePackage } from '../../domain/brain/brain.authoritative-game-package'
import { createAuthoritativePackagePersistence, AuthoritativePackagePersistenceError } from './authoritative-package.persistence'

describe('v0.51 package persistence adapter', () => {
  it('persists and loads only READY packages with immutable mapping', async () => {
    const f = createOperationalSimulationFixture()
    const gate = createAuthoritativeGamePackage({ gameId: f.gameId, selectedCandidate: f.selectedCandidate, roleAssignment: f.roleAssignment, roleAssignmentInput: f.roleInput, controlledLie: f.pair.coreLine.controlledLie, pair: f.pair, graph: f.graph, resilientEvidencePlan: f.plan, tableDistribution: f.distribution, releasePlan: f.releasePlan })
    expect(gate.status).toBe('READY_FOR_PUBLICATION'); if (gate.status !== 'READY_FOR_PUBLICATION') return
    const row = { id: 'row-1', game_id: f.gameId, package_fingerprint: gate.package.fingerprint, selected_candidate_ref: gate.package.selectedCandidateRef, role_assignment_ref: gate.package.roleAssignmentRef, investigation_pair_ref: gate.package.investigationPairRef, fragment_graph_ref: gate.package.fragmentGraphRef, resilient_evidence_plan_ref: gate.package.resilientEvidencePlanRef, table_distribution_ref: gate.package.tableDistributionRef, release_plan_ref: gate.package.releasePlanRef, decisive_dimension: gate.package.decisiveDimension, evidence_catalog_fingerprint: gate.package.evidenceCatalog.catalogFingerprint, evidence_catalog: gate.package.evidenceCatalog, policy_versions: gate.package.policyVersions, status: 'READY_FOR_PUBLICATION', sequence: 1, created_at: new Date().toISOString() }
    const client = { rpc: async (name: string) => ({ data: name.startsWith('save') ? [row] : [row], error: null }) } as never
    const persistence = createAuthoritativePackagePersistence(client)
    const saved = await persistence.save(gate); const loaded = await persistence.load(f.gameId)
    expect(saved.packageFingerprint).toBe(gate.package.fingerprint); expect(loaded).toEqual(saved); expect(Object.isFrozen(loaded)).toBe(true)
  })
  it('rejects fallback results before any RPC call', async () => {
    const client = { rpc: async () => { throw new Error('must not call') } } as never
    const persistence = createAuthoritativePackagePersistence(client)
    await expect(persistence.save({ status: 'FALLBACK_REQUIRED', stage: 'INPUT', reasons: ['INCOMPLETE_CHAIN'], baseGameRemainsValid: true })).rejects.toMatchObject({ code: 'PACKAGE_NOT_READY' } satisfies Partial<AuthoritativePackagePersistenceError>)
  })
})
