import { appError, fail, ok, type AppErrorCode, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { playerSupabaseClient } from '../../lib/supabase/player-client'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'
import type { NarrativePhase } from './game.types'

/** Per-table activity in the last minutes, 0–1; null when a table has nobody seated. */
export type GamePulse = Readonly<{ phase: NarrativePhase; phaseChangedAtMs: number; serverOffsetMs: number; arrivedCount: number; roomPulse: number | null; tableNumber: number; tablePulse: number | null }>
export type StaffRoomPulse = Readonly<{
  phase: NarrativePhase
  phaseChangedAtMs: number
  serverOffsetMs: number
  arrivedCount: number
  deliveredEvidenceCount: number
  audio: Readonly<{ volume: number; muted: boolean }>
  tables: readonly Readonly<{ tableNumber: number; pulse: number | null }>[]
}>

const messages: Record<string, { code: AppErrorCode; userMessage: string }> = {
  AUTH_ANONYMOUS_REQUIRED: { code: 'FORBIDDEN', userMessage: 'Questa sessione non può leggere la serata.' },
  GAME_NOT_FOUND: { code: 'NOT_FOUND', userMessage: 'Partita non trovata.' },
  PLAYER_NOT_JOINED: { code: 'PLAYER_NOT_JOINED', userMessage: 'Entra nella partita per seguire la serata.' },
  STAFF_ACCESS_DENIED: { code: 'FORBIDDEN', userMessage: 'Accesso riservato alla Regia.' },
  INVALID_STAGE_AUDIO: { code: 'VALIDATION', userMessage: 'Volume non valido.' },
}

function mapError(error: { message: string }, fallback: string): Result<never> {
  const mapped = messages[error.message]
  return fail(appError(mapped?.code ?? 'UNKNOWN', mapped?.userMessage ?? fallback, { cause: error, retryable: !mapped }))
}

const unavailable = (): Result<never> => fail(appError('TEMPORARY_UNAVAILABLE', 'Servizio di gioco non configurato.'))
const numberOrNull = (value: unknown): number | null => value === null || value === undefined ? null : Number(value)
const offsetFrom = (serverNow: string): number => Date.parse(serverNow) - Date.now()

export async function loadMyGamePulse(gameCode: string): Promise<Result<GamePulse>> {
  if (!playerSupabaseClient) return unavailable()
  const { data, error } = await playerSupabaseClient.rpc('load_my_game_pulse', { game_code: gameCode })
  if (error) { logger.warn('Game pulse load failed', { cause: error }); return mapError(error, 'Polso della serata non disponibile.') }
  const row = data?.[0]
  if (!row) return fail(appError('UNKNOWN', 'Polso della serata non disponibile.'))
  return ok({ phase: row.narrative_phase as NarrativePhase, phaseChangedAtMs: Date.parse(row.phase_changed_at), serverOffsetMs: offsetFrom(row.server_now), arrivedCount: Number(row.arrived_count), roomPulse: numberOrNull(row.room_pulse), tableNumber: Number(row.table_number), tablePulse: numberOrNull(row.table_pulse) })
}

export async function loadStaffRoomPulse(gameCode: string): Promise<Result<StaffRoomPulse>> {
  if (!staffSupabaseClient) return unavailable()
  const { data, error } = await staffSupabaseClient.rpc('load_staff_room_pulse', { game_code: gameCode })
  if (error) { logger.warn('Room pulse load failed', { cause: error }); return mapError(error, 'Polso della sala non disponibile.') }
  const rows = data ?? []
  const first = rows[0]
  if (!first) return fail(appError('UNKNOWN', 'Polso della sala non disponibile.'))
  return ok({
    phase: first.narrative_phase as NarrativePhase,
    phaseChangedAtMs: Date.parse(first.phase_changed_at),
    serverOffsetMs: offsetFrom(first.server_now),
    arrivedCount: Number(first.arrived_count),
    deliveredEvidenceCount: Number(first.delivered_evidence_count),
    audio: { volume: Number(first.stage_audio_volume), muted: first.stage_audio_muted === true },
    tables: rows.map((row) => ({ tableNumber: Number(row.table_number), pulse: numberOrNull(row.pulse) })),
  })
}

export async function setStageAudio(gameCode: string, volume: number, muted: boolean): Promise<Result<void>> {
  if (!staffSupabaseClient) return unavailable()
  const { error } = await staffSupabaseClient.rpc('set_stage_audio', { game_code: gameCode, volume, muted })
  if (error) { logger.warn('Stage audio update failed', { cause: error }); return mapError(error, 'Impossibile aggiornare l’audio della sala.') }
  return ok(undefined)
}
