import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'
import type { FinalTheoryBlueprintV2, FinalTheoryV2 } from '../brain/brain.final-theory-v2'

export type PlayerFinalTheoryV2 = FinalTheoryV2 & Readonly<{ whoChoices: readonly { id: string; label: string }[]; whatChoices: readonly { id: string; label: string }[]; whyChoices: readonly { id: string; label: string }[] }>

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION'; message: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', message: 'Questa sessione non può partecipare.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', message: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'FORBIDDEN', message: 'Non sei più dentro questa partita.' },
    FINAL_VOTE_PHASE_REQUIRED: { code: 'CONFLICT', message: 'La teoria finale non è disponibile in questa fase.' },
    FINAL_VOTE_LOCKED: { code: 'CONFLICT', message: 'La teoria finale è già stata chiusa.' },
    FINAL_THEORY_V2_UNAVAILABLE: { code: 'CONFLICT', message: 'La teoria finale strutturata non è disponibile per questa partita.' },
    FINAL_THEORY_NOT_READY: { code: 'CONFLICT', message: 'La teoria finale non è ancora pronta.' },
    INVALID_THEORY_WHO: { code: 'VALIDATION', message: 'La scelta CHI non è valida.' },
    INVALID_THEORY_WHAT: { code: 'VALIDATION', message: 'La scelta COSA non è valida.' },
    INVALID_THEORY_WHY: { code: 'VALIDATION', message: 'La scelta PERCHÉ non è valida.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.message ?? 'Impossibile aggiornare la teoria finale.', { cause: error, retryable: !mapped }))
}

export async function loadMyFinalTheoryV2(gameCode: string): Promise<Result<PlayerFinalTheoryV2 | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_final_theory_v2' as never, { game_code: gameCode } as never)
  if (error) {
    if (error.message === 'FINAL_THEORY_V2_UNAVAILABLE') return ok(null)
    logger.warn('Final theory load failed', { cause: error })
    return mapError(error)
  }
  const row = data?.[0] as (Record<string, unknown> & { what_choices: FinalTheoryBlueprintV2['whatChoices']; why_choices: FinalTheoryBlueprintV2['whyChoices'] }) | undefined
  if (!row) return ok(null)
  return ok({ gameId: String(row.game_id), voterPlayerId: String(row.voter_player_id), whoPlayerId: row.who_player_id ? String(row.who_player_id) : '', whatChoiceId: row.what_choice_id ? String(row.what_choice_id) : '', whyChoiceId: row.why_choice_id ? String(row.why_choice_id) : '', revision: Number(row.revision ?? 0), submittedAt: String(row.submitted_at ?? ''), locked: row.locked === true, whoChoices: (row.who_choices as { id: string; label: string }[]).map(({ id, label }) => ({ id, label })), whatChoices: row.what_choices.map(({ id, label }) => ({ id, label })), whyChoices: row.why_choices.map(({ id, label }) => ({ id, label })) })
}

export async function submitMyFinalTheoryV2(gameCode: string, whoPlayerId: string, whatChoiceId: string, whyChoiceId: string): Promise<Result<FinalTheoryV2>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('submit_final_theory_v2' as never, { game_code: gameCode, who_player_id: whoPlayerId, what_choice_id: whatChoiceId, why_choice_id: whyChoiceId } as never)
  if (error) { logger.warn('Final theory submission failed', { cause: error }); return mapError(error) }
  const row = data?.[0] as Record<string, unknown> | undefined
  return row ? ok({ gameId: String(row.game_id), voterPlayerId: String(row.voter_player_id), whoPlayerId: String(row.who_player_id), whatChoiceId: String(row.what_choice_id), whyChoiceId: String(row.why_choice_id), revision: Number(row.revision), submittedAt: String(row.submitted_at), locked: row.locked === true }) : fail(appError('UNKNOWN', 'Impossibile registrare la teoria finale.'))
}
