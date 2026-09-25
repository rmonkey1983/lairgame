import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../lib/supabase/database.types'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'

export type BblEvidenceRelease = Readonly<{ gameId: string; gameCode: string; narrativePhase: string; deliveredCount: number; commandId: string }>
export class BblScenarioRuntimePersistenceError extends Error { readonly code: string; constructor(code: string, message: string) { super(message); this.name = 'BblScenarioRuntimePersistenceError'; this.code = code } }

type Client = SupabaseClient<Database>

/** Explicit Staff/runtime release boundary. It does not create content and is
 * intentionally separate from phase transitions. */
export async function releaseBblScenarioEvidence(gameCode: string, commandId = crypto.randomUUID(), client: Client | null = staffSupabaseClient): Promise<BblEvidenceRelease> {
  if (!client || !gameCode.trim()) throw new BblScenarioRuntimePersistenceError('INVALID_INPUT', 'Game code is required')
  const { data, error } = await client.rpc('release_bbl_scenario_evidence' as never, { game_code: gameCode, command_id: commandId } as never)
  if (error || !Array.isArray(data) || !data[0]) throw new BblScenarioRuntimePersistenceError('RELEASE_FAILED', error?.message ?? 'Evidence release failed')
  const row = data[0] as Record<string, unknown>
  if (typeof row.game_id !== 'string' || typeof row.game_code !== 'string' || typeof row.narrative_phase !== 'string' || typeof row.delivered_count !== 'number' || typeof row.command_id !== 'string') throw new BblScenarioRuntimePersistenceError('INVALID_RELEASE_RESULT', 'Invalid release result')
  return Object.freeze({ gameId: row.game_id, gameCode: row.game_code, narrativePhase: row.narrative_phase, deliveredCount: row.delivered_count, commandId: row.command_id })
}
