import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { playerSupabaseClient } from '../../lib/supabase/player-client'

export type MyRoleOffer = {
  offer_id: string
  role: 'liar' | 'accomplice'
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED'
  offered_at: string
  expires_at: string
  server_now: string
}

export async function getMyRoleOffer(gameCode: string): Promise<Result<MyRoleOffer | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('get_my_role_offer', { game_code: gameCode })
  if (error) return fail(appError('NETWORK', 'Impossibile aggiornare la proposta.', { cause: error, retryable: true }))
  return ok((data?.[0] as MyRoleOffer | undefined) ?? null)
}

export async function respondToMyRoleOffer(gameCode: string, offerId: string, decision: 'ACCEPT' | 'DECLINE', commandId: string): Promise<Result<MyRoleOffer['status']>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('respond_to_my_role_offer', { game_code: gameCode, offer_id: offerId, decision, command_id: commandId })
  if (error) {
    const expired = error.message === 'ROLE_OFFER_EXPIRED' || error.message === 'ROLE_OFFER_STALE'
    return fail(appError(expired ? 'CONFLICT' : 'NETWORK', expired ? 'La proposta non è più attiva.' : 'Risposta non registrata. Riprova.', { cause: error, retryable: !expired }))
  }
  return data?.[0] ? ok(data[0].status as MyRoleOffer['status']) : fail(appError('UNKNOWN', 'Risposta non registrata.'))
}

export async function getMyRolePartner(gameCode: string): Promise<Result<string | null>> {
  if (!playerSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
  const { data, error } = await playerSupabaseClient.rpc('get_my_role_partner', { game_code: gameCode })
  return error ? fail(appError('NETWORK', 'Partner non disponibile.', { cause: error, retryable: true })) : ok(data?.[0]?.partner_name ?? null)
}
