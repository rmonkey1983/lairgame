import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../lib/supabase/database.types'
import type { PlayerEvidenceProjection } from '../../domain/brain/brain.player-evidence-projection'
import { type PlayerEvidenceDelivery } from '../../domain/brain/brain.player-evidence-delivery'

type Client = SupabaseClient<Database>
type Row = Readonly<Record<string, unknown>>
export class PlayerEvidenceDeliveryPersistenceError extends Error { readonly code: string; constructor(code: string, message: string) { super(message); this.code = code; this.name = 'PlayerEvidenceDeliveryPersistenceError' } }
function text(row: Row, key: string): string { const value = row[key]; if (typeof value !== 'string' || value.trim() === '') throw new PlayerEvidenceDeliveryPersistenceError('INVALID_DELIVERY', `Missing ${key}`); return value }
function rowToDelivery(row: Row): PlayerEvidenceDelivery {
  const sequence = row.delivered_sequence
  if (!Number.isInteger(sequence) || (sequence as number) < 1) throw new PlayerEvidenceDeliveryPersistenceError('INVALID_DELIVERY', 'Invalid delivery sequence')
  return Object.freeze({ id: text(row, 'id'), gameId: text(row, 'game_id'), playerId: text(row, 'player_id'), evidenceId: text(row, 'evidence_id'), projectionFingerprint: text(row, 'projection_fingerprint'), deliveredSequence: sequence as number, deliveredAt: text(row, 'delivered_at'), fingerprint: text(row, 'fingerprint'), immutable: true })
}
export interface PlayerEvidenceDeliveryPersistence {
  deliver(projection: PlayerEvidenceProjection, evidenceId: string): Promise<PlayerEvidenceDelivery>
  listMine(gameId: string): Promise<readonly PlayerEvidenceDelivery[]>
}
export function createPlayerEvidenceDeliveryPersistence(client: Client): PlayerEvidenceDeliveryPersistence {
  return {
    async deliver(projection, evidenceId) {
      if (!projection?.immutable) throw new PlayerEvidenceDeliveryPersistenceError('INVALID_PROJECTION', 'Projection is required')
      if (!projection.availableEvidenceRefs.some(item => item.evidenceId === evidenceId)) throw new PlayerEvidenceDeliveryPersistenceError('EVIDENCE_NOT_AVAILABLE', 'Evidence is not in the projection')
      const { data, error } = await client.rpc('save_player_evidence_delivery' as never, { game_id: projection.gameId, player_id: projection.playerId, evidence_id: evidenceId, projection_fingerprint: projection.projectionFingerprint } as never)
      if (error || !Array.isArray(data) || !data[0]) throw new PlayerEvidenceDeliveryPersistenceError('PERSISTENCE_FAILED', error?.message ?? 'Empty delivery result')
      return rowToDelivery(data[0] as Row)
    },
    async listMine(gameId) {
      if (!gameId?.trim()) throw new PlayerEvidenceDeliveryPersistenceError('INVALID_GAME_ID', 'Game ID is required')
      const { data, error } = await client.rpc('load_my_player_evidence_deliveries' as never, { game_id: gameId } as never)
      if (error) throw new PlayerEvidenceDeliveryPersistenceError('LOAD_FAILED', error.message)
      const rows = data as unknown as unknown[]
      if (!Array.isArray(rows)) return []
      return Object.freeze(rows.map((row: unknown) => rowToDelivery(row as Row)))
    },
  }
}
