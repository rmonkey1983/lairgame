import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'

export type RecoveryRequest = Readonly<{
  request_id: string
  player_id: string
  nickname: string
  table_number: number
  seat_number: number
  status: string
  expires_at: string
  requested_at: string | null
}>
export type RecoveryChallenge = Readonly<{
  request_id: string
  game_code: string
  player_id: string
  nickname: string
  expires_at: string
  challenge_code: string
}>

function mapError(error: { message: string }): Result<never> {
  const messages: Record<string, { code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION'; message: string }> = {
    AUTH_REQUIRED: { code: 'UNAUTHORIZED', message: 'Sessione Staff non disponibile.' },
    STAFF_AUTH_REQUIRED: { code: 'FORBIDDEN', message: 'Accesso Regia richiesto.' },
    STAFF_ACCESS_DENIED: { code: 'FORBIDDEN', message: 'Accesso Regia non autorizzato.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', message: 'Partita non trovata.' },
    PLAYER_NOT_FOUND: { code: 'NOT_FOUND', message: 'Player non trovato in questa partita.' },
    RECOVERY_ALREADY_PENDING: { code: 'CONFLICT', message: 'Esiste già un recupero aperto per questo Player.' },
    RECOVERY_ALREADY_USED: { code: 'CONFLICT', message: 'Questo recupero è già stato completato.' },
    RECOVERY_NOT_FOUND: { code: 'NOT_FOUND', message: 'Richiesta di recupero non trovata.' },
    RECOVERY_NOT_READY: { code: 'CONFLICT', message: 'Il Player deve prima presentare il codice dal nuovo dispositivo.' },
    RECOVERY_REPLACEMENT_ALREADY_JOINED: { code: 'CONFLICT', message: 'Il nuovo dispositivo è già associato a un altro Player.' },
    RECOVERY_IDENTITY_CHANGED: { code: 'CONFLICT', message: 'L’identità originale è cambiata: recupero annullato.' },
    RECOVERY_CONCURRENT: { code: 'CONFLICT', message: 'Il recupero è stato gestito da un’altra Regia.' },
  }
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.message ?? 'Operazione di recupero non riuscita.', { cause: error, retryable: !mapped }))
}

export async function listPlayerRecoveryRequests(gameCode: string): Promise<Result<RecoveryRequest[]>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.'))
  const { data, error } = await staffSupabaseClient.rpc('list_player_recovery_requests', { game_code: gameCode })
  if (error) return mapError(error)
  return ok((data ?? []) as RecoveryRequest[])
}

export async function createPlayerRecoveryChallenge(gameCode: string, playerId: string): Promise<Result<RecoveryChallenge>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.'))
  const { data, error } = await staffSupabaseClient.rpc('create_player_recovery_challenge', { game_code: gameCode, player_id: playerId, command_id: crypto.randomUUID() })
  if (error || !data?.[0]) return error ? mapError(error) : fail(appError('UNKNOWN', 'Codice di recupero non disponibile.'))
  return ok(data[0] as RecoveryChallenge)
}

export async function rejectPlayerRecovery(requestId: string): Promise<Result<{ status: string }>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.'))
  const { data, error } = await staffSupabaseClient.rpc('reject_player_recovery', { request_id: requestId })
  if (error || !data?.[0]) return error ? mapError(error) : fail(appError('UNKNOWN', 'Risposta di annullamento non valida.'))
  return ok({ status: data[0].status })
}

export async function listPlayerExclusions(gameCode: string): Promise<Result<string[]>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.'))
  const { data, error } = await staffSupabaseClient.rpc('list_player_exclusions', { game_code: gameCode })
  return error ? mapError(error) : ok((data ?? []).map((row) => row.excluded_player_id))
}

export async function setPlayerExclusion(gameCode: string, playerId: string, excluded: boolean): Promise<Result<void>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.'))
  const { error } = await staffSupabaseClient.rpc('set_player_exclusion', { game_code: gameCode, player_id: playerId, excluded, command_id: crypto.randomUUID() })
  return error ? mapError(error) : ok(undefined)
}

export async function approvePlayerRecovery(requestId: string): Promise<Result<{ status: string }>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.'))
  const { data, error } = await staffSupabaseClient.rpc('approve_player_recovery', { request_id: requestId })
  if (error || !data?.[0]) return error ? mapError(error) : fail(appError('UNKNOWN', 'Risposta di approvazione non valida.'))
  return ok(data[0] as { status: string })
}
