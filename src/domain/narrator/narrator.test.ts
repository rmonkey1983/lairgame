import { describe, expect, it } from 'vitest'
import type { NarrativePhase } from '../game/game.types'
import { NARRATOR_LINES, type NarratorEvent } from './narrator.lines'
import { pickNarratorLine } from './narrator.pick'

const events: NarratorEvent[] = ['room_open', 'act_start', 'evidence_released', 'table_quiet', 'table_buzzing', 'vote_open', 'vote_last_minute', 'vote_closed', 'reveal_waiting', 'tie', 'winner']
const actPhases: NarrativePhase[] = ['role_reveal', 'briefing', 'discovery', 'comparison', 'pressure', 'deliberation', 'final_vote', 'reveal']

describe('narrator catalog', () => {
  it('has at least two variants for every event', () => {
    for (const event of events) expect(NARRATOR_LINES.filter((line) => line.event === event).length, event).toBeGreaterThanOrEqual(2)
  })

  it('has at least two act openings for every act', () => {
    for (const phase of actPhases) expect(NARRATOR_LINES.filter((line) => line.event === 'act_start' && line.phase === phase).length, phase).toBeGreaterThanOrEqual(2)
  })

  it('uses no placeholder other than {tavolo}', () => {
    for (const line of NARRATOR_LINES) expect(line.text.replaceAll('{tavolo}', ''), line.id).not.toMatch(/[{}]/)
  })

  it('never names a role or gives the solution away', () => {
    for (const line of NARRATOR_LINES) expect(line.text, line.id).not.toMatch(/bugiardo è|complice|capro|il colpevole è/i)
  })

  it('has unique ids', () => {
    expect(new Set(NARRATOR_LINES.map((line) => line.id)).size).toBe(NARRATOR_LINES.length)
  })
})

describe('pickNarratorLine', () => {
  it('does not repeat a line while unused variants remain', () => {
    const used = new Set<string>()
    const total = NARRATOR_LINES.filter((line) => line.event === 'table_quiet').length
    for (let i = 0; i < total; i += 1) {
      const picked = pickNarratorLine('table_quiet', { tableNumber: 2 }, used)
      expect(picked).not.toBeNull()
      expect(used.has(picked!.line.id)).toBe(false)
      used.add(picked!.line.id)
    }
  })

  it('falls back to any variant once all are used', () => {
    const used = new Set(NARRATOR_LINES.filter((line) => line.event === 'tie').map((line) => line.id))
    expect(pickNarratorLine('tie', {}, used)).not.toBeNull()
  })

  it('fills the table number', () => {
    const picked = pickNarratorLine('table_quiet', { tableNumber: 3 }, new Set(), () => 0)
    expect(picked!.text).toContain('3')
    expect(picked!.text).not.toContain('{tavolo}')
  })

  it('picks act openings for the given phase only', () => {
    const picked = pickNarratorLine('act_start', { phase: 'comparison' }, new Set())
    expect(picked!.line.phase).toBe('comparison')
  })

  it('returns null when no line matches', () => {
    expect(pickNarratorLine('act_start', { phase: 'lobby' }, new Set())).toBeNull()
  })
})
