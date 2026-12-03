import { appError, fail, ok, type AppError, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'
import type { ScenarioPreparationCode } from '../scenario/scenario.preparation'
import { MIN_SCENARIO_PLAYERS } from '../scenario/scenario.rules'
import type { StaffGameOverview, StaffGameRosterPlayer } from './staff.game.read'

export { MIN_SCENARIO_PLAYERS }

/**
 * The scenario is built and published by a server-side function: its content and its solution never reach the browser.
 * The function calls the same staff RPCs with this Regia's own session, so the database still checks who is asking.
 */
export const PREPARE_SCENARIO_FUNCTION = 'prepare-game-scenario'

const failures: Partial<Record<ScenarioPreparationCode, () => AppError>> = {
  GAME_NOT_FOUND: () => appError('NOT_FOUND', 'Partita non trovata.'),
  NOT_ENOUGH_PLAYERS: () => appError('VALIDATION', `Servono almeno ${MIN_SCENARIO_PLAYERS} giocatori seduti.`),
  SCENARIO_NOT_PLAYABLE: () => appError('NOT_FOUND', 'Questo scenario non è ancora giocabile.'),
  PLAYERS_CHANGED: () => appError('CONFLICT', 'I giocatori sono cambiati durante la preparazione. Azzera la serata da Zona critica e riprova.'),
  STAFF_ACCESS_DENIED: () => appError('FORBIDDEN', 'Questa sessione Regia non può preparare lo scenario.'),
}

async function codeFromErrorResponse(context: unknown): Promise<ScenarioPreparationCode | undefined> {
  if (!(context instanceof Response)) return undefined
  try { return ((await context.clone().json()) as { code?: ScenarioPreparationCode }).code } catch { return undefined }
}

export async function prepareGameScenario(overview: StaffGameOverview, roster: readonly StaffGameRosterPlayer[]): Promise<Result<void>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.', { retryable: false }))
  if (roster.length < MIN_SCENARIO_PLAYERS) return fail(failures.NOT_ENOUGH_PLAYERS!())
  const { data, error } = await staffSupabaseClient.functions.invoke<{ code?: ScenarioPreparationCode }>(PREPARE_SCENARIO_FUNCTION, { body: { gameCode: overview.code } })
  const code = data?.code ?? (error && 'context' in error ? await codeFromErrorResponse(error.context) : undefined)
  if (!error && code === 'PREPARED') return ok(undefined)
  logger.warn('Scenario preparation failed', { code, cause: error })
  const known = code ? failures[code] : undefined
  return fail(known ? known() : appError('UNKNOWN', 'Impossibile preparare lo scenario. Riprova.', { cause: error, retryable: true }))
}
