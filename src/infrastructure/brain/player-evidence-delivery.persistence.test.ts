import { describe, expect, it } from 'vitest'
import { createOperationalSimulationFixture } from '../../domain/brain/brain.operational-simulation'
import { createPlayerEvidenceDeliveryPersistence, PlayerEvidenceDeliveryPersistenceError } from './player-evidence-delivery.persistence'

describe('v0.55 delivery persistence adapter', () => {
  it('passes only projected evidence to the save RPC and loads Player-safe rows', async () => {
    const f = createOperationalSimulationFixture(); const id = f.graph.fragments[0]!.fragmentId
    const projection = { gameId: f.gameId, playerId: 'p1', tableId: 't1', releasePhase: 'INVESTIGATION' as const, availableEvidenceRefs: [{ evidenceId: id }], projectionFingerprint: 'projection-1', immutable: true as const }
    const row = { id: 'delivery-1', game_id: f.gameId, player_id: 'p1', evidence_id: id, projection_fingerprint: 'projection-1', delivered_sequence: 1, delivered_at: '2026-09-17T10:00:00.000Z', fingerprint: 'server-fingerprint' }
    const calls: string[] = []; const client = { rpc: async (name: string) => { calls.push(name); return { data: [row], error: null } } } as never
    const persistence = createPlayerEvidenceDeliveryPersistence(client)
    const saved = await persistence.deliver(projection, id); const loaded = await persistence.listMine(f.gameId)
    expect(saved.evidenceId).toBe(id); expect(loaded).toHaveLength(1); expect(calls).toEqual(['save_player_evidence_delivery', 'load_my_player_evidence_deliveries'])
  })
  it('rejects delivery before RPC when evidence is outside the projection', async () => {
    const client = { rpc: async () => { throw new Error('must not call') } } as never
    const persistence = createPlayerEvidenceDeliveryPersistence(client)
    const projection = { gameId: 'g', playerId: 'p', tableId: 't', releasePhase: 'INVESTIGATION' as const, availableEvidenceRefs: [], projectionFingerprint: 'x', immutable: true as const }
    await expect(persistence.deliver(projection, 'unavailable')).rejects.toMatchObject({ code: 'EVIDENCE_NOT_AVAILABLE' } satisfies Partial<PlayerEvidenceDeliveryPersistenceError>)
  })
})
