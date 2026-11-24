import { appError, fail, ok, type Result } from '../../lib/errors/error.contracts'
import { logger } from '../../lib/logging/logger'
import { staffSupabaseClient } from '../../lib/supabase/staff-client'
import type { StaffGameOverview, StaffGameRosterPlayer } from './staff.game.read'

/** Liar, Accomplice, Scapegoat and at least one Investigator. */
export const MIN_SCENARIO_PLAYERS = 4

/**
 * Publishes the scenario authority through the staff RPCs, which validate lineage and stay authoritative.
 * The role bindings are placeholders: the server rebinds the truth when real roles are assigned.
 */
export async function prepareGameScenario(overview: StaffGameOverview, roster: readonly StaffGameRosterPlayer[]): Promise<Result<void>> {
  if (!staffSupabaseClient) return fail(appError('TEMPORARY_UNAVAILABLE', 'Dati Regia non disponibili.', { retryable: false }))
  if (roster.length < MIN_SCENARIO_PLAYERS) return fail(appError('VALIDATION', `Servono almeno ${MIN_SCENARIO_PLAYERS} giocatori seduti.`))
  const [liar, accomplice, scapegoat, investigator] = [...roster].sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.player_id.localeCompare(b.player_id)).map((player) => player.player_id)
  try {
    const { buildScenarioAuthority } = await import('../scenario/scenario.authority-catalog')
    const authority = buildScenarioAuthority(overview.scenario_title, overview.id, { liar, accomplice, scapegoat, investigator })
    if (!authority) return fail(appError('NOT_FOUND', 'Questo scenario non è ancora giocabile.'))
    const { createAuthoritativeV2Persistence } = await import('../../infrastructure/brain/authoritative-v2.persistence')
    const persistence = createAuthoritativeV2Persistence(staffSupabaseClient)
    await persistence.savePackage(overview.id, authority.scenarioVersionId, authority.package, authority.catalog, authority.missionBlueprint)
    await persistence.publishTruth(overview.id, authority.scenarioVersionId, authority.package)
    return ok(undefined)
  } catch (cause) {
    logger.warn('Scenario preparation failed', { cause })
    const changed = cause instanceof Error && /CONFLICTING|LIAR_GAME_MISMATCH/.test(cause.message)
    return fail(appError(changed ? 'CONFLICT' : 'UNKNOWN', changed ? 'I giocatori sono cambiati durante la preparazione. Azzera la serata da Zona critica e riprova.' : 'Impossibile preparare lo scenario. Riprova.', { cause, retryable: !changed }))
  }
}
