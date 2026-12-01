import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'

export type StaffGame = {
  game_id: string
  game_code: string
  lifecycle: string
  narrative_phase: string
  event_name: string
  starts_at: string | null
  venue_name: string | null
  table_count: number
  player_count: number
}

export type StaffGameOverview = {
  id: string
  code: string
  lifecycle: string
  narrative_phase: string
  created_at: string
  event_name: string
  starts_at: string | null
  venue_name: string | null
  table_count: number
  player_count: number
  scenario_title: string | null
  scenario_version_number: number | null
  briefing_title: string | null
  briefing_body: string | null
  discovery_title: string | null
  discovery_body: string | null
  comparison_title: string | null
  comparison_body: string | null
  pressure_title: string | null
  pressure_body: string | null
  reset_enabled: boolean
}

export type StaffGameRosterPlayer = {
  player_id: string
  nickname: string
  table_number: number
  seat_number: number
  joined_at: string
}

export type StaffGameRole = {
  player_id: string
  nickname: string
  table_number: number
  seat_number: number
  role: 'liar' | 'accomplice' | 'scapegoat' | 'investigator'
  role_acknowledged: boolean
}

export type StaffGameClue = {
  table_number: number
  title: string
  body: string
}

export type StaffGameComparison = {
  source_table_number: number
  target_table_number: number
  instruction: string
}

export type StaffGamePressureRoute = {
  source_table_number: number
  target_table_number: number
  title: string
  instruction: string
}

export type StaffFinalVoteProgress = Readonly<{
  submitted: number
  eligible: number
  locked: boolean
}>

export type StaffFinalScoringProgress = Readonly<{
  submitted: number
  eligible: number
  locked: boolean
}>

export type StaffTableScoringResult = Readonly<{
  table_number: number
  score: number | null
  eligible_count: number
  liar_points: number
  central_lie_points: number
  evidence_points: number
  competitive: boolean
  rank: number | null
  tie_group: number | null
}>

export type StaffTableTheory = Readonly<{
  id: string
  table_number: number
  checkpoint: string
  revision: number
  phase: string
  suspected_player_name: string
  confidence: string
  reason: string
  central_lie_id: string | null
  central_lie_label: string | null
  evidence_ids: unknown
  created_at: string
}>

export type StaffPlayerFeedback = Readonly<{
  player_id: string
  nickname: string
  fun: number
  involvement: number
  comfort: number
  recommend_score: number
  memorable_moment: string | null
  updated_at: string
}>


function unavailable<T>(): Result<T> {
  return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.', { retryable: false }))
}

function mapReadError<T>(error: { message: string }): Result<T> {
  const messages: Record<string, { code: 'NOT_FOUND' | 'FORBIDDEN' | 'UNAUTHORIZED' | 'CONFLICT'; message: string }> = {
    AUTH_REQUIRED: { code: 'UNAUTHORIZED', message: 'Sessione Staff non disponibile.' },
    STAFF_AUTH_REQUIRED: { code: 'FORBIDDEN', message: 'Accesso Staff richiesto.' },
    STAFF_ACCESS_DENIED: { code: 'FORBIDDEN', message: 'Accesso Regia non autorizzato.' },
    REVEAL_NOT_READY: { code: 'CONFLICT', message: 'La classifica sarà disponibile dopo la Rivelazione.' },
    REVEAL_PHASE_REQUIRED: { code: 'CONFLICT', message: 'Puoi svelare il Bugiardo solo durante la Rivelazione.' },
    GAME_NOT_FOUND: { code: 'NOT_FOUND', message: 'Partita non trovata.' },
  }
  const mapped = messages[error.message]
  return mapped
    ? fail(appError(mapped.code, mapped.message, { cause: error }))
    : fail(appError('UNKNOWN', 'Impossibile caricare i dati Regia.', { cause: error, retryable: true }))
}

export async function listStaffGames(): Promise<Result<StaffGame[]>> {
  if (!staffSupabaseClient) return unavailable<StaffGame[]>()
  const { data, error } = await staffSupabaseClient.rpc('list_staff_games')
  if (error) { logger.warn('Staff game list failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}

export async function getStaffGameOverview(gameCode: string): Promise<Result<StaffGameOverview>> {
  if (!staffSupabaseClient) return unavailable<StaffGameOverview>()
  const { data, error } = await staffSupabaseClient.rpc('get_staff_game_overview', { p_game_code: gameCode })
  if (error) { logger.warn('Staff game overview failed', { cause: error }); return mapReadError(error) }
  if (!data?.[0]) return fail(appError('NOT_FOUND', 'Partita non trovata.'))
  return ok(data[0])
}

export async function getStaffGameRoster(gameCode: string): Promise<Result<StaffGameRosterPlayer[]>> {
  if (!staffSupabaseClient) return unavailable<StaffGameRosterPlayer[]>()
  const { data, error } = await staffSupabaseClient.rpc('get_staff_game_roster', { game_code: gameCode })
  if (error) { logger.warn('Staff game roster failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}

export type StaffPlayerProfile = { player_id: string; participation_level: string; exposure_level: string; social_style: string }

export async function getStaffPlayerProfiles(gameCode: string): Promise<Result<StaffPlayerProfile[]>> {
  if (!staffSupabaseClient) return unavailable<StaffPlayerProfile[]>()
  const { data, error } = await staffSupabaseClient.rpc('get_staff_player_profiles', { game_code: gameCode })
  if (error) { logger.warn('Staff player profiles failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}

export async function getStaffGameRoles(gameCode: string): Promise<Result<StaffGameRole[]>> {
  if (!staffSupabaseClient) return unavailable<StaffGameRole[]>()
  const { data, error } = await staffSupabaseClient.rpc('get_staff_game_roles', { game_code: gameCode })
  if (error) { logger.warn('Staff game roles failed', { cause: error }); return mapReadError(error) }
  return ok((data ?? []) as StaffGameRole[])
}

export async function getStaffGameClues(gameCode: string): Promise<Result<StaffGameClue[]>> {
  if (!staffSupabaseClient) return unavailable<StaffGameClue[]>()
  const { data, error } = await staffSupabaseClient.rpc('get_staff_game_clues', { game_code: gameCode })
  if (error) { logger.warn('Staff game clues failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}

export async function getStaffGameComparisons(gameCode: string): Promise<Result<StaffGameComparison[]>> {
  if (!staffSupabaseClient) return unavailable<StaffGameComparison[]>()
  const { data, error } = await staffSupabaseClient.rpc('get_staff_game_comparisons', { game_code: gameCode })
  if (error) { logger.warn('Staff game comparisons failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}

export async function getStaffGamePressureRoutes(gameCode: string): Promise<Result<StaffGamePressureRoute[]>> {
  if (!staffSupabaseClient) return unavailable<StaffGamePressureRoute[]>()
  const { data, error } = await staffSupabaseClient.rpc('get_staff_game_pressure_routes', { game_code: gameCode })
  if (error) { logger.warn('Staff game pressure routes failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}

export async function getStaffFinalVoteProgress(gameCode: string): Promise<Result<StaffFinalVoteProgress>> {
  if (!staffSupabaseClient) return unavailable<StaffFinalVoteProgress>()
  const { data, error } = await staffSupabaseClient.rpc('load_staff_final_vote_progress', { game_code: gameCode })
  if (error) { logger.warn('Staff final vote progress failed', { cause: error }); return mapReadError(error) }
  if (!data?.[0]) return fail(appError('UNKNOWN', 'Impossibile caricare il progresso del voto.', { retryable: true }))
  return ok(data[0])
}

export async function getStaffFinalScoringProgress(gameCode: string): Promise<Result<StaffFinalScoringProgress>> {
  if (!staffSupabaseClient) return unavailable<StaffFinalScoringProgress>()
  const { data, error } = await staffSupabaseClient.rpc('load_staff_final_scoring_progress' as never, { game_code: gameCode } as never)
  if (error) { logger.warn('Staff final scoring progress failed', { cause: error }); return mapReadError(error) }
  if (!data?.[0]) return fail(appError('UNKNOWN', 'Impossibile caricare il progresso dello scoring.', { retryable: true }))
  return ok(data[0] as StaffFinalScoringProgress)
}

export async function publishStaffTableScoring(gameCode: string): Promise<Result<StaffTableScoringResult[]>> {
  if (!staffSupabaseClient) return unavailable<StaffTableScoringResult[]>()
  const { data, error } = await staffSupabaseClient.rpc('publish_table_scoring' as never, { game_code: gameCode } as never)
  if (error) { logger.warn('Staff table scoring publication failed', { cause: error }); return mapReadError(error) }
  return ok((data ?? []) as unknown as StaffTableScoringResult[])
}

export async function getStaffTableScoringResults(gameCode: string): Promise<Result<StaffTableScoringResult[]>> {
  if (!staffSupabaseClient) return unavailable<StaffTableScoringResult[]>()
  const { data, error } = await staffSupabaseClient.rpc('load_staff_table_scoring_results' as never, { game_code: gameCode } as never)
  if (error) { logger.warn('Staff table scoring load failed', { cause: error }); return mapReadError(error) }
  return ok((data ?? []) as unknown as StaffTableScoringResult[])
}

/** When the Regia gave the go for the reveal: phones may show the Liar only from that moment. */
export type StaffLiarUnveil = { unveiledAt: string | null }

export async function unveilLiar(gameCode: string): Promise<Result<StaffLiarUnveil>> {
  if (!staffSupabaseClient) return unavailable<StaffLiarUnveil>()
  const { data, error } = await staffSupabaseClient.rpc('unveil_liar' as never, { game_code: gameCode } as never) as { data: { liar_unveiled_at: string | null }[] | null; error: { message: string } | null }
  if (error) { logger.warn('Staff liar unveil failed', { cause: error }); return mapReadError(error) }
  return ok({ unveiledAt: data?.[0]?.liar_unveiled_at ?? null })
}

export async function getLiarUnveil(gameCode: string): Promise<Result<StaffLiarUnveil>> {
  if (!staffSupabaseClient) return unavailable<StaffLiarUnveil>()
  const { data, error } = await staffSupabaseClient.rpc('get_liar_unveil' as never, { game_code: gameCode } as never) as { data: { liar_unveiled_at: string | null }[] | null; error: { message: string } | null }
  if (error) { logger.warn('Staff liar unveil read failed', { cause: error }); return mapReadError(error) }
  return ok({ unveiledAt: data?.[0]?.liar_unveiled_at ?? null })
}

export async function getStaffTableTheories(gameCode: string): Promise<Result<StaffTableTheory[]>> {
  if (!staffSupabaseClient) return unavailable<StaffTableTheory[]>()
  const { data, error } = await staffSupabaseClient.rpc('load_staff_table_theories', { game_code: gameCode })
  if (error) { logger.warn('Staff table theories failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}

export async function getStaffPlayerFeedback(gameCode: string): Promise<Result<StaffPlayerFeedback[]>> {
  if (!staffSupabaseClient) return unavailable<StaffPlayerFeedback[]>()
  const { data, error } = await staffSupabaseClient.rpc('load_staff_player_feedback', { game_code: gameCode })
  if (error) { logger.warn('Staff feedback failed', { cause: error }); return mapReadError(error) }
  return ok(data ?? [])
}
