import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'

export type StaffGameAuthorityStatus = {
  game_id: string
  game_code: string
  ready: boolean
}

export async function getStaffGameAuthorityStatus(gameCode: string): Promise<Result<StaffGameAuthorityStatus>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.'))
  const { data, error } = await staffSupabaseClient.rpc('get_game_authority_status', { p_game_code: gameCode })
  if (error) {
    logger.warn('Staff game authority status failed', { cause: error })
    const messages: Record<string, { code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND'; message: string }> = {
      AUTH_REQUIRED: { code: 'UNAUTHORIZED', message: 'Sessione Staff non disponibile.' },
      STAFF_AUTH_REQUIRED: { code: 'FORBIDDEN', message: 'Accesso Staff richiesto.' },
      STAFF_ACCESS_DENIED: { code: 'FORBIDDEN', message: 'Accesso Regia non autorizzato.' },
      GAME_NOT_FOUND: { code: 'NOT_FOUND', message: 'Partita non trovata.' },
    }
    const mapped = messages[error.message]
    return mapped ? fail(appError(mapped.code, mapped.message, { cause: error })) : fail(appError('UNKNOWN', 'Impossibile verificare la preparazione della partita.', { cause: error, retryable: true }))
  }
  if (!data?.[0]) return fail(appError('UNKNOWN', 'Impossibile verificare la preparazione della partita.', { retryable: true }))
  return ok(data[0])
}
