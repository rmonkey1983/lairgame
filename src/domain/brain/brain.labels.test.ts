import { describe, expect, it } from 'vitest'
import { BRAIN_DECISION_LABELS, brainDecisionLabel, brainTableLabel } from './brain.labels'

describe('Liar Brain labels', () => {
  it('gives every decision type a readable Italian label', () => {
    for (const [type, label] of Object.entries(BRAIN_DECISION_LABELS)) {
      expect(label.trim().length, type).toBeGreaterThan(0)
      expect(label, type).not.toMatch(/_/)
    }
    expect(brainDecisionLabel('NO_ACTION')).toBe('Nessun intervento necessario')
    expect(brainDecisionLabel('INACTIVE_PLAYER')).toBe('Un giocatore è inattivo')
  })

  it('names tables by number, never by internal id', () => {
    expect(brainTableLabel('table-3')).toBe('Tavolo 3')
    expect(brainTableLabel('b0000000-0000-0000-0000-000000000061', 2)).toBe('Tavolo 2')
    expect(brainTableLabel('b0000000-0000-0000-0000-000000000061')).toBe('Tavolo')
  })
})
