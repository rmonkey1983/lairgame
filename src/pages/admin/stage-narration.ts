import type { ActCountdown } from '../../domain/game/act-countdown'
import type { StaffRoomPulse } from '../../domain/game/game.pulse'
import type { NarrativePhase } from '../../domain/game/game.types'
import type { NarratorEvent } from '../../domain/narrator/narrator.lines'
import type { StageCue } from '../../lib/audio/stage-audio'

export type StageNarration = Readonly<{ event: NarratorEvent; tableNumber?: number; key: string; cue?: StageCue }>

const TALK_PHASES = new Set<NarrativePhase>(['discovery', 'comparison', 'pressure', 'deliberation'])
const QUIET_BELOW = 0.2
const BUZZING_FROM = 0.8

function phaseEntry(phase: NarrativePhase): StageNarration {
  if (phase === 'lobby') return { event: 'room_open', key: 'room_open' }
  if (phase === 'final_vote') return { event: 'vote_open', key: 'vote_open', cue: 'act' }
  if (phase === 'reveal') return { event: 'reveal_waiting', key: 'reveal_waiting', cue: 'reveal' }
  return { event: 'act_start', key: `act_start:${phase}`, cue: 'act' }
}

/**
 * Decides the one moment the room screen narrates now, or nothing. Every moment has a key
 * stored in `spoken`, so a moment is narrated once per evening, also across reloads.
 * Calls out tables only, never people (spec §4).
 */
export function decideStageNarration(previous: StaffRoomPulse | null, current: StaffRoomPulse, countdown: ActCountdown, spoken: ReadonlySet<string>, ranking: readonly Readonly<{ tableNumber: number; rank: number | null }>[] = []): StageNarration | null {
  const fresh = (moment: StageNarration) => spoken.has(moment.key) ? null : moment
  const entry = fresh(phaseEntry(current.phase))
  if (entry) return entry

  if (previous && current.deliveredEvidenceCount > previous.deliveredEvidenceCount) {
    const evidence = fresh({ event: 'evidence_released', key: `evidence_released:${current.deliveredEvidenceCount}`, cue: 'evidence' })
    if (evidence) return evidence
  }

  if (current.phase === 'final_vote' && countdown.remainingSeconds <= 60) return fresh({ event: 'vote_last_minute', key: 'vote_last_minute', cue: 'tick' })

  if (current.phase === 'reveal' && ranking.length > 0) {
    const winners = ranking.filter((row) => row.rank === 1)
    if (winners.length === 0) return null
    return fresh(winners.length > 1 ? { event: 'tie', key: 'result', cue: 'verdict' } : { event: 'winner', tableNumber: winners[0]!.tableNumber, key: 'result', cue: 'verdict' })
  }

  if (!TALK_PHASES.has(current.phase)) return null
  if (countdown.elapsedRatio >= 0.5) {
    for (const table of current.tables) {
      if (table.pulse === null || table.pulse >= QUIET_BELOW) continue
      const quiet = fresh({ event: 'table_quiet', tableNumber: table.tableNumber, key: `table_quiet:${current.phase}:${table.tableNumber}` })
      if (quiet) return quiet
    }
  }
  for (const table of current.tables) {
    if (table.pulse === null || table.pulse < BUZZING_FROM) continue
    const buzzing = fresh({ event: 'table_buzzing', tableNumber: table.tableNumber, key: `table_buzzing:${current.phase}:${table.tableNumber}` })
    if (buzzing) return buzzing
  }
  return null
}
