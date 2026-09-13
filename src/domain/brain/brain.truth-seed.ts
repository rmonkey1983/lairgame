/**
 * Optional, player-provided material for a single game.
 *
 * This module intentionally contains no persistence, extraction, or AI.
 * Safety and eligibility policy lives in brain.truth-seed.safety.ts.
 */

export type TruthSeedId = string
export type TruthSeedParticipation = 'SUBMITTED' | 'DECLINED'
export type TruthSeedKnownByPresentGuest = 'NO' | 'POSSIBLY' | 'YES'

/** Minimal placeholder for a future normalized representation; never populated here. */
export type TruthAtomValue = string | number | boolean
export type TruthAtomValueType = 'STRING' | 'NUMBER' | 'BOOLEAN'

export type TruthAtom = {
  atomId: string
  key: string
  value: TruthAtomValue
  valueType: TruthAtomValueType
  transformable: boolean
}

export type TruthSeed = {
  id: TruthSeedId
  gameId: string
  playerId: string
  participation: TruthSeedParticipation
  storyText: string | null
  knownByPresentGuest: TruthSeedKnownByPresentGuest | null
  consentForCurrentGame: boolean
  normalizedAtoms: readonly TruthAtom[]
}

export type TruthSeedInput = {
  id: TruthSeedId
  gameId: string
  playerId: string
  participation: TruthSeedParticipation
  storyText?: string
  knownByPresentGuest?: TruthSeedKnownByPresentGuest
  consentForCurrentGame?: boolean
}

export type TruthSeedViolation =
  | 'ID_REQUIRED'
  | 'GAME_ID_REQUIRED'
  | 'PLAYER_ID_REQUIRED'
  | 'PARTICIPATION_INVALID'
  | 'STORY_REQUIRED'
  | 'KNOWN_BY_PRESENT_GUEST_REQUIRED'
  | 'KNOWN_BY_PRESENT_GUEST_INVALID'
  | 'CONSENT_REQUIRED'
  | 'DECLINED_MUST_NOT_INCLUDE_STORY'
  | 'DECLINED_MUST_NOT_INCLUDE_KNOWN_BY_PRESENT_GUEST'
  | 'DECLINED_CANNOT_HAVE_CONSENT'

export type TruthSeedResult =
  | { valid: true; truthSeed: TruthSeed }
  | { valid: false; violations: TruthSeedViolation[] }

export type TruthSeedValidationResult =
  | { valid: true; violations: [] }
  | { valid: false; violations: TruthSeedViolation[] }

const knownByPresentGuestValues: TruthSeedKnownByPresentGuest[] = ['NO', 'POSSIBLY', 'YES']

function nonEmpty(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function cloneAtoms(atoms: readonly TruthAtom[]): readonly TruthAtom[] {
  return atoms.map((atom) => ({ ...atom }))
}

export function validateTruthSeedInput(input: TruthSeedInput): TruthSeedValidationResult {
  const violations: TruthSeedViolation[] = []
  if (!nonEmpty(input.id)) violations.push('ID_REQUIRED')
  if (!nonEmpty(input.gameId)) violations.push('GAME_ID_REQUIRED')
  if (!nonEmpty(input.playerId)) violations.push('PLAYER_ID_REQUIRED')
  if (input.participation !== 'SUBMITTED' && input.participation !== 'DECLINED') violations.push('PARTICIPATION_INVALID')

  if (input.participation === 'SUBMITTED') {
    if (!nonEmpty(input.storyText)) violations.push('STORY_REQUIRED')
    if (input.knownByPresentGuest === undefined) violations.push('KNOWN_BY_PRESENT_GUEST_REQUIRED')
    else if (!knownByPresentGuestValues.includes(input.knownByPresentGuest)) violations.push('KNOWN_BY_PRESENT_GUEST_INVALID')
    if (input.consentForCurrentGame !== true) violations.push('CONSENT_REQUIRED')
  }

  if (input.participation === 'DECLINED') {
    if (input.storyText !== undefined) violations.push('DECLINED_MUST_NOT_INCLUDE_STORY')
    if (input.knownByPresentGuest !== undefined) violations.push('DECLINED_MUST_NOT_INCLUDE_KNOWN_BY_PRESENT_GUEST')
    if (input.consentForCurrentGame === true) violations.push('DECLINED_CANNOT_HAVE_CONSENT')
  }

  return violations.length === 0
    ? { valid: true, violations: [] }
    : { valid: false, violations: [...new Set(violations)] }
}

export function createTruthSeed(input: TruthSeedInput): TruthSeedResult {
  const validation = validateTruthSeedInput(input)
  if (!validation.valid) return validation

  const submitted = input.participation === 'SUBMITTED'
  return {
    valid: true,
    truthSeed: {
      id: input.id.trim(),
      gameId: input.gameId.trim(),
      playerId: input.playerId.trim(),
      participation: input.participation,
      storyText: submitted ? (input.storyText as string).trim() : null,
      knownByPresentGuest: submitted ? (input.knownByPresentGuest as TruthSeedKnownByPresentGuest) : null,
      consentForCurrentGame: submitted,
      normalizedAtoms: [],
    },
  }
}

export function isTruthSeedOwnedBy(truthSeed: TruthSeed, gameId: string, playerId: string): boolean {
  return truthSeed.gameId === gameId && truthSeed.playerId === playerId
}

export function serializeTruthSeed(truthSeed: TruthSeed): TruthSeed {
  return { ...truthSeed, normalizedAtoms: cloneAtoms(truthSeed.normalizedAtoms) }
}

export function truthSeedsEqual(first: TruthSeed, second: TruthSeed): boolean {
  return JSON.stringify(serializeTruthSeed(first)) === JSON.stringify(serializeTruthSeed(second))
}
