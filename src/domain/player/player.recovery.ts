import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { playerSupabaseClient } from '../../lib/supabase/player-client'
import { ensureAnonymousPlayerSession } from './player.auth'

export type PlayerRecoveryState = 'normal' | 'reconnect' | 'rebind_required' | 'rebind_pending' | 'recovered'

export type PlayerRecoveryContract = {
  state: PlayerRecoveryState
  playerId: string
  gameCode: string
}

export const PLAYER_RECOVERY_STATES: readonly PlayerRecoveryState[] = [
  'normal', 'reconnect', 'rebind_required', 'rebind_pending', 'recovered',
]

export const PLAYER_RECOVERY_INVARIANTS = [
  'recovery_preserves_logical_player_identity',
  'recovery_preserves_game',
  'recovery_does_not_change_table_or_seat_automatically',
  'recovery_does_not_change_role',
  'recovery_does_not_duplicate_player',
  'recovery_is_server_authorized',
  'rebind_requires_staff_approval',
  'recovery_is_auditable',
] as const

export type PlayerRecoveryResult = { request_id: string; game_code: string; player_id: string; status: string; expires_at: string }

function mapRecoveryError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'CONFLICT' | 'VALIDATION' | 'NOT_FOUND'; message: string }> = {
    AUTH_REQUIRED: { code: 'UNAUTHORIZED', message: 'Sessione non disponibile. Riprova.' },
    AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', message: 'Questo dispositivo non può avviare un recupero Player.' },
    RECOVERY_CODE_INVALID: { code: 'VALIDATION', message: 'Codice di recupero non valido.' },
    RECOVERY_CODE_EXPIRED: { code: 'CONFLICT', message: 'Il codice è scaduto. Chiedi alla Regia un nuovo codice.' },
    RECOVERY_CODE_BOUND: { code: 'CONFLICT', message: 'Questo codice è già associato a un altro dispositivo.' },
    RECOVERY_ALREADY_PENDING: { code: 'CONFLICT', message: 'Questo recupero è già in corso. Attendi la Regia.' },
    RECOVERY_ALREADY_USED: { code: 'CONFLICT', message: 'Questo recupero è già stato completato.' },
    RECOVERY_NOT_AVAILABLE: { code: 'CONFLICT', message: 'Questo recupero non è più disponibile.' },
    RECOVERY_NOT_READY: { code: 'CONFLICT', message: 'Il recupero non è ancora pronto per questo dispositivo.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.message ?? 'Impossibile richiedere il recupero.', { cause: error, retryable: !mapped }))
}

export async function requestPlayerRecovery(gameCode: string, challengeCode: string): Promise<Result<PlayerRecoveryResult>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const session = await ensureAnonymousPlayerSession()
  if (!session.ok) return session
  const { data, error } = await playerSupabaseClient.rpc('request_player_recovery', { game_code: gameCode, challenge_code: challengeCode.trim() })
  if (error || !data?.[0]) return error ? mapRecoveryError(error) : fail(appError('UNKNOWN', 'Risposta di recupero non valida.'))
  return ok(data[0])
}
