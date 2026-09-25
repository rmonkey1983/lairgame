import { describe, expect, it } from 'vitest'
import { createBblPlayerEvidenceProjection } from './brain.bbl-player-evidence'
import type { CanonicalPlayerEvidenceCatalogV2 } from './brain.canonical-player-evidence-catalog-v2'
import type { ScenarioReleasePlan } from '../scenario/scenario.downstream-contracts'

const catalog = (phase: 'DISCOVERY' | 'DELIBERATION' = 'DISCOVERY'): CanonicalPlayerEvidenceCatalogV2 => ({
  contractVersion: 'canonical-player-evidence-catalog-v2', gameId: 'g1', sourceKind: 'BBL_SCENARIO', sourceLineage: { sourceKind: 'BBL_SCENARIO', sourceFingerprint: 'bp' }, catalogFingerprint: 'cat', immutable: true,
  entries: [{ semanticEvidenceId: 'e1', playerSafeContent: { text: 'Testo sicuro.', presentationVersion: 'it-v1' }, releasePhase: phase, structuralStrength: 'SOFT', decisive: false, distributionEligibility: [{ audienceType: 'TABLE', audienceRef: 'SCENARIO_TABLE_2' }], sourceLineage: { sourceKind: 'BBL_SCENARIO', scenarioBlueprintFingerprint: 'bp', graphFingerprint: 'graph', sourceInformationUnitId: 'u1', sourceScenarioFactRefs: [{ type: 'SCENARIO_FACT', factId: 'F01' }], pathMembership: ['SHARED'] }, contentFingerprint: 'content' }],
})
const release = (phase: 'DISCOVERY' | 'DELIBERATION' = 'DISCOVERY'): ScenarioReleasePlan => ({ gameId: 'g1', graphFingerprint: 'graph', resiliencePlanFingerprint: 'res', distributionPlanFingerprint: 'dist', unitConstraints: [], cumulativeExposure: phase === 'DELIBERATION' ? [{ throughPhase: 'DISCOVERY', exposedUnitIds: [], exposedDimensions: [], completeReconstructionAvailable: false }, { throughPhase: 'DELIBERATION', exposedUnitIds: ['u1'], exposedDimensions: ['WHAT'], completeReconstructionAvailable: true }] : [{ throughPhase: 'DISCOVERY', exposedUnitIds: ['u1'], exposedDimensions: ['WHAT'], completeReconstructionAvailable: false }], earliestCompleteReconstructionPhase: 'DELIBERATION', completeReconstructionBeforeDeliberation: false, fingerprint: 'release', immutable: true })

describe('BBL Player evidence adapter', () => {
  it('maps the frozen five-table catalog to the generic Player projection', () => {
    const result = createBblPlayerEvidenceProjection({ gameId: 'g1', playerId: 'p1', playerGameId: 'g1', tableNumber: 2, catalog: catalog(), releasePlan: release(), currentPhase: 'DISCOVERY' })
    expect(result.valid && result.projection.availableEvidenceRefs).toEqual([{ evidenceId: 'e1' }])
  })
  it('denies another table and future-phase content', () => {
    const wrongTable = createBblPlayerEvidenceProjection({ gameId: 'g1', playerId: 'p1', playerGameId: 'g1', tableNumber: 1, catalog: catalog(), releasePlan: release(), currentPhase: 'DISCOVERY' })
    expect(wrongTable.valid).toBe(true)
    if (wrongTable.valid) expect(wrongTable.projection.availableEvidenceRefs).toEqual([])
    const future = createBblPlayerEvidenceProjection({ gameId: 'g1', playerId: 'p1', playerGameId: 'g1', tableNumber: 2, catalog: catalog('DELIBERATION'), releasePlan: release('DELIBERATION'), currentPhase: 'DISCOVERY' })
    expect(future.valid).toBe(true)
    if (future.valid) expect(future.projection.availableEvidenceRefs).toEqual([])
  })
})
