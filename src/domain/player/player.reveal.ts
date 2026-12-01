import { appError, fail, ok, type AppErrorCode, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'

export type PlayerFinalReveal = {
  status: 'AVAILABLE'
  liar_player_id: string
  liar_display_name: string
  accomplice_player_id: string
  accomplice_display_name: string
  scapegoat_player_id: string
  scapegoat_display_name: string
  controlled_lie_dimension: string | null
  truthful_value: string | null
  altered_value: string | null
  vote_target_player_id: string | null
  vote_target_display_name: string | null
  vote_is_correct: boolean | null
  source_kind?: 'PERSONALIZED' | 'BBL_SCENARIO'
  correct_what_label?: string | null
  correct_why_label?: string | null
  scapegoat_is_innocent?: boolean | null
  reveal_narrative?: string | null
  scapegoat_explanation?: string | null
  theory_submitted?: boolean | null
  theory_who_player_id?: string | null
  theory_who_display_name?: string | null
  theory_what_choice_id?: string | null
  theory_what_label?: string | null
  theory_why_choice_id?: string | null
  theory_why_label?: string | null
  theory_who_correct?: boolean | null
  theory_what_correct?: boolean | null
  theory_why_correct?: boolean | null
  theory_dimensions_correct?: number | null
}

export type PlayerRevealAggregates = Readonly<{
  voteDistribution: ReadonlyArray<{ playerId: string; displayName: string; votes: number }>
  confidenceDistribution: Readonly<Record<string, number>>
  theoryChanges: readonly Record<string, unknown>[]
}>
export type PlayerRevealKeyEvidence = Readonly<{ evidenceId: string; text: string }>

function mapError(error: { message: string }): Result<never> {
  const safe: Record<string, { code: AppErrorCode; userMessage: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può vedere la rivelazione.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'La tua presenza nella partita non è più attiva.' },
    REVEAL_NOT_READY: { code: 'CONFLICT', userMessage: 'La rivelazione non è ancora disponibile.' },
    REVEAL_AWAITING_REGIA: { code: 'CONFLICT', userMessage: 'Aspettate il via della Regia.' },
  }
  const mapped = safe[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? 'Rivelazione non disponibile.', { cause: error, retryable: !mapped }))
}

/** The server holds the outcome back until the Regia gives the go: until then there is nothing to show. */
const awaitingRegia = (error: { message: string } | null) => error?.message === 'REVEAL_AWAITING_REGIA'

export async function loadMyFinalReveal(gameCode: string): Promise<Result<PlayerFinalReveal | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  // One read for both scenario kinds: the server picks the projection, so no request fails on purpose.
  const { data, error } = await playerSupabaseClient.rpc('load_my_reveal' as never, { game_code: gameCode } as never) as { data: Array<Omit<PlayerFinalReveal, 'status'> & { status: string }> | null; error: { message: string } | null }
  if (awaitingRegia(error)) return ok(null)
  if (error) { logger.warn('Player final reveal failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  if (!row || row.status !== 'AVAILABLE') return ok(null)
  return ok(row as PlayerFinalReveal)
}

export async function loadMySimplifiedRevealAggregates(gameCode: string): Promise<Result<PlayerRevealAggregates | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_simplified_reveal_aggregates', { game_code: gameCode })
  if (awaitingRegia(error)) return ok(null)
  if (error) { logger.warn('Player reveal aggregates failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  if (!row || row.status !== 'AVAILABLE') return ok(null)
  return ok({ voteDistribution: Array.isArray(row.vote_distribution) ? row.vote_distribution as unknown as PlayerRevealAggregates['voteDistribution'] : [], confidenceDistribution: row.confidence_distribution && typeof row.confidence_distribution === 'object' ? row.confidence_distribution as Record<string, number> : {}, theoryChanges: Array.isArray(row.theory_changes) ? row.theory_changes as unknown as readonly Record<string, unknown>[] : [] })
}

export async function loadMySimplifiedRevealKeyEvidence(gameCode: string): Promise<Result<PlayerRevealKeyEvidence[]>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_simplified_reveal_key_evidence', { game_code: gameCode })
  if (awaitingRegia(error)) return ok([])
  if (error) { logger.warn('Player reveal key evidence failed', { cause: error }); return mapError(error) }
  const row = data?.[0] as { status?: string; key_evidence?: unknown } | undefined
  if (!row || row.status !== 'AVAILABLE' || !Array.isArray(row.key_evidence)) return ok([])
  return ok(row.key_evidence.filter((item): item is PlayerRevealKeyEvidence => Boolean(item && typeof item === 'object' && typeof (item as { evidenceId?: unknown }).evidenceId === 'string' && typeof (item as { text?: unknown }).text === 'string')))
}
