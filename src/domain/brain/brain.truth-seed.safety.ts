import type { TruthSeed, TruthSeedKnownByPresentGuest } from './brain.truth-seed'

export type TruthSeedSafetySignal =
  | 'SENSITIVE_PRIVATE_CONTENT'
  | 'IDENTIFIABLE_THIRD_PARTY'
  | 'DEGRADING_HUMILIATING_CONTENT'
  | 'ILLEGAL_CRIMINAL_ALLEGATION'
  | 'HEALTH_MEDICAL_CONTENT'
  | 'SEXUAL_INTIMATE_CONTENT'
  | 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT'
  | 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT'
  | 'SEVERE_TRAUMA_GRIEF_CONTENT'
  | 'PERSONAL_IDENTIFIERS'
  | 'ANOTHER_GUEST_EXPOSURE'

export type TruthSeedSafetySignals = Readonly<Record<TruthSeedSafetySignal, boolean>> & {
  readonly additional?: Readonly<Record<string, boolean>>
}

export type TruthSeedSafetyAssessment = {
  readonly seedId: string
  readonly signals: TruthSeedSafetySignals
}

export type TruthSeedSafetyAssessmentInput = {
  seedId: string
  signals: Partial<Record<TruthSeedSafetySignal, boolean>> & {
    additional?: Readonly<Record<string, boolean>>
  }
}

export type TruthSeedSafetyAssessmentResult =
  | { valid: true; assessment: TruthSeedSafetyAssessment }
  | { valid: false; violations: TruthSeedSafetyAssessmentViolation[] }

export type TruthSeedSafetyAssessmentViolation =
  | 'SEED_ID_REQUIRED'
  | 'SAFETY_SIGNALS_REQUIRED'
  | 'SAFETY_SIGNAL_INVALID'
  | 'ADDITIONAL_SIGNAL_INVALID'

export type TruthSeedEligibilityOutcome = 'ELIGIBLE' | 'LIMITED' | 'REJECTED'

export type TruthSeedEligibilityReason =
  | 'DECLINED'
  | 'CONSENT_REQUIRED'
  | 'SAFETY_ASSESSMENT_REQUIRED'
  | 'SAFETY_ASSESSMENT_INVALID'
  | 'SENSITIVE_PRIVATE_CONTENT'
  | 'IDENTIFIABLE_THIRD_PARTY'
  | 'DEGRADING_HUMILIATING_CONTENT'
  | 'ILLEGAL_CRIMINAL_ALLEGATION'
  | 'HEALTH_MEDICAL_CONTENT'
  | 'SEXUAL_INTIMATE_CONTENT'
  | 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT'
  | 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT'
  | 'SEVERE_TRAUMA_GRIEF_CONTENT'
  | 'PERSONAL_IDENTIFIERS'
  | 'ANOTHER_GUEST_EXPOSURE'
  | 'KNOWN_BY_PRESENT_GUEST'
  | 'ADDITIONAL_SAFETY_SIGNAL'
  | 'KNOWN_BY_PRESENT_GUEST_INVALID'

export type TruthSeedEligibility = Readonly<{
  seedId: string
  outcome: TruthSeedEligibilityOutcome
  usableAsGeneralGameMaterial: boolean
  usableAsCoreLieSource: boolean
  reasons: readonly TruthSeedEligibilityReason[]
  assessment: TruthSeedSafetyAssessment | null
}>

const requiredSignals: readonly TruthSeedSafetySignal[] = [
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
]

function nonEmpty(value: string): boolean {
  return value.trim().length > 0
}

function cloneAssessment(assessment: TruthSeedSafetyAssessment): TruthSeedSafetyAssessment {
  return {
    seedId: assessment.seedId,
    signals: {
      ...assessment.signals,
      ...(assessment.signals.additional ? { additional: { ...assessment.signals.additional } } : {}),
    },
  }
}

function immutableAssessment(assessment: TruthSeedSafetyAssessment): TruthSeedSafetyAssessment {
  const cloned = cloneAssessment(assessment)
  const signals = Object.freeze({ ...cloned.signals, ...(cloned.signals.additional ? { additional: Object.freeze({ ...cloned.signals.additional }) } : {}) }) as TruthSeedSafetySignals
  return Object.freeze({ seedId: cloned.seedId, signals })
}

function isBooleanRecord(value: unknown): value is Record<string, boolean> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.values(value).every((entry) => typeof entry === 'boolean')
}

export function validateTruthSeedSafetyAssessment(input: TruthSeedSafetyAssessmentInput): { valid: boolean; violations: TruthSeedSafetyAssessmentViolation[] } {
  const violations: TruthSeedSafetyAssessmentViolation[] = []
  if (!nonEmpty(input.seedId)) violations.push('SEED_ID_REQUIRED')
  if (input.signals === undefined || input.signals === null) violations.push('SAFETY_SIGNALS_REQUIRED')
  else {
    for (const signal of requiredSignals) {
      if (typeof input.signals[signal] !== 'boolean') violations.push('SAFETY_SIGNAL_INVALID')
    }
    if (input.signals.additional !== undefined && !isBooleanRecord(input.signals.additional)) violations.push('ADDITIONAL_SIGNAL_INVALID')
  }
  return { valid: violations.length === 0, violations: [...new Set(violations)] }
}

export function createTruthSeedSafetyAssessment(input: TruthSeedSafetyAssessmentInput): TruthSeedSafetyAssessmentResult {
  const validation = validateTruthSeedSafetyAssessment(input)
  if (!validation.valid) return { valid: false, violations: validation.violations }
  return {
    valid: true,
    assessment: cloneAssessment({ seedId: input.seedId.trim(), signals: input.signals as TruthSeedSafetySignals }),
  }
}

function unsafeReasons(assessment: TruthSeedSafetyAssessment): TruthSeedEligibilityReason[] {
  const reasons = requiredSignals.filter((signal) => assessment.signals[signal]).map((signal) => signal as TruthSeedEligibilityReason)
  if (Object.values(assessment.signals.additional ?? {}).some(Boolean)) reasons.push('ADDITIONAL_SAFETY_SIGNAL')
  return reasons
}

function limitedReason(knownByPresentGuest: TruthSeedKnownByPresentGuest): TruthSeedEligibilityReason | null {
  return knownByPresentGuest === 'NO' ? null : 'KNOWN_BY_PRESENT_GUEST'
}

function immutableEligibility(value: TruthSeedEligibility): TruthSeedEligibility {
  return Object.freeze({ ...value, reasons: Object.freeze([...value.reasons]), assessment: value.assessment ? immutableAssessment(value.assessment) : null })
}

export function assessTruthSeedEligibility(truthSeed: TruthSeed, assessment?: TruthSeedSafetyAssessment): TruthSeedEligibility {
  const base = { seedId: truthSeed.id, assessment: assessment ? cloneAssessment(assessment) : null }
  if (truthSeed.participation === 'DECLINED') return immutableEligibility({ ...base, outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons: ['DECLINED'] })
  if (!truthSeed.consentForCurrentGame) return immutableEligibility({ ...base, outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons: ['CONSENT_REQUIRED'] })
  if (!assessment) return immutableEligibility({ ...base, outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons: ['SAFETY_ASSESSMENT_REQUIRED'] })
  if (assessment.seedId !== truthSeed.id) return immutableEligibility({ ...base, outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons: ['SAFETY_ASSESSMENT_INVALID'] })
  if (!validateTruthSeedSafetyAssessment(assessment).valid) return immutableEligibility({ ...base, outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons: ['SAFETY_ASSESSMENT_INVALID'] })

  const reasons = unsafeReasons(assessment)
  if (reasons.length > 0) return immutableEligibility({ ...base, outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons })

  if (!truthSeed.knownByPresentGuest || !['NO', 'POSSIBLY', 'YES'].includes(truthSeed.knownByPresentGuest)) return immutableEligibility({ ...base, outcome: 'REJECTED', usableAsGeneralGameMaterial: false, usableAsCoreLieSource: false, reasons: ['KNOWN_BY_PRESENT_GUEST_INVALID'] })
  const restriction = limitedReason(truthSeed.knownByPresentGuest as TruthSeedKnownByPresentGuest)
  if (restriction) return immutableEligibility({ ...base, outcome: 'LIMITED', usableAsGeneralGameMaterial: true, usableAsCoreLieSource: false, reasons: [restriction] })
  return immutableEligibility({ ...base, outcome: 'ELIGIBLE', usableAsGeneralGameMaterial: true, usableAsCoreLieSource: true, reasons: [] })
}

export function serializeTruthSeedEligibility(value: TruthSeedEligibility): TruthSeedEligibility {
  return immutableEligibility(value)
}
