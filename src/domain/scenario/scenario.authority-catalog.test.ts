import { describe, expect, it } from 'vitest'
import { buildScenarioAuthority } from './scenario.authority-catalog'

const players = { liar: 'a', accomplice: 'b', scapegoat: 'c', investigator: 'd' }

describe('scenario authority catalog', () => {
  it.each(['A Cena Con Il Bugiardo', 'La busta nera'])('builds a ready package for %s', (title) => {
    const authority = buildScenarioAuthority(title, 'game-1', players)
    expect(authority?.package.status).toBe('READY_FOR_PUBLICATION')
    expect(authority?.package.gameId).toBe('game-1')
  })
  it('refuses a scenario without authored content', () => expect(buildScenarioAuthority('Altro', 'game-1', players)).toBeNull())
})
