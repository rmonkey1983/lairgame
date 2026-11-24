import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'

export type RoleSelectionStatus = {
  session_id: string
  status: 'SELECTING_LIAR' | 'SELECTING_ACCOMPLICE' | 'COMPLETED' | 'BLOCKED' | 'CANCELLED'
  selection_role: 'liar' | 'accomplice' | null
  attempt_count: number
  pending_expires_at: string | null
  incomplete_profiles: number
  blocked_reason: string | null
}

const startMessages: Record<string, string> = {
  ROSTER_NOT_READY: 'Completa tavoli e posti prima della selezione.',
  MIN_PLAYERS_REQUIRED: 'Servono almeno 3 partecipanti.',
  ROLES_ALREADY_ASSIGNED: 'I ruoli sono già stati assegnati.',
  GAME_NOT_LIVE: 'La partita deve essere live.',
  GAME_NOT_IN_LOBBY: 'La selezione si avvia solo dalla lobby.',
}

function unavailable<T>(): Result<T> { return fail(appError('TEMPORARY_UNAVAILABLE', 'Comandi Regia non disponibili.')) }

export async function getRoleSelectionStatus(gameCode: string): Promise<Result<RoleSelectionStatus | null>> {
  if (!staffSupabaseClient) return unavailable()
  const { data, error } = await staffSupabaseClient.rpc('get_role_selection_status', { game_code: gameCode })
  if (error) return fail(appError('NETWORK', 'Stato selezione non disponibile.', { cause: error, retryable: true }))
  return ok((data?.[0] as RoleSelectionStatus | undefined) ?? null)
}

export async function startRoleSelection(gameCode: string, commandId: string): Promise<Result<void>> {
  if (!staffSupabaseClient) return unavailable()
  const { error } = await staffSupabaseClient.rpc('start_role_selection', { game_code: gameCode, command_id: commandId })
  return error ? fail(appError('CONFLICT', startMessages[error.message] ?? 'Impossibile avviare la selezione.', { cause: error })) : ok(undefined)
}

export async function advanceRoleSelection(gameCode: string, commandId: string): Promise<Result<void>> {
  if (!staffSupabaseClient) return unavailable()
  const { error } = await staffSupabaseClient.rpc('advance_role_selection', { game_code: gameCode, command_id: commandId })
  return error ? fail(appError('CONFLICT', 'Impossibile aggiornare la selezione.', { cause: error, retryable: true })) : ok(undefined)
}
