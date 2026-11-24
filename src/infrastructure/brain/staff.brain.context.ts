import type { BrainRealtimeContext } from './brain.realtime'
import type { StaffGameOverview, StaffGameRosterPlayer, StaffPlayerProfile } from '../../domain/session/staff.game.read'
import type { ExposureLevel, GamePhase, ParticipationLevel, SocialStyle } from '../../domain/brain/brain.types'

const phaseMap: Record<string, GamePhase> = {
  lobby: 'LOBBY', role_reveal: 'ROLE_REVEAL', briefing: 'SOCIAL_WARMUP', discovery: 'INVESTIGATION', comparison: 'INVESTIGATION', pressure: 'DOUBT', deliberation: 'FINAL_THEORY', final_vote: 'VOTING', reveal: 'REVEAL',
}

export function buildStaffBrainContext(overview: StaffGameOverview, roster: StaffGameRosterPlayer[], profiles: readonly StaffPlayerProfile[] = []): BrainRealtimeContext {
  const profileById = new Map(profiles.map((profile) => [profile.player_id, profile]))
  const players = roster.map((player) => {
    const profile = profileById.get(player.player_id)
    const source = profile ? 'derived' as const : 'defaulted' as const
    return {
    playerId: player.player_id,
    nickname: player.nickname,
    tableId: `table-${player.table_number}`,
    socialStyle: (profile?.social_style ?? 'balanced') as SocialStyle,
    exposureLevel: (profile?.exposure_level ?? 'medium') as ExposureLevel,
    participationLevel: (profile?.participation_level ?? 'medium') as ParticipationLevel,
    arrivedWithPlayerIds: [],
    strategyPreference: 'mixed' as const,
    sources: { socialStyle: source, exposureLevel: source, participationLevel: source, strategyPreference: 'defaulted' as const },
  } })
  const tables = Array.from({ length: overview.table_count }, (_, index) => ({ tableId: `table-${index + 1}`, tableNumber: index + 1, playerIds: players.filter((player) => player.tableId === `table-${index + 1}`).map((player) => player.playerId) }))
  const matchedTables = tables.map((table) => ({ tableId: table.tableId, playerIds: table.playerIds, score: 0, metrics: { socialBalance: 0, participationBalance: 0, existingGroupBalance: 0 }, warnings: [] }))
  const phase = phaseMap[overview.narrative_phase] ?? 'LOBBY'
  return { input: { sessionId: overview.id, phase, players, tables }, directorTables: matchedTables, missionContext: { phase, players } }
}
