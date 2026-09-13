import type { TruthSeed, TruthAtom, TruthAtomValue, TruthAtomValueType } from './brain.truth-seed'
import type { TruthSeedEligibility } from './brain.truth-seed.safety'

export type ControlledLieTransformationKind = 'VALUE_SUBSTITUTION' | 'BOOLEAN_FLIP' | 'NUMBER_CHANGE'

export type ControlledLieTransformationProposal = {
  kind: ControlledLieTransformationKind
  replacementValue: TruthAtomValue
}

export type ControlledLieCandidate = Readonly<{
  id: string
  gameId: string
  sourceTruthSeedId: string
  sourcePlayerId: string
  sourceAtomId: string
  truthAtom: TruthAtom
  falseAtom: TruthAtom
  transformationKind: ControlledLieTransformationKind
  fingerprint: string
  status: 'DRAFT'
}>

export type ControlledLieCandidateInput = {
  truthSeed: TruthSeed
  eligibility: TruthSeedEligibility
  sourceAtomId: string
  transformation: ControlledLieTransformationProposal
}

export type ControlledLieViolation =
  | 'TRUTH_SEED_NOT_SUBMITTED'
  | 'CURRENT_GAME_CONSENT_REQUIRED'
  | 'ELIGIBILITY_REQUIRED'
  | 'ELIGIBILITY_NOT_CORE_LIE_ELIGIBLE'
  | 'ELIGIBILITY_SEED_MISMATCH'
  | 'SOURCE_ATOM_ID_REQUIRED'
  | 'SOURCE_ATOM_NOT_FOUND'
  | 'SOURCE_ATOM_NOT_TRANSFORMABLE'
  | 'TRANSFORMATION_KIND_INVALID'
  | 'TRANSFORMATION_KIND_MISMATCH'
  | 'REPLACEMENT_VALUE_INVALID'
  | 'REPLACEMENT_VALUE_UNCHANGED'
  | 'ATOM_KEY_CHANGED'
  | 'ATOM_IDENTITY_CHANGED'
  | 'ATOM_VALUE_TYPE_CHANGED'
  | 'EXACTLY_ONE_ATOM_MUTATION_REQUIRED'

export type ControlledLieCandidateResult =
  | { valid: true; candidate: ControlledLieCandidate }
  | { valid: false; violations: ControlledLieViolation[] }

const transformationKinds: readonly ControlledLieTransformationKind[] = ['VALUE_SUBSTITUTION', 'BOOLEAN_FLIP', 'NUMBER_CHANGE']
const valueTypes: readonly TruthAtomValueType[] = ['STRING', 'NUMBER', 'BOOLEAN']

function nonEmpty(value: string): boolean { return value.trim().length > 0 }

function sameValue(first: TruthAtomValue, second: TruthAtomValue): boolean { return Object.is(first, second) }

function valueMatchesType(value: TruthAtomValue, valueType: TruthAtomValueType): boolean {
  return valueType === 'STRING' ? typeof value === 'string'
    : valueType === 'NUMBER' ? typeof value === 'number' && Number.isFinite(value)
      : typeof value === 'boolean'
}

function stableValue(value: TruthAtomValue): string {
  return `${typeof value}:${String(value)}`
}

function cloneAtom(atom: TruthAtom): TruthAtom { return { ...atom } }

function validateReplacement(sourceAtom: TruthAtom, transformation: ControlledLieTransformationProposal): ControlledLieViolation[] {
  const violations: ControlledLieViolation[] = []
  if (!transformationKinds.includes(transformation.kind)) violations.push('TRANSFORMATION_KIND_INVALID')
  if (!valueMatchesType(transformation.replacementValue, sourceAtom.valueType)) violations.push('REPLACEMENT_VALUE_INVALID', 'ATOM_VALUE_TYPE_CHANGED')
  if (sameValue(transformation.replacementValue, sourceAtom.value)) violations.push('REPLACEMENT_VALUE_UNCHANGED')
  if (transformation.kind === 'BOOLEAN_FLIP' && (sourceAtom.valueType !== 'BOOLEAN' || transformation.replacementValue !== !(sourceAtom.value as boolean))) violations.push('TRANSFORMATION_KIND_MISMATCH')
  if (transformation.kind === 'NUMBER_CHANGE' && sourceAtom.valueType !== 'NUMBER') violations.push('TRANSFORMATION_KIND_MISMATCH')
  if (transformation.kind === 'VALUE_SUBSTITUTION' && sourceAtom.valueType === 'BOOLEAN') violations.push('TRANSFORMATION_KIND_MISMATCH')
  return violations
}

export function countChangedTruthAtoms(truthAtoms: readonly TruthAtom[], falseAtoms: readonly TruthAtom[]): number {
  if (truthAtoms.length !== falseAtoms.length) return Math.max(truthAtoms.length, falseAtoms.length)
  return truthAtoms.reduce((count, truthAtom, index) => {
    const falseAtom = falseAtoms[index]
    return count + (falseAtom !== undefined && (truthAtom.atomId !== falseAtom.atomId || truthAtom.key !== falseAtom.key || truthAtom.valueType !== falseAtom.valueType || !sameValue(truthAtom.value, falseAtom.value)) ? 1 : 0)
  }, 0)
}

export function validateControlledLieTransformation(sourceAtom: TruthAtom, falseAtom: TruthAtom): ControlledLieViolation[] {
  const violations: ControlledLieViolation[] = []
  if (sourceAtom.atomId !== falseAtom.atomId) violations.push('ATOM_IDENTITY_CHANGED')
  if (sourceAtom.key !== falseAtom.key) violations.push('ATOM_KEY_CHANGED')
  if (sourceAtom.valueType !== falseAtom.valueType || !valueTypes.includes(falseAtom.valueType) || !valueMatchesType(falseAtom.value, falseAtom.valueType)) violations.push('ATOM_VALUE_TYPE_CHANGED')
  if (sameValue(sourceAtom.value, falseAtom.value)) violations.push('REPLACEMENT_VALUE_UNCHANGED')
  if (countChangedTruthAtoms([sourceAtom], [falseAtom]) !== 1) violations.push('EXACTLY_ONE_ATOM_MUTATION_REQUIRED')
  return [...new Set(violations)]
}

function freezeCandidate(candidate: ControlledLieCandidate): ControlledLieCandidate {
  return Object.freeze({ ...candidate, truthAtom: Object.freeze(cloneAtom(candidate.truthAtom)), falseAtom: Object.freeze(cloneAtom(candidate.falseAtom)) })
}

export function createControlledLieCandidate(input: ControlledLieCandidateInput): ControlledLieCandidateResult {
  const violations: ControlledLieViolation[] = []
  const { truthSeed, eligibility, sourceAtomId, transformation } = input
  if (truthSeed.participation !== 'SUBMITTED') violations.push('TRUTH_SEED_NOT_SUBMITTED')
  if (!truthSeed.consentForCurrentGame) violations.push('CURRENT_GAME_CONSENT_REQUIRED')
  if (!eligibility) violations.push('ELIGIBILITY_REQUIRED')
  else {
    if (eligibility.seedId !== truthSeed.id) violations.push('ELIGIBILITY_SEED_MISMATCH')
    if (eligibility.outcome !== 'ELIGIBLE' || eligibility.usableAsCoreLieSource !== true) violations.push('ELIGIBILITY_NOT_CORE_LIE_ELIGIBLE')
  }
  if (!nonEmpty(sourceAtomId)) violations.push('SOURCE_ATOM_ID_REQUIRED')
  const sourceAtom = truthSeed.normalizedAtoms.find((atom) => atom.atomId === sourceAtomId)
  if (!sourceAtom) violations.push('SOURCE_ATOM_NOT_FOUND')
  else if (!sourceAtom.transformable) violations.push('SOURCE_ATOM_NOT_TRANSFORMABLE')
  if (sourceAtom) violations.push(...validateReplacement(sourceAtom, transformation))
  if (violations.length > 0 || !sourceAtom) return { valid: false, violations: [...new Set(violations)] }

  const falseAtom: TruthAtom = { ...sourceAtom, value: transformation.replacementValue }
  violations.push(...validateControlledLieTransformation(sourceAtom, falseAtom))
  if (violations.length > 0) return { valid: false, violations: [...new Set(violations)] }

  const fingerprint = `controlled-lie:${truthSeed.id}:${sourceAtom.atomId}:${transformation.kind}:${stableValue(transformation.replacementValue)}`
  return {
    valid: true,
    candidate: freezeCandidate({
      id: fingerprint,
      gameId: truthSeed.gameId,
      sourceTruthSeedId: truthSeed.id,
      sourcePlayerId: truthSeed.playerId,
      sourceAtomId: sourceAtom.atomId,
      truthAtom: cloneAtom(sourceAtom),
      falseAtom: cloneAtom(falseAtom),
      transformationKind: transformation.kind,
      fingerprint,
      status: 'DRAFT',
    }),
  }
}

export function serializeControlledLieCandidate(candidate: ControlledLieCandidate): ControlledLieCandidate {
  return freezeCandidate({ ...candidate, truthAtom: cloneAtom(candidate.truthAtom), falseAtom: cloneAtom(candidate.falseAtom) })
}
