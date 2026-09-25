import type { AuthoritativeGamePackage } from './brain.authoritative-game-package'
import type { GameScenarioTruth, GameScenarioTruthInput } from './brain.game-scenario-truth'
import { createGameScenarioTruth } from './brain.game-scenario-truth'
import type { ScenarioFact, ScenarioLie } from './brain.types'
import type { TruthAtom } from './brain.truth-seed'

export type PersonalizedTruthPublicationInput = Readonly<{
  gameId: string
  package: AuthoritativeGamePackage & { status?: string }
  sourceScenarioVersionId: string
  liarPlayerId: string
  accomplicePlayerId?: string
  scapegoatPlayerId?: string
  facts: readonly ScenarioFact[]
  lies: readonly ScenarioLie[]
  controlledLie: Readonly<{ id: string; truthAtom: TruthAtom; falseAtom: TruthAtom }>
  existingTruth?: GameScenarioTruth
  lifecycle: 'DRAFT' | 'READY' | 'CHECKIN_OPEN'
}>
export type TruthPublicationReason = 'MISSING_PACKAGE' | 'PACKAGE_NOT_READY' | 'GAME_MISMATCH' | 'PACKAGE_FINGERPRINT_MISMATCH' | 'MISSING_REFERENCE' | 'LIAR_MISMATCH' | 'LIFECYCLE_INVALID' | 'CONFLICTING_TRUTH' | 'TRUTH_INVALID'
export type PersonalizedTruthPublicationResult = Readonly<
  | { status: 'PUBLISHED'; gameId: string; packageFingerprint: string; truthFingerprint: string; publicationFingerprint: string; truth: GameScenarioTruth }
  | { status: 'ALREADY_PUBLISHED'; gameId: string; truthFingerprint: string; publicationFingerprint: string }
  | { status: 'FALLBACK_REQUIRED'; reasons: readonly TruthPublicationReason[]; baseGameRemainsValid: true }
  | { status: 'INVALID_INPUT'; reasons: readonly TruthPublicationReason[] }
>

const digest = (value: unknown): string => { const source = JSON.stringify(value); let hash = 14695981039346656037n; for (let i = 0; i < source.length; i += 1) { hash ^= BigInt(source.charCodeAt(i)); hash = BigInt.asUintN(64, hash * 1099511628211n) }; return hash.toString(16).padStart(16, '0') }
const makePublicationFingerprint = (gameId: string, packageFingerprint: string, truthFingerprint: string) => `personalized-truth-publication:${digest({ gameId, packageFingerprint, truthFingerprint })}`

export function publishPersonalizedTruth(input: PersonalizedTruthPublicationInput): PersonalizedTruthPublicationResult {
  const reasons: TruthPublicationReason[] = []
  if (!input?.package) reasons.push('MISSING_PACKAGE')
  if (input?.package?.status && input.package.status !== 'READY_FOR_PUBLICATION') reasons.push('PACKAGE_NOT_READY')
  if (!input?.gameId || input.package?.gameId !== input.gameId) reasons.push('GAME_MISMATCH')
  if (input?.package && input.package.fingerprint.trim() === '') reasons.push('PACKAGE_FINGERPRINT_MISMATCH')
  if (input?.package && [input.package.investigationPairRef, input.package.fragmentGraphRef, input.package.resilientEvidencePlanRef, input.package.tableDistributionRef, input.package.releasePlanRef, input.package.decisiveDimension].some((ref) => !ref || ref.trim() === '')) reasons.push('MISSING_REFERENCE')
  if (!['DRAFT', 'READY', 'CHECKIN_OPEN'].includes(input?.lifecycle)) reasons.push('LIFECYCLE_INVALID')
  if (input?.package && input.liarPlayerId.trim() === '') reasons.push('LIAR_MISMATCH')
  if (input?.existingTruth && input.existingTruth.truthFingerprint !== undefined) {
    if (input.existingTruth.packageFingerprint !== input.package?.fingerprint || input.existingTruth.sourceType !== 'PERSONALIZED_PACKAGE') reasons.push('CONFLICTING_TRUTH')
  }
  if (reasons.length) return Object.freeze({ status: 'FALLBACK_REQUIRED', reasons: Object.freeze([...new Set(reasons)]), baseGameRemainsValid: true as const })
  const truthInput: GameScenarioTruthInput = { gameId: input.gameId, sourceType: 'PERSONALIZED_PACKAGE', sourceScenarioVersionId: input.sourceScenarioVersionId, liarPlayerId: input.liarPlayerId, accomplicePlayerId: input.accomplicePlayerId, scapegoatPlayerId: input.scapegoatPlayerId, facts: input.facts, lies: input.lies, controlledLie: input.controlledLie, controlledLieRef: input.package.selectedCandidateRef, decisiveDimension: input.package.decisiveDimension, investigationPairRef: input.package.investigationPairRef, fragmentGraphRef: input.package.fragmentGraphRef, resilientEvidencePlanRef: input.package.resilientEvidencePlanRef, tableDistributionRef: input.package.tableDistributionRef, releasePlanRef: input.package.releasePlanRef, packageFingerprint: input.package.fingerprint, status: 'LOCKED' }
  const built = createGameScenarioTruth(truthInput)
  if (!built.valid) return Object.freeze({ status: 'FALLBACK_REQUIRED', reasons: ['TRUTH_INVALID'] as const, baseGameRemainsValid: true as const })
  const publicationFingerprint = makePublicationFingerprint(input.gameId, input.package.fingerprint, built.truth.truthFingerprint)
  if (input.existingTruth && input.existingTruth.truthFingerprint === built.truth.truthFingerprint) return Object.freeze({ status: 'ALREADY_PUBLISHED', gameId: input.gameId, truthFingerprint: built.truth.truthFingerprint, publicationFingerprint })
  return Object.freeze({ status: 'PUBLISHED', gameId: input.gameId, packageFingerprint: input.package.fingerprint, truthFingerprint: built.truth.truthFingerprint, publicationFingerprint, truth: built.truth })
}
