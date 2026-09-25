import { describe, expect, it } from 'vitest'
import { buildGameScenarioTruthV2 } from './brain.authoritative-game-truth-v2'
import { createTest01AuthoritativeV2 } from './test01-authoritative-v2.fixture'
import { validateGameScenarioTruthV2 } from './brain.authoritative-contract-v2'

describe('v0.71 BBL GameScenarioTruthV2 assembly', () => {
  it('builds one locked S01 truth without legacy lie fields', () => {
    const authority = createTest01AuthoritativeV2('game-s01')
    const result = buildGameScenarioTruthV2('game-s01', authority.package)
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.truth.status).toBe('LOCKED')
      expect(result.truth.sourceKind).toBe('BBL_SCENARIO')
      expect(result.truth.payload.facts).toHaveLength(10)
      expect(result.truth.payload).not.toHaveProperty('lies')
      expect(result.truth.payload).not.toHaveProperty('controlledLie')
      expect(validateGameScenarioTruthV2(result.truth)).toMatchObject({ valid: true })
    }
  })

  it('fails closed when package game ownership does not match', () => {
    const authority = createTest01AuthoritativeV2('game-s01')
    expect(buildGameScenarioTruthV2('other-game', authority.package)).toMatchObject({ valid: false, violations: ['PACKAGE_INVALID'] })
  })
})
