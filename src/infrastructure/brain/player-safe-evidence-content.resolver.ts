import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../lib/supabase/database.types'
import type { PlayerSafeEvidenceContent } from '../../domain/brain/brain.player-safe-evidence-content'

type Client = SupabaseClient<Database>
type Row = Readonly<Record<string, unknown>>
export class PlayerSafeEvidenceContentResolverError extends Error { readonly code: string; constructor(code: string, message: string) { super(message); this.code = code; this.name = 'PlayerSafeEvidenceContentResolverError' } }
const required = (row: Row, key: string): string => { const value = row[key]; if (typeof value !== 'string' || value.trim() === '') throw new PlayerSafeEvidenceContentResolverError('INVALID_CONTENT', `Missing ${key}`); return value }

export interface PlayerSafeEvidenceContentResolver {
  resolveMine(gameId: string, evidenceId: string): Promise<PlayerSafeEvidenceContent>
}

/** Server/RPC boundary: the browser supplies only game/evidence references. */
export function createPlayerSafeEvidenceContentResolver(client: Client): PlayerSafeEvidenceContentResolver {
  return {
    async resolveMine(gameId, evidenceId) {
      if (!gameId.trim() || !evidenceId.trim()) throw new PlayerSafeEvidenceContentResolverError('INVALID_INPUT', 'Game and evidence are required')
      const { data, error } = await client.rpc('resolve_my_player_safe_evidence_content_v2' as never, { game_id: gameId, evidence_id: evidenceId } as never)
      if (error) {
        const code = /CONTENT_UNAVAILABLE/.test(error.message) ? 'CONTENT_UNAVAILABLE' : /PLAYER_EVIDENCE_NOT_DELIVERED|PLAYER_GAME_ACCESS_DENIED/.test(error.message) ? 'EVIDENCE_NOT_AUTHORIZED' : 'RESOLUTION_FAILED'
        throw new PlayerSafeEvidenceContentResolverError(code, code === 'CONTENT_UNAVAILABLE' ? 'Content unavailable' : 'Evidence unavailable')
      }
      if (!Array.isArray(data) || !data[0]) throw new PlayerSafeEvidenceContentResolverError('CONTENT_UNAVAILABLE', 'Content unavailable')
      const row = data[0] as Row
      const kind = row.presentation_kind
      if (kind !== undefined && kind !== 'INFORMATION' && kind !== 'DOUBT' && kind !== 'PROMPT') throw new PlayerSafeEvidenceContentResolverError('INVALID_CONTENT', 'Invalid presentation kind')
      return Object.freeze({ ...(kind ? { presentationKind: kind } : {}), gameId: required(row, 'game_id'), playerId: required(row, 'player_id'), evidenceId: required(row, 'evidence_id'), text: required(row, 'text'), contentVersion: required(row, 'content_version'), fingerprint: required(row, 'fingerprint'), immutable: true })
    },
  }
}
