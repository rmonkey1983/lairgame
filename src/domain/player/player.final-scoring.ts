import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'

export type PlayerFinalScoringAnswer = Readonly<{
  voterPlayerId: string
  votedLiarPlayerId: string | null
  centralLieId: string | null
  evidenceIds: readonly string[]
  confidence: 'LOW' | 'MEDIUM' | 'HIGH' | null
  revision: number
  locked: boolean
}>

export type PlayerFinalScoringChoice = Readonly<{ id: string; label: string }>
export type PlayerFinalScoringOptions = Readonly<{
  gameId: string
  voterPlayerId: string
  required: boolean
  locked: boolean
  submitted: boolean
  liarChoices: readonly PlayerFinalScoringChoice[]
  centralLieChoices: readonly PlayerFinalScoringChoice[]
  evidenceChoices: readonly PlayerFinalScoringChoice[]
}>

export type PlayerTableScoringResult = Readonly<{
  tableNumber: number
  score: number | null
  rank: number | null
  tieGroup: number | null
  competitive: boolean
}>

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION'; message: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', message: 'Questa sessione non può partecipare.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', message: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'FORBIDDEN', message: 'Non sei più dentro questa partita.' },
    FINAL_VOTE_PHASE_REQUIRED: { code: 'CONFLICT', message: 'Il voto finale non è disponibile in questa fase.' },
    FINAL_VOTE_LOCKED: { code: 'CONFLICT', message: 'Il voto finale è già stato chiuso.' },
    INVALID_THEORY_WHO: { code: 'VALIDATION', message: 'La scelta del Bugiardo non è valida.' },
    SELF_VOTE_NOT_ALLOWED: { code: 'VALIDATION', message: 'Non puoi votare te stesso.' },
    INVALID_THEORY_WHAT: { code: 'VALIDATION', message: 'La menzogna centrale non è valida.' },
    INVALID_SCORING_EVIDENCE: { code: 'VALIDATION', message: 'Le evidenze selezionate non sono valide.' },
    SCORING_NOT_REQUIRED: { code: 'FORBIDDEN', message: 'Questa sessione non partecipa al punteggio investigativo.' },
    FINAL_SCORING_INCOMPLETE: { code: 'CONFLICT', message: 'Mancano risposte di scoring dei Player richiesti.' },
    REVEAL_NOT_READY: { code: 'CONFLICT', message: 'La classifica non è ancora disponibile.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.message ?? 'Impossibile aggiornare il punteggio finale.', { cause: error, retryable: !mapped }))
}

export async function loadMyFinalScoringOptions(gameCode: string): Promise<Result<PlayerFinalScoringOptions | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_final_scoring_options' as never, { game_code: gameCode } as never)
  if (error) { logger.warn('Final scoring options load failed', { cause: error }); return mapError(error) }
  const row = data?.[0] as Record<string, unknown> | undefined
  if (!row) return ok(null)
  const choices = (value: unknown): PlayerFinalScoringChoice[] => Array.isArray(value) ? value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const candidate = item as Record<string, unknown>
    return typeof candidate.id === 'string' && typeof candidate.label === 'string' ? [{ id: candidate.id, label: candidate.label }] : []
  }) : []
  return ok({
    gameId: String(row.game_id), voterPlayerId: String(row.voter_player_id), required: row.required === true, locked: row.locked === true, submitted: row.submitted === true,
    liarChoices: choices(row.liar_choices), centralLieChoices: choices(row.central_lie_choices), evidenceChoices: choices(row.evidence_choices),
  })
}

export async function loadMyFinalScoringAnswer(gameCode: string): Promise<Result<PlayerFinalScoringAnswer | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_final_scoring_answer' as never, { game_code: gameCode } as never)
  if (error) { logger.warn('Final scoring answer load failed', { cause: error }); return mapError(error) }
  const row = data?.[0] as Record<string, unknown> | undefined
  if (!row) return ok(null)
  if (!row.voted_liar_player_id && !row.central_lie_id && !row.evidence_ids && !row.confidence && Number(row.revision ?? 0) === 0) return ok(null)
  return ok({ voterPlayerId: String(row.voter_player_id), votedLiarPlayerId: row.voted_liar_player_id ? String(row.voted_liar_player_id) : null, centralLieId: row.central_lie_id ? String(row.central_lie_id) : null, evidenceIds: Array.isArray(row.evidence_ids) ? row.evidence_ids.map(String) : [], confidence: row.confidence === 'LOW' || row.confidence === 'MEDIUM' || row.confidence === 'HIGH' ? row.confidence : null, revision: Number(row.revision ?? 0), locked: row.locked === true })
}

export async function submitMyFinalScoringAnswer(gameCode: string, votedLiarPlayerId: string, centralLieId: string | null, evidenceIds: readonly string[], confidence: 'LOW' | 'MEDIUM' | 'HIGH' | null): Promise<Result<Pick<PlayerFinalScoringAnswer, 'voterPlayerId' | 'revision' | 'locked'>>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('submit_final_scoring_answer' as never, { game_code: gameCode, voted_liar_player_id: votedLiarPlayerId, central_lie_id: centralLieId, evidence_ids: [...evidenceIds], confidence } as never)
  if (error) { logger.warn('Final scoring answer submission failed', { cause: error }); return mapError(error) }
  const row = data?.[0] as Record<string, unknown> | undefined
  return row ? ok({ voterPlayerId: String(row.voter_player_id), revision: Number(row.revision), locked: row.locked === true }) : fail(appError('UNKNOWN', 'Impossibile registrare il punteggio finale.'))
}

export async function loadMyTableScoringResults(gameCode: string): Promise<Result<PlayerTableScoringResult[]>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_table_scoring_results' as never, { game_code: gameCode } as never)
  if (error) { logger.warn('Table scoring results load failed', { cause: error }); return mapError(error) }
  const rows = (data ?? []) as unknown as Record<string, unknown>[]
  return ok(rows.map((row) => ({ tableNumber: Number(row.table_number), score: row.score === null ? null : Number(row.score), rank: row.rank === null ? null : Number(row.rank), tieGroup: row.tie_group === null ? null : Number(row.tie_group), competitive: row.competitive === true })))
}
