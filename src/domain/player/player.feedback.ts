import { appError, fail, ok, type AppErrorCode, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'

export type PlayerFeedbackInput = Readonly<{ fun: number; involvement: number; comfort: number; recommendScore: number; memorableMoment?: string | null }>
export type PlayerFeedback = PlayerFeedbackInput & Readonly<{ gameId: string; playerId: string; updatedAt: string }>

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: AppErrorCode; userMessage: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può inviare feedback.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'Partecipazione non trovata.' },
    FEEDBACK_INVALID: { code: 'VALIDATION', userMessage: 'Controlla le risposte del feedback.' },
    FEEDBACK_NOT_READY: { code: 'CONFLICT', userMessage: 'Il feedback sarà disponibile dopo la rivelazione.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? 'Feedback non disponibile.', { cause: error, retryable: !mapped }))
}

function valid(input: PlayerFeedbackInput): boolean {
  return [input.fun, input.involvement, input.comfort].every((value) => Number.isInteger(value) && value >= 1 && value <= 5) && Number.isInteger(input.recommendScore) && input.recommendScore >= 0 && input.recommendScore <= 10 && (input.memorableMoment ?? '').length <= 500
}

export async function loadMyPlayerFeedback(gameCode: string): Promise<Result<PlayerFeedback | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_player_feedback', { game_code: gameCode })
  if (error) { logger.warn('Player feedback load failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return ok(row ? { gameId: row.game_id, playerId: row.player_id, fun: row.fun, involvement: row.involvement, comfort: row.comfort, recommendScore: row.recommend_score, memorableMoment: row.memorable_moment ?? '', updatedAt: row.updated_at } : null)
}

export async function saveMyPlayerFeedback(gameCode: string, input: PlayerFeedbackInput): Promise<Result<PlayerFeedback>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  if (!valid(input)) return fail(appError('VALIDATION', 'Controlla le risposte del feedback.'))
  const { data, error } = await playerSupabaseClient.rpc('save_my_player_feedback', { game_code: gameCode, fun: input.fun, involvement: input.involvement, comfort: input.comfort, recommend_score: input.recommendScore, memorable_moment: input.memorableMoment?.trim() || undefined })
  if (error) { logger.warn('Player feedback save failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return row ? ok({ gameId: row.game_id, playerId: row.player_id, fun: row.fun, involvement: row.involvement, comfort: row.comfort, recommendScore: row.recommend_score, memorableMoment: row.memorable_moment ?? '', updatedAt: row.updated_at }) : fail(appError('UNKNOWN', 'Risposta feedback non valida.'))
}
