import { describe, expect, it } from 'vitest'
import { actCountdown } from './act-countdown'

const now = Date.UTC(2026, 10, 27, 21, 0, 0)

describe('actCountdown', () => {
  it('counts down the suggested act time', () => {
    expect(actCountdown(now, 0, now - 60_000, 15)).toEqual({ remainingSeconds: 840, label: '14:00', overtime: false, elapsedRatio: 1 / 15 })
  })

  it('corrects a phone clock that runs three minutes fast with the server offset', () => {
    // Phase began 1 minute ago in server time; the fast phone alone would think 4 minutes.
    expect(actCountdown(now, -180_000, now - 240_000, 15).label).toBe('14:00')
    expect(actCountdown(now, 0, now - 240_000, 15).label).toBe('11:00')
  })

  it('never goes negative after the suggested time', () => {
    expect(actCountdown(now, 0, now - 16 * 60_000, 15)).toEqual({ remainingSeconds: 0, label: 'Ultimi minuti', overtime: true, elapsedRatio: 1 })
  })

  it('pads seconds', () => {
    expect(actCountdown(now, 0, now - 5_000, 1).label).toBe('00:55')
  })
})
