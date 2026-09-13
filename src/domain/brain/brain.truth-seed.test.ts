import { describe, expect, it } from 'vitest'
import { createTruthSeed, isTruthSeedOwnedBy, serializeTruthSeed, truthSeedsEqual, validateTruthSeedInput } from './brain.truth-seed'

const submission = {
  id: 'seed-1',
  gameId: 'game-1',
  playerId: 'player-1',
  participation: 'SUBMITTED' as const,
  storyText: 'Da bambino ho imparato a nuotare in un lago.',
  knownByPresentGuest: 'POSSIBLY' as const,
  consentForCurrentGame: true,
}

describe('Truth Seed domain v0.26', () => {
  it('creates a valid voluntary submission with no normalized atoms yet', () => {
    const result = createTruthSeed(submission)

    expect(result).toEqual({
      valid: true,
      truthSeed: {
        id: 'seed-1',
        gameId: 'game-1',
        playerId: 'player-1',
        participation: 'SUBMITTED',
        storyText: 'Da bambino ho imparato a nuotare in un lago.',
        knownByPresentGuest: 'POSSIBLY',
        consentForCurrentGame: true,
        normalizedAtoms: [],
      },
    })
  })

  it('accepts a valid decline without story or consent', () => {
    expect(createTruthSeed({ id: 'seed-2', gameId: 'game-1', playerId: 'player-2', participation: 'DECLINED' })).toEqual({
      valid: true,
      truthSeed: expect.objectContaining({ participation: 'DECLINED', storyText: null, knownByPresentGuest: null, consentForCurrentGame: false }),
    })
  })

  it('rejects a submitted story without current-game consent', () => {
    expect(createTruthSeed({ ...submission, consentForCurrentGame: false })).toEqual({ valid: false, violations: ['CONSENT_REQUIRED'] })
    expect(createTruthSeed({ ...submission, consentForCurrentGame: undefined })).toEqual({ valid: false, violations: ['CONSENT_REQUIRED'] })
  })

  it.each(['NO', 'POSSIBLY', 'YES'] as const)('supports known-by-present-guest value %s', (knownByPresentGuest) => {
    expect(createTruthSeed({ ...submission, knownByPresentGuest }).valid).toBe(true)
  })

  it('requires a valid ownership pair and does not confuse game identity with player identity', () => {
    const result = createTruthSeed(submission)
    if (!result.valid) throw new Error('expected valid seed')

    expect(isTruthSeedOwnedBy(result.truthSeed, 'game-1', 'player-1')).toBe(true)
    expect(isTruthSeedOwnedBy(result.truthSeed, 'game-2', 'player-1')).toBe(false)
    expect(isTruthSeedOwnedBy(result.truthSeed, 'game-1', 'player-2')).toBe(false)
  })

  it('rejects incomplete submissions and invalid enum values', () => {
    expect(validateTruthSeedInput({ ...submission, storyText: ' ' })).toMatchObject({ valid: false, violations: ['STORY_REQUIRED'] })
    expect(validateTruthSeedInput({ ...submission, knownByPresentGuest: 'UNKNOWN' as never })).toMatchObject({ valid: false, violations: ['KNOWN_BY_PRESENT_GUEST_INVALID'] })
    expect(validateTruthSeedInput({ ...submission, knownByPresentGuest: undefined })).toMatchObject({ valid: false, violations: ['KNOWN_BY_PRESENT_GUEST_REQUIRED'] })
  })

  it('keeps decline semantics explicit', () => {
    expect(createTruthSeed({ id: 'seed-3', gameId: 'game-1', playerId: 'player-3', participation: 'DECLINED', storyText: 'story' })).toEqual({ valid: false, violations: ['DECLINED_MUST_NOT_INCLUDE_STORY'] })
  })

  it('serializes without sharing mutable arrays and is deterministic/idempotent', () => {
    const first = createTruthSeed(submission)
    const second = createTruthSeed({ ...submission })
    if (!first.valid || !second.valid) throw new Error('expected valid seeds')

    expect(truthSeedsEqual(first.truthSeed, second.truthSeed)).toBe(true)
    const serialized = serializeTruthSeed(first.truthSeed)
    expect(serialized).toEqual(first.truthSeed)
    expect(serialized.normalizedAtoms).not.toBe(first.truthSeed.normalizedAtoms)
  })

  it('does not mutate the input', () => {
    const input = { ...submission }
    createTruthSeed(input)
    expect(input).toEqual(submission)
  })
})
