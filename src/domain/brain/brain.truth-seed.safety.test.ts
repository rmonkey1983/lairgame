import { describe, expect, it } from 'vitest'
import { createTruthSeed } from './brain.truth-seed'
import { assessTruthSeedEligibility, createTruthSeedSafetyAssessment, serializeTruthSeedEligibility, type TruthSeedSafetySignal } from './brain.truth-seed.safety'

const signals = Object.fromEntries([
  'SENSITIVE_PRIVATE_CONTENT',
  'IDENTIFIABLE_THIRD_PARTY',
  'DEGRADING_HUMILIATING_CONTENT',
  'ILLEGAL_CRIMINAL_ALLEGATION',
  'HEALTH_MEDICAL_CONTENT',
  'SEXUAL_INTIMATE_CONTENT',
  'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT',
  'FINANCIAL_PRIVATE_ECONOMIC_CONTENT',
  'SEVERE_TRAUMA_GRIEF_CONTENT',
  'PERSONAL_IDENTIFIERS',
  'ANOTHER_GUEST_EXPOSURE',
].map((signal) => [signal, false])) as Record<TruthSeedSafetySignal, boolean>

function seed(knownByPresentGuest: 'NO' | 'POSSIBLY' | 'YES' = 'NO') {
  const result = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'Una storia vera.', knownByPresentGuest, consentForCurrentGame: true })
  if (!result.valid) throw new Error('expected valid seed')
  return result.truthSeed
}

function assessment(overrides: Partial<Record<TruthSeedSafetySignal, boolean>> & { additional?: Record<string, boolean> } = {}) {
  const result = createTruthSeedSafetyAssessment({ seedId: 'seed-1', signals: { ...signals, ...overrides } })
  if (!result.valid) throw new Error('expected valid assessment')
  return result.assessment
}

describe('Truth Seed Safety / Eligibility v0.27', () => {
  it('allows a safe, consented, unknown-to-guests seed as both material and Core Lie source', () => {
    expect(assessTruthSeedEligibility(seed(), assessment())).toMatchObject({ outcome: 'ELIGIBLE', usableAsGeneralGameMaterial: true, usableAsCoreLieSource: true, reasons: [] })
  })

  it.each(['POSSIBLY', 'YES'] as const)('limits a seed known by present guests (%s) and blocks Core Lie use', (knownByPresentGuest) => {
    expect(assessTruthSeedEligibility(seed(knownByPresentGuest), assessment())).toMatchObject({ outcome: 'LIMITED', usableAsGeneralGameMaterial: true, usableAsCoreLieSource: false, reasons: ['KNOWN_BY_PRESENT_GUEST'] })
  })

  it('rejects declined seeds and never makes them usable', () => {
    const result = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'DECLINED' })
    if (!result.valid) throw new Error('expected valid seed')
    expect(assessTruthSeedEligibility(result.truthSeed, assessment())).toMatchObject({ outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons: ['DECLINED'] })
  })

  it('fails closed when assessment is missing or belongs to another seed', () => {
    expect(assessTruthSeedEligibility(seed())).toMatchObject({ outcome: 'REJECTED', reasons: ['SAFETY_ASSESSMENT_REQUIRED'] })
    expect(assessTruthSeedEligibility(seed(), { ...assessment(), seedId: 'other-seed' })).toMatchObject({ outcome: 'REJECTED', reasons: ['SAFETY_ASSESSMENT_INVALID'] })
  })

  it.each([
    'SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION',
    'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT',
    'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE',
  ] as TruthSeedSafetySignal[])('rejects unsafe signal %s', (signal) => {
    const result = assessTruthSeedEligibility(seed(), assessment({ [signal]: true }))
    expect(result.outcome).toBe('REJECTED')
    expect(result.usableAsGeneralGameMaterial).toBe(false)
    expect(result.usableAsCoreLieSource).toBe(false)
    expect(result.reasons).toContain(signal)
  })

  it('requires every safety signal and accepts extensible boolean signals', () => {
    expect(createTruthSeedSafetyAssessment({ seedId: 'seed-1', signals: {} })).toMatchObject({ valid: false, violations: ['SAFETY_SIGNAL_INVALID'] })
    expect(createTruthSeedSafetyAssessment({ seedId: 'seed-1', signals: { ...signals, additional: { FUTURE_FLAG: true } } }).valid).toBe(true)
    expect(createTruthSeedSafetyAssessment({
      seedId: 'seed-1',
      signals: { ...signals, additional: { FUTURE_FLAG: 'yes' } as never },
    })).toMatchObject({ valid: false, violations: ['ADDITIONAL_SIGNAL_INVALID'] })
    expect(assessTruthSeedEligibility(seed(), assessment({ additional: { FUTURE_FLAG: true } }))).toMatchObject({ outcome: 'REJECTED', reasons: ['ADDITIONAL_SAFETY_SIGNAL'] })
  })

  it('returns an immutable, deterministic result without mutating inputs', () => {
    const source = assessment({ additional: { FUTURE_FLAG: true } })
    const result = assessTruthSeedEligibility(seed(), source)
    const serialized = serializeTruthSeedEligibility(result)
    expect(serialized).toEqual(result)
    expect(Object.isFrozen(serialized)).toBe(true)
    expect(Object.isFrozen(serialized.reasons)).toBe(true)
    expect(Object.isFrozen(serialized.assessment)).toBe(true)
    expect(Object.isFrozen(serialized.assessment?.signals)).toBe(true)
    expect(assessTruthSeedEligibility(seed(), source)).toEqual(result)
  })
})
