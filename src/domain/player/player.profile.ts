import { appError, fail, ok, type AppErrorCode, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'
import type { ExposureLevel, ParticipationLevel, SocialStyle } from '../brain/brain.types'

export type PlayerQuickProfile = Readonly<{
  participationLevel: ParticipationLevel
  exposureLevel: ExposureLevel
  socialStyle: SocialStyle
}>

export type PersistedPlayerQuickProfile = PlayerQuickProfile & Readonly<{
  gameId: string
  playerId: string
  updatedAt: string
}>

const levels: readonly string[] = ['low', 'medium', 'high']
const styles: readonly string[] = ['observer', 'balanced', 'expressive']

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: AppErrorCode; userMessage: string }> = {
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può compilare il profilo.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
    PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'Entra nella partita prima di compilare il profilo.' },
    PROFILE_INVALID: { code: 'VALIDATION', userMessage: 'Completa le tre scelte del profilo.' },
    PROFILE_PHASE_CLOSED: { code: 'CONFLICT', userMessage: 'Il profilo non è più modificabile in questa fase.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? 'Profilo non disponibile.', { cause: error, retryable: !mapped }))
}

export function validatePlayerQuickProfile(profile: Partial<PlayerQuickProfile>): string | null {
  if (!levels.includes(profile.participationLevel ?? '')) return 'Scegli quanto vuoi partecipare.'
  if (!levels.includes(profile.exposureLevel ?? '')) return 'Scegli quanto vuoi esporti.'
  if (!styles.includes(profile.socialStyle ?? '')) return 'Scegli il tuo stile sociale.'
  return null
}

export async function saveMyPlayerQuickProfile(gameCode: string, profile: PlayerQuickProfile): Promise<Result<PersistedPlayerQuickProfile>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const validation = validatePlayerQuickProfile(profile)
  if (validation) return fail(appError('VALIDATION', validation))
  const { data, error } = await playerSupabaseClient.rpc('save_my_player_profile', {
    game_code: gameCode,
    participation_level: profile.participationLevel,
    exposure_level: profile.exposureLevel,
    social_style: profile.socialStyle,
  })
  if (error) { logger.warn('Player profile save failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return row
    ? ok({ gameId: row.game_id, playerId: row.player_id, participationLevel: row.participation_level as ParticipationLevel, exposureLevel: row.exposure_level as ExposureLevel, socialStyle: row.social_style as SocialStyle, updatedAt: row.updated_at })
    : fail(appError('UNKNOWN', 'Risposta profilo non valida.'))
}

export async function loadMyPlayerQuickProfile(gameCode: string): Promise<Result<PersistedPlayerQuickProfile | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('load_my_player_profile', { game_code: gameCode })
  if (error) { logger.warn('Player profile load failed', { cause: error }); return mapError(error) }
  const row = data?.[0]
  return ok(row ? { gameId: row.game_id, playerId: row.player_id, participationLevel: row.participation_level as ParticipationLevel, exposureLevel: row.exposure_level as ExposureLevel, socialStyle: row.social_style as SocialStyle, updatedAt: row.updated_at } : null)
}
