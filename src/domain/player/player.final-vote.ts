import { appError, fail, ok, type AppErrorCode, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'

export type PlayerFinalVote = { session_id: string; target_player_id: string; confidence: 'LOW' | 'MEDIUM' | 'HIGH' | null; submitted_at: string; updated_at: string }
export type PlayerFinalVoteCandidate = { player_id: string; display_name: string; table_number?: number; avatar_path?: string | null }

function mapError(error: { message: string }): Result<never> {
  const safe: Record<string, { code: AppErrorCode; userMessage: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può votare.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'Non sei più dentro questa partita.' },
    FINAL_VOTE_PHASE_REQUIRED: { code: 'CONFLICT', userMessage: 'Il voto finale non è disponibile in questa fase.' },
    FINAL_VOTE_LOCKED: { code: 'CONFLICT', userMessage: 'Il voto finale è già stato chiuso.' },
    INVALID_VOTE_TARGET: { code: 'CONFLICT', userMessage: 'Target di voto non valido.' },
    INVALID_VOTE_CONFIDENCE: { code: 'VALIDATION', userMessage: 'Confidenza non valida.' },
  }
  const mapped = safe[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? 'Impossibile registrare il voto.', { cause: error, retryable: !mapped }))
}

export async function loadMyFinalVoteCandidates(gameCode: string): Promise<Result<PlayerFinalVoteCandidate[]>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_final_vote_candidates', { game_code: gameCode })
  if (error) { logger.warn('Final vote candidates load failed', { cause: error }); return mapError(error) }
  return ok((data ?? []) as PlayerFinalVoteCandidate[])
}

export async function submitMyFinalVote(gameCode: string, targetPlayerId: string, confidence: PlayerFinalVote['confidence'] = null): Promise<Result<PlayerFinalVote>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('submit_final_vote', { game_code: gameCode, target_player_id: targetPlayerId, ...(confidence ? { confidence } : {}) })
  if (error) { logger.warn('Final vote submission failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return row ? ok(row as PlayerFinalVote) : fail(appError('UNKNOWN', 'Impossibile registrare il voto.'))
}

export async function loadMyFinalVote(gameCode: string): Promise<Result<PlayerFinalVote | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_final_vote', { game_code: gameCode })
  if (error) { logger.warn('Final vote load failed', { cause: error }); return mapError(error) }
  return ok((data?.[0] as PlayerFinalVote | undefined) ?? null)
}
