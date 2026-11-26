import { describe, expect, it } from 'vitest'
import type { ActCountdown } from '../../domain/game/act-countdown'
import type { StaffRoomPulse } from '../../domain/game/game.pulse'
import { decideStageNarration } from './stage-narration'

const room = (overrides: Partial<StaffRoomPulse> = {}): StaffRoomPulse => ({
  phase: 'comparison', phaseChangedAtMs: 0, serverOffsetMs: 0, arrivedCount: 10, deliveredEvidenceCount: 2, audio: { volume: 0.8, muted: false },
  tables: [{ tableNumber: 1, pulse: 0.5 }, { tableNumber: 2, pulse: 0.1 }, { tableNumber: 3, pulse: null }],
  ...overrides,
})
const clock = (overrides: Partial<ActCountdown> = {}): ActCountdown => ({ remainingSeconds: 600, label: '10:00', overtime: false, elapsedRatio: 0.3, ...overrides })

describe('decideStageNarration', () => {
  it('opens a new act once', () => {
    const decision = decideStageNarration(room({ phase: 'discovery' }), room(), clock(), new Set())
    expect(decision).toEqual({ event: 'act_start', key: 'act_start:comparison', cue: 'act' })
    expect(decideStageNarration(room({ phase: 'discovery' }), room(), clock(), new Set(['act_start:comparison']))).toBeNull()
  })

  it('does not reopen the act after a reload when the moment was already narrated', () => {
    expect(decideStageNarration(null, room(), clock(), new Set(['act_start:comparison']))).toBeNull()
  })

  it('waits until half of the act before calling out a quiet table', () => {
    const spoken = new Set(['act_start:comparison'])
    expect(decideStageNarration(room(), room(), clock({ elapsedRatio: 0.3 }), spoken)).toBeNull()
    expect(decideStageNarration(room(), room(), clock({ elapsedRatio: 0.6 }), spoken)).toEqual({ event: 'table_quiet', tableNumber: 2, key: 'table_quiet:comparison:2' })
  })

  it('never calls out a table with nobody seated', () => {
    const spoken = new Set(['act_start:comparison', 'table_quiet:comparison:2'])
    expect(decideStageNarration(room(), room(), clock({ elapsedRatio: 0.9 }), spoken)).toBeNull()
  })

  it('announces new evidence', () => {
    const spoken = new Set(['act_start:comparison'])
    expect(decideStageNarration(room(), room({ deliveredEvidenceCount: 3 }), clock(), spoken)).toEqual({ event: 'evidence_released', key: 'evidence_released:3', cue: 'evidence' })
  })

  it('warns in the last minute of the vote', () => {
    const vote = room({ phase: 'final_vote', tables: [] })
    expect(decideStageNarration(vote, vote, clock({ remainingSeconds: 45 }), new Set(['vote_open']))).toEqual({ event: 'vote_last_minute', key: 'vote_last_minute', cue: 'tick' })
  })

  it('celebrates a single winner or a tie at the reveal', () => {
    const reveal = room({ phase: 'reveal', tables: [] })
    const spoken = new Set(['reveal_waiting'])
    expect(decideStageNarration(reveal, reveal, clock(), spoken, [{ tableNumber: 4, rank: 1 }, { tableNumber: 1, rank: 2 }])).toEqual({ event: 'winner', tableNumber: 4, key: 'result', cue: 'verdict' })
    expect(decideStageNarration(reveal, reveal, clock(), spoken, [{ tableNumber: 4, rank: 1 }, { tableNumber: 1, rank: 1 }])).toEqual({ event: 'tie', key: 'result', cue: 'verdict' })
  })
})
