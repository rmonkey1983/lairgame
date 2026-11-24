import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'

export type CompleteGameResult = Readonly<{
  game_id: string
  game_code: string
  lifecycle: string
  narrative_phase: string
  archive_id: string
  run_number: number
  command_id: string
  completed_at: string
  avatar_paths: string[]
  avatars_cleaned?: boolean
}>

export async function removePreparedGameAvatarObjects(paths: readonly string[]): Promise<boolean> {
  if (!staffSupabaseClient || paths.length === 0 || !staffSupabaseClient.storage) return true
  const { error } = await staffSupabaseClient.storage.from('player-avatars').remove([...paths])
  if (error) {
    logger.warn('Staff avatar cleanup failed after game preparation', { cause: error, paths })
    return false
  }
  return true
}

export async function completeGameAndReset(gameCode: string, commandId = crypto.randomUUID()): Promise<Result<CompleteGameResult>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Comando Completa partita non disponibile.'))
  const { data, error } = await staffSupabaseClient.rpc('complete_game_and_reset', { game_code: gameCode, command_id: commandId })
  if (error) {
    logger.warn('Staff complete game failed', { cause: error })
    const messages: Record<string, string> = {
      AUTH_REQUIRED: 'Sessione Staff non disponibile.',
      STAFF_AUTH_REQUIRED: 'Accesso Staff richiesto.',
      STAFF_ACCESS_DENIED: 'Accesso Regia non autorizzato.',
      GAME_NOT_FOUND: 'Partita non trovata.',
      GAME_NOT_READY_TO_COMPLETE: 'La partita non è pronta per essere completata.',
      GAME_NOT_COMPLETABLE: 'La partita non può essere completata in questo stato.',
      INVALID_COMMAND: 'Comando Completa partita non valido.',
    }
    return fail(appError('CONFLICT', messages[error.message] ?? 'Partita non completata.', { cause: error, retryable: true }))
  }
  if (!data?.[0]) return fail(appError('UNKNOWN', 'Partita non completata.', { retryable: true }))
  // The reset already committed: leftover avatar files are reported, never shown as a failed command.
  const avatarsCleaned = await removePreparedGameAvatarObjects(data[0].avatar_paths ?? [])
  return ok({ ...data[0], avatars_cleaned: avatarsCleaned } as CompleteGameResult)
}
