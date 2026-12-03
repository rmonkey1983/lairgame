import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../lib/supabase/database.types'
import { createAuthoritativeV2Persistence } from '../../infrastructure/brain/authoritative-v2.persistence'
import { buildScenarioAuthority } from './scenario.authority-catalog'
import { MIN_SCENARIO_PLAYERS } from './scenario.rules'

/**
 * SERVER ONLY. Runs inside the `prepare-game-scenario` Edge Function (bundled by `npm run build:scenario-fn`).
 * This module reaches the scenario content and its solution: the browser must never import it.
 *
 * Publishes the scenario authority through the staff RPCs, which validate lineage and stay authoritative.
 * The client is the caller's own (JWT-scoped) client, so every RPC still checks that the caller is active Staff.
 * The role bindings are placeholders: the server rebinds the truth when real roles are assigned.
 */
export type ScenarioPreparationCode = 'PREPARED' | 'GAME_NOT_FOUND' | 'NOT_ENOUGH_PLAYERS' | 'SCENARIO_NOT_PLAYABLE' | 'PLAYERS_CHANGED' | 'STAFF_ACCESS_DENIED' | 'FAILED'

type Client = SupabaseClient<Database>
type OverviewRow = Readonly<{ id: string; scenario_title: string | null }>
type RosterRow = Readonly<{ player_id: string; joined_at: string }>

function deniedOrFailed(message: string | undefined): ScenarioPreparationCode {
  return /STAFF_(ACCESS_DENIED|AUTH_REQUIRED)/.test(message ?? '') ? 'STAFF_ACCESS_DENIED' : 'FAILED'
}

export async function prepareScenarioForGame(client: Client, gameCode: string): Promise<ScenarioPreparationCode> {
  const code = gameCode.trim()
  if (!code) return 'GAME_NOT_FOUND'
  const overview = await client.rpc('get_staff_game_overview', { p_game_code: code })
  if (overview.error) return deniedOrFailed(overview.error.message)
  const game = (overview.data as unknown as OverviewRow[] | null)?.[0]
  if (!game) return 'GAME_NOT_FOUND'
  const roster = await client.rpc('get_staff_game_roster', { game_code: code })
  if (roster.error) return deniedOrFailed(roster.error.message)
  const players = (roster.data as unknown as RosterRow[] | null) ?? []
  if (players.length < MIN_SCENARIO_PLAYERS) return 'NOT_ENOUGH_PLAYERS'
  const [liar, accomplice, scapegoat, investigator] = [...players].sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.player_id.localeCompare(b.player_id)).map((player) => player.player_id)
  try {
    const authority = buildScenarioAuthority(game.scenario_title, game.id, { liar, accomplice, scapegoat, investigator })
    if (!authority) return 'SCENARIO_NOT_PLAYABLE'
    const persistence = createAuthoritativeV2Persistence(client)
    await persistence.savePackage(game.id, authority.scenarioVersionId, authority.package, authority.catalog, authority.missionBlueprint)
    await persistence.publishTruth(game.id, authority.scenarioVersionId, authority.package)
    return 'PREPARED'
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    if (/CONFLICTING|LIAR_GAME_MISMATCH/.test(message)) return 'PLAYERS_CHANGED'
    return deniedOrFailed(message)
  }
}
