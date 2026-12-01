import type { SupabaseClient } from '@supabase/supabase-js'
import type { PlayerSignal } from '../../domain/brain/brain.player-signals'
import type { Database } from '../../lib/supabase/database.types'

type SignalRow = Database['public']['Functions']['load_staff_brain_player_signals']['Returns'][number]
const kinds = new Set<PlayerSignal['kind']>(['TABLE_THEORY', 'FINAL_VOTE'])
const confidences = new Set(['LOW', 'MEDIUM', 'HIGH'])

/** Staff-only read of the theories and votes the Players saved, oldest first. */
export async function loadStaffBrainPlayerSignals(client: SupabaseClient<Database>, gameCode: string): Promise<PlayerSignal[]> {
  const { data, error } = await client.rpc('load_staff_brain_player_signals', { game_code: gameCode })
  if (error) throw new Error(error.message)
  return ((data ?? []) as SignalRow[]).flatMap((row) => {
    if (!kinds.has(row.signal_kind as PlayerSignal['kind']) || !row.actor_player_id || !row.target_player_id) return []
    const confidence = row.confidence && confidences.has(row.confidence) ? row.confidence as PlayerSignal['confidence'] : null
    return [{ signalId: row.signal_id, kind: row.signal_kind as PlayerSignal['kind'], actorPlayerId: row.actor_player_id, targetPlayerId: row.target_player_id, confidence, narrativePhase: row.narrative_phase, occurredAt: row.occurred_at }]
  })
}
