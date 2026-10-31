import { appError, fail, ok, type AppErrorCode, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'

export type TableTheoryCheckpoint = 'CHECKPOINT_1' | 'CHECKPOINT_2'
export type TableTheoryConfidence = 'LOW' | 'MEDIUM' | 'HIGH'
export type TableTheoryCandidate = Readonly<{ playerId: string; displayName: string; avatarPath?: string | null }>
export type TableTheoryEntry = Readonly<{
  id: string
  gameId: string
  gameTableId: string
  tableNumber: number
  checkpoint: TableTheoryCheckpoint
  revision: number
  phase: string
  suspectedPlayerId: string
  suspectedPlayerName: string
  confidence: TableTheoryConfidence
  reason: string
  createdAt: string
}>

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: AppErrorCode; userMessage: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può registrare una teoria.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'Entra nella partita prima di registrare una teoria.' },
    TABLE_THEORY_INVALID: { code: 'VALIDATION', userMessage: 'Completa una teoria valida.' },
    TABLE_THEORY_CHECKPOINT_CLOSED: { code: 'CONFLICT', userMessage: 'Questo checkpoint non è aperto in questa fase.' },
    INVALID_THEORY_TARGET: { code: 'VALIDATION', userMessage: 'Scegli un altro Player come sospettato.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? 'Teoria del tavolo non disponibile.', { cause: error, retryable: !mapped }))
}

function mapEntry(row: { id: string; game_id: string; game_table_id: string; table_number: number; checkpoint: string; revision: number; phase: string; suspected_player_id: string; suspected_player_name: string; confidence: string; reason: string; created_at: string }): TableTheoryEntry {
  return { id: row.id, gameId: row.game_id, gameTableId: row.game_table_id, tableNumber: row.table_number, checkpoint: row.checkpoint as TableTheoryCheckpoint, revision: row.revision, phase: row.phase, suspectedPlayerId: row.suspected_player_id, suspectedPlayerName: row.suspected_player_name, confidence: row.confidence as TableTheoryConfidence, reason: row.reason, createdAt: row.created_at }
}

export function hasTableTheoryChanged(entries: readonly TableTheoryEntry[], checkpoint: TableTheoryCheckpoint): boolean {
  const revisions = entries.filter((entry) => entry.checkpoint === checkpoint).sort((a, b) => a.revision - b.revision)
  return revisions.length > 1 && revisions.some((entry, index) => index > 0 && (entry.suspectedPlayerId !== revisions[index - 1].suspectedPlayerId || entry.confidence !== revisions[index - 1].confidence || entry.reason !== revisions[index - 1].reason))
}

export async function loadMyTableTheoryCandidates(gameCode: string): Promise<Result<TableTheoryCandidate[]>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_table_theory_candidates', { game_code: gameCode })
  if (error) { logger.warn('Table theory candidates load failed', { cause: error }); return mapError(error) }
  return ok((data ?? []).map((row) => ({ playerId: row.player_id, displayName: row.display_name, avatarPath: null })))
}

export async function loadMyTableTheory(gameCode: string): Promise<Result<TableTheoryEntry[]>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_table_theory', { game_code: gameCode })
  if (error) { logger.warn('Table theory load failed', { cause: error }); return mapError(error) }
  return ok((data ?? []).map(mapEntry))
}

export async function submitMyTableTheory(gameCode: string, input: { checkpoint: TableTheoryCheckpoint; suspectedPlayerId: string; confidence: TableTheoryConfidence; reason: string }): Promise<Result<TableTheoryEntry>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  if (!input.suspectedPlayerId || !input.reason.trim()) return fail(appError('VALIDATION', 'Scegli un sospettato e scrivi una motivazione breve.'))
  const { data, error } = await playerSupabaseClient.rpc('submit_my_table_theory', { game_code: gameCode, checkpoint: input.checkpoint, suspected_player_id: input.suspectedPlayerId, confidence: input.confidence, reason: input.reason.trim() })
  if (error) { logger.warn('Table theory submission failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return row ? ok({ id: row.id, gameId: row.game_id, gameTableId: row.game_table_id, tableNumber: 0, checkpoint: row.checkpoint as TableTheoryCheckpoint, revision: row.revision, phase: row.phase, suspectedPlayerId: row.suspected_player_id, suspectedPlayerName: '', confidence: row.confidence as TableTheoryConfidence, reason: row.reason, createdAt: row.created_at }) : fail(appError('UNKNOWN', 'Risposta teoria non valida.'))
}
