import type { TruthAtom, TruthAtomValue, TruthAtomValueType } from './brain.truth-seed'
import { validateControlledLieTransformation } from './brain.truth-seed.lie'
import type { ScenarioLieSlot, ScenarioSkeletonReference } from './brain.scenario-compiler'
import type { PersonalizedScenarioCandidate } from './brain.scenario-role-binding'

export type ScenarioIntegrityFact = Readonly<{
  factId: string
  key: string
  value: TruthAtomValue
  valueType: TruthAtomValueType
  exposure: 'BEFORE_REVEAL' | 'REVEAL_ONLY'
}>

export type ScenarioIntegrityConstraint = Readonly<{
  constraintId: string
  key: string
  allowedValues?: readonly TruthAtomValue[]
  forbiddenValues?: readonly TruthAtomValue[]
}>

/** Structured metadata only: no prose is interpreted by this validator. */
export type ScenarioIntegrityMetadata = Readonly<{
  scenarioVersionId: string
  controlledLieSlotIds: readonly string[]
  fixedFacts: readonly ScenarioIntegrityFact[]
  constraints: readonly ScenarioIntegrityConstraint[]
}>

export type PersonalizedScenarioIntegrityInput = Readonly<{
  personalizedCandidate: PersonalizedScenarioCandidate
  scenarioSkeleton: ScenarioSkeletonReference
  lieSlot: ScenarioLieSlot
  metadata?: ScenarioIntegrityMetadata
}>

export type ScenarioIntegrityReason =
  | 'INTEGRITY_METADATA_REQUIRED'
  | 'INTEGRITY_METADATA_INVALID'
  | 'SCENARIO_VERSION_MISMATCH'
  | 'CONTROLLED_FALSEHOOD_COUNT_INVALID'
  | 'MULTIPLE_CONTROLLED_LIE_INTERPRETATIONS'
  | 'FIXED_FACT_CONTRADICTION'
  | 'TRUTH_HARD_CONFIRM_BEFORE_REVEAL'
  | 'FALSE_ATOM_VIOLATES_CONSTRAINT'
  | 'REVEAL_CHAIN_NOT_RECONSTRUCTABLE'
  | 'OWNERSHIP_CHAIN_INVALID'
  | 'SCENARIO_SKELETON_INVALID'
  | 'LIE_SLOT_INVALID'

export type ScenarioIntegrityResult = Readonly<{
  status: 'SOLVABLE' | 'UNSOLVABLE' | 'INSUFFICIENT_INFORMATION'
  reasons: readonly ScenarioIntegrityReason[]
  fingerprint: string
  baseScenarioRemainsValid: true
  reconstruction: Readonly<{
    scenarioVersionId: string
    scenarioDraftId: string
    controlledLieId: string
    sourceTruthSeedId: string
    sourcePlayerId: string
    sourceAtomId: string
    lieSlotId: string
  }> | null
}>

function sameValue(first: TruthAtomValue, second: TruthAtomValue): boolean {
  return Object.is(first, second)
}

function stable(value: unknown): string {
  return JSON.stringify(value)
}

function validValue(value: TruthAtomValue, valueType: TruthAtomValueType): boolean {
  return valueType === 'STRING' ? typeof value === 'string'
    : valueType === 'NUMBER' ? typeof value === 'number' && Number.isFinite(value)
      : typeof value === 'boolean'
}

function atomMatchesFact(atom: TruthAtom, fact: ScenarioIntegrityFact): boolean {
  return atom.key === fact.key && atom.valueType === fact.valueType && sameValue(atom.value, fact.value)
}

function metadataIsValid(metadata: ScenarioIntegrityMetadata): boolean {
  return typeof metadata.scenarioVersionId === 'string'
    && metadata.scenarioVersionId.length > 0
    && Array.isArray(metadata.controlledLieSlotIds)
    && Array.isArray(metadata.fixedFacts)
    && Array.isArray(metadata.constraints)
    && metadata.fixedFacts.every((fact) => fact.valueType && validValue(fact.value, fact.valueType))
    && metadata.constraints.every((constraint) => constraint.key.length > 0
      && (constraint.allowedValues === undefined || constraint.allowedValues.every((value: TruthAtomValue) => value !== undefined))
      && (constraint.forbiddenValues === undefined || constraint.forbiddenValues.every((value: TruthAtomValue) => value !== undefined)))
}

function immutableResult(result: ScenarioIntegrityResult): ScenarioIntegrityResult {
  return Object.freeze({
    ...result,
    reasons: Object.freeze([...result.reasons]),
    reconstruction: result.reconstruction ? Object.freeze({ ...result.reconstruction }) : null,
  })
}

function result(
  status: ScenarioIntegrityResult['status'],
  reasons: readonly ScenarioIntegrityReason[],
  fingerprint: string,
  reconstruction: ScenarioIntegrityResult['reconstruction'] = null,
): ScenarioIntegrityResult {
  return immutableResult({ status, reasons: [...new Set(reasons)], fingerprint, baseScenarioRemainsValid: true, reconstruction })
}

export function validatePersonalizedScenarioIntegrity(input: PersonalizedScenarioIntegrityInput): ScenarioIntegrityResult {
  const candidate = input?.personalizedCandidate
  const skeleton = input?.scenarioSkeleton
  const slot = input?.lieSlot
  const metadata = input?.metadata
  const fingerprint = `scenario-integrity:${stable({
    candidate: candidate ? { id: candidate.id, fingerprint: candidate.fingerprint, gameId: candidate.gameId, scenarioDraftId: candidate.scenarioDraftId, controlledLieId: candidate.controlledLieId, sourceTruthSeedId: candidate.sourceTruthSeedId, sourcePlayerId: candidate.sourcePlayerId, sourceAtomId: candidate.sourceAtomId, truthAtom: candidate.truthAtom, falseAtom: candidate.falseAtom } : null,
    skeleton,
    slot,
    metadata,
  })}`

  if (!metadata) return result('INSUFFICIENT_INFORMATION', ['INTEGRITY_METADATA_REQUIRED'], fingerprint)
  if (!metadataIsValid(metadata)) return result('INSUFFICIENT_INFORMATION', ['INTEGRITY_METADATA_INVALID'], fingerprint)
  if (!candidate || !skeleton || !slot) return result('INSUFFICIENT_INFORMATION', ['REVEAL_CHAIN_NOT_RECONSTRUCTABLE'], fingerprint)

  const reasons: ScenarioIntegrityReason[] = []
  if (skeleton.immutable !== true || skeleton.gameId.length === 0 || skeleton.scenarioVersionId.length === 0) reasons.push('SCENARIO_SKELETON_INVALID')
  if (metadata.scenarioVersionId !== skeleton.scenarioVersionId || slot.scenarioVersionId !== skeleton.scenarioVersionId) reasons.push('SCENARIO_VERSION_MISMATCH')
  if (!slot.slotId || metadata.controlledLieSlotIds.length === 0) reasons.push('LIE_SLOT_INVALID')
  if (metadata.controlledLieSlotIds.length > 1) reasons.push('CONTROLLED_FALSEHOOD_COUNT_INVALID', 'MULTIPLE_CONTROLLED_LIE_INTERPRETATIONS')
  if (metadata.controlledLieSlotIds.length === 1 && metadata.controlledLieSlotIds[0] !== slot.slotId) reasons.push('MULTIPLE_CONTROLLED_LIE_INTERPRETATIONS')

  const chainIntact = candidate.gameId === skeleton.gameId
    && candidate.sourcePlayerId.length > 0
    && candidate.sourceTruthSeedId.length > 0
    && candidate.sourceAtomId === candidate.truthAtom.atomId
    && candidate.falseAtom.atomId === candidate.truthAtom.atomId
    && candidate.roleBindingStatus === 'BOUND'
    && candidate.requiredRole === 'LIAR'
  if (!chainIntact) reasons.push('OWNERSHIP_CHAIN_INVALID', 'REVEAL_CHAIN_NOT_RECONSTRUCTABLE')
  if (validateControlledLieTransformation(candidate.truthAtom, candidate.falseAtom).length !== 0) reasons.push('REVEAL_CHAIN_NOT_RECONSTRUCTABLE')

  for (const fact of metadata.fixedFacts) {
    if (fact.key !== candidate.falseAtom.key || fact.valueType !== candidate.falseAtom.valueType) continue
    if (sameValue(fact.value, candidate.falseAtom.value)) continue
    reasons.push('FIXED_FACT_CONTRADICTION')
    if (atomMatchesFact(candidate.truthAtom, fact) && fact.exposure === 'BEFORE_REVEAL') reasons.push('TRUTH_HARD_CONFIRM_BEFORE_REVEAL')
  }

  for (const constraint of metadata.constraints) {
    if (constraint.key !== candidate.falseAtom.key) continue
    if (constraint.allowedValues && !constraint.allowedValues.some((value) => sameValue(value, candidate.falseAtom.value))) reasons.push('FALSE_ATOM_VIOLATES_CONSTRAINT')
    if (constraint.forbiddenValues?.some((value) => sameValue(value, candidate.falseAtom.value))) reasons.push('FALSE_ATOM_VIOLATES_CONSTRAINT')
  }

  if (reasons.length > 0) return result('UNSOLVABLE', reasons, fingerprint)
  return result('SOLVABLE', [], fingerprint, {
    scenarioVersionId: skeleton.scenarioVersionId,
    scenarioDraftId: candidate.scenarioDraftId,
    controlledLieId: candidate.controlledLieId,
    sourceTruthSeedId: candidate.sourceTruthSeedId,
    sourcePlayerId: candidate.sourcePlayerId,
    sourceAtomId: candidate.sourceAtomId,
    lieSlotId: slot.slotId,
  })
}

export function serializeScenarioIntegrityResult(value: ScenarioIntegrityResult): ScenarioIntegrityResult {
  return immutableResult({ ...value, reasons: [...value.reasons], reconstruction: value.reconstruction ? { ...value.reconstruction } : null })
}
