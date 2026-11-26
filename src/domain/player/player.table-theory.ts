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
  /** Table Theory #2 only: the central lie the table agreed on and up to two cited pieces of evidence. */
  centralLieId: string | null
  centralLieLabel: string | null
  evidenceIds: readonly string[]
  createdAt: string
}>
export type TableTheoryChoice = Readonly<{ id: string; label: string }>
export type TableTheoryOptions = Readonly<{ centralLieChoices: readonly TableTheoryChoice[]; evidenceChoices: readonly TableTheoryChoice[] }>
export type TableTheorySubmission = Readonly<{
  checkpoint: TableTheoryCheckpoint
  suspectedPlayerId: string
  confidence: TableTheoryConfidence
  reason: string
  centralLieId?: string | null
  evidenceIds?: readonly string[]
}>

function choices(value: unknown): TableTheoryChoice[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'
    ? [{ id: (item as { id: string }).id, label: String((item as { label?: unknown }).label ?? (item as { id: string }).id) }]
    : [])
}

function stringList(value: unknown): string[] { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [] }

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: AppErrorCode; userMessage: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può registrare una teoria.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'Entra nella partita prima di registrare una teoria.' },
    TABLE_THEORY_INVALID: { code: 'VALIDATION', userMessage: 'Completa una teoria valida.' },
    TABLE_THEORY_CHECKPOINT_CLOSED: { code: 'CONFLICT', userMessage: 'Questo checkpoint non è aperto in questa fase.' },
    INVALID_THEORY_TARGET: { code: 'VALIDATION', userMessage: 'Scegli un altro Player come sospettato.' },
    INVALID_THEORY_WHAT: { code: 'VALIDATION', userMessage: 'Scegliete la menzogna centrale tra quelle proposte.' },
    INVALID_THEORY_EVIDENCE: { code: 'VALIDATION', userMessage: 'Citate al massimo due prove arrivate al vostro tavolo.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? 'Teoria del tavolo non disponibile.', { cause: error, retryable: !mapped }))
}

type TableTheoryRow = { id: string; game_id: string; game_table_id: string; table_number?: number; checkpoint: string; revision: number; phase: string; suspected_player_id: string; suspected_player_name?: string; confidence: string; reason: string; central_lie_id?: string | null; central_lie_label?: string | null; evidence_ids?: unknown; created_at: string }

function mapEntry(row: TableTheoryRow): TableTheoryEntry {
  return { id: row.id, gameId: row.game_id, gameTableId: row.game_table_id, tableNumber: row.table_number ?? 0, checkpoint: row.checkpoint as TableTheoryCheckpoint, revision: row.revision, phase: row.phase, suspectedPlayerId: row.suspected_player_id, suspectedPlayerName: row.suspected_player_name ?? '', confidence: row.confidence as TableTheoryConfidence, reason: row.reason, centralLieId: row.central_lie_id ?? null, centralLieLabel: row.central_lie_label ?? null, evidenceIds: stringList(row.evidence_ids), createdAt: row.created_at }
}

export function hasTableTheoryChanged(entries: readonly TableTheoryEntry[], checkpoint: TableTheoryCheckpoint): boolean {
  const revisions = entries.filter((entry) => entry.checkpoint === checkpoint).sort((a, b) => a.revision - b.revision)
  return revisions.length > 1 && revisions.some((entry, index) => index > 0 && (entry.suspectedPlayerId !== revisions[index - 1].suspectedPlayerId || entry.confidence !== revisions[index - 1].confidence || entry.reason !== revisions[index - 1].reason || entry.centralLieId !== revisions[index - 1].centralLieId || entry.evidenceIds.join('|') !== revisions[index - 1].evidenceIds.join('|')))
}

export async function loadMyTableTheoryOptions(gameCode: string): Promise<Result<TableTheoryOptions>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_table_theory_options', { game_code: gameCode })
  if (error) { logger.warn('Table theory options load failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return ok({ centralLieChoices: choices(row?.central_lie_choices), evidenceChoices: choices(row?.evidence_choices) })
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

export async function submitMyTableTheory(gameCode: string, input: TableTheorySubmission): Promise<Result<TableTheoryEntry>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  if (!input.suspectedPlayerId || !input.reason.trim()) return fail(appError('VALIDATION', 'Scegli un sospettato e scrivi una motivazione breve.'))
  const finalTheory = input.checkpoint === 'CHECKPOINT_2'
  if (finalTheory && !input.centralLieId) return fail(appError('VALIDATION', 'Scegliete la menzogna centrale.'))
  const { data, error } = await playerSupabaseClient.rpc('submit_my_table_theory', {
    game_code: gameCode, checkpoint: input.checkpoint, suspected_player_id: input.suspectedPlayerId, confidence: input.confidence, reason: input.reason.trim(),
    central_lie_id: finalTheory ? input.centralLieId ?? undefined : undefined,
    evidence_ids: finalTheory ? [...(input.evidenceIds ?? [])] : [],
  })
  if (error) { logger.warn('Table theory submission failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return row ? ok(mapEntry(row)) : fail(appError('UNKNOWN', 'Risposta teoria non valida.'))
}
