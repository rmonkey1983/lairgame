import type { TruthAtom, TruthAtomValueType } from './brain.truth-seed'
import {
  validateControlledLieTransformation,
  type ControlledLieCandidate,
  type ControlledLieTransformationKind,
} from './brain.truth-seed.lie'

/** Immutable, game-bound reference to the scenario skeleton to personalize. */
export type ScenarioSkeletonReference = Readonly<{
  id: string
  scenarioId: string
  scenarioVersionId: string
  gameId: string
  contentFingerprint: string
  immutable: true
}>

export type ScenarioLieSlotSubjectPolicy = 'ANY_PLAYER' | 'SOURCE_PLAYER_MUST_BE_LIAR'

/** Explicit insertion contract; the compiler never performs free-form insertion. */
export type ScenarioLieSlot = Readonly<{
  slotId: string
  scenarioVersionId: string
  acceptedAtomKeys: readonly string[]
  acceptedValueTypes: readonly TruthAtomValueType[]
  allowedTransformationKinds: readonly ControlledLieTransformationKind[]
  subjectPolicy: ScenarioLieSlotSubjectPolicy
}>

export type PreGameScenarioDraft = Readonly<{
  id: string
  gameId: string
  baseScenario: ScenarioSkeletonReference
  controlledLieCandidateId: string
  sourceTruthSeedId: string
  sourcePlayerId: string
  sourceAtomId: string
  transformationKind: ControlledLieTransformationKind
  truthAtom: TruthAtom
  falseAtom: TruthAtom
  slotId: string
  sourcePlayerRequirement: Readonly<{
    playerId: string
    requiredRole: 'LIAR' | null
  }>
  compileFingerprint: string
}>

export type PreGameScenarioCompilerInput = Readonly<{
  baseScenario: ScenarioSkeletonReference
  controlledLieCandidates: readonly ControlledLieCandidate[]
  lieSlot: ScenarioLieSlot
}>

export type PreGameScenarioCompileViolation =
  | 'BASE_SCENARIO_REQUIRED'
  | 'BASE_SCENARIO_NOT_IMMUTABLE'
  | 'BASE_SCENARIO_ID_REQUIRED'
  | 'BASE_SCENARIO_VERSION_REQUIRED'
  | 'GAME_ID_REQUIRED'
  | 'CONTROLLED_LIE_REQUIRED'
  | 'ONLY_ONE_CONTROLLED_LIE_ALLOWED'
  | 'CONTROLLED_LIE_NOT_DRAFT'
  | 'CONTROLLED_LIE_INVALID'
  | 'GAME_OWNERSHIP_MISMATCH'
  | 'SLOT_REQUIRED'
  | 'SLOT_ID_REQUIRED'
  | 'SLOT_SCENARIO_VERSION_MISMATCH'
  | 'ATOM_KEY_NOT_ACCEPTED'
  | 'ATOM_VALUE_TYPE_NOT_ACCEPTED'
  | 'TRANSFORMATION_KIND_NOT_ALLOWED'
  | 'SOURCE_PLAYER_REQUIRED'

export type PreGameScenarioCompileResult =
  | { valid: true; draft: PreGameScenarioDraft }
  | { valid: false; violations: readonly PreGameScenarioCompileViolation[] }

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function stable(value: unknown): string {
  return JSON.stringify(value)
}

function freezeAtom(atom: TruthAtom): TruthAtom {
  return Object.freeze({ ...atom })
}

function freezeDraft(draft: PreGameScenarioDraft): PreGameScenarioDraft {
  return Object.freeze({
    ...draft,
    baseScenario: Object.freeze({ ...draft.baseScenario }),
    truthAtom: freezeAtom(draft.truthAtom),
    falseAtom: freezeAtom(draft.falseAtom),
    sourcePlayerRequirement: Object.freeze({ ...draft.sourcePlayerRequirement }),
  })
}

export function compilePreGameScenario(input: PreGameScenarioCompilerInput): PreGameScenarioCompileResult {
  const violations: PreGameScenarioCompileViolation[] = []
  const base = input.baseScenario
  const slot = input.lieSlot
  const candidates = input.controlledLieCandidates

  if (!base) violations.push('BASE_SCENARIO_REQUIRED')
  else {
    if (base.immutable !== true) violations.push('BASE_SCENARIO_NOT_IMMUTABLE')
    if (!nonEmpty(base.id)) violations.push('BASE_SCENARIO_ID_REQUIRED')
    if (!nonEmpty(base.scenarioVersionId)) violations.push('BASE_SCENARIO_VERSION_REQUIRED')
    if (!nonEmpty(base.gameId)) violations.push('GAME_ID_REQUIRED')
  }

  if (!Array.isArray(candidates) || candidates.length === 0) violations.push('CONTROLLED_LIE_REQUIRED')
  if (Array.isArray(candidates) && candidates.length > 1) violations.push('ONLY_ONE_CONTROLLED_LIE_ALLOWED')
  if (!slot) violations.push('SLOT_REQUIRED')
  else {
    if (!nonEmpty(slot.slotId)) violations.push('SLOT_ID_REQUIRED')
    if (base && slot.scenarioVersionId !== base.scenarioVersionId) violations.push('SLOT_SCENARIO_VERSION_MISMATCH')
  }

  const candidate = candidates?.[0]
  if (candidate) {
    if (candidate.status !== 'DRAFT') violations.push('CONTROLLED_LIE_NOT_DRAFT')
    if (!nonEmpty(candidate.id) || !nonEmpty(candidate.fingerprint) || candidate.fingerprint !== candidate.id
      || !nonEmpty(candidate.sourceTruthSeedId) || !nonEmpty(candidate.sourcePlayerId)
      || !nonEmpty(candidate.sourceAtomId) || candidate.sourceAtomId !== candidate.truthAtom.atomId
      || candidate.falseAtom.atomId !== candidate.truthAtom.atomId) violations.push('CONTROLLED_LIE_INVALID')
    if (!nonEmpty(candidate.sourcePlayerId)) violations.push('SOURCE_PLAYER_REQUIRED')
    if (base && candidate.gameId !== base.gameId) violations.push('GAME_OWNERSHIP_MISMATCH')
    const atomViolations = validateControlledLieTransformation(candidate.truthAtom, candidate.falseAtom)
    if (atomViolations.length > 0) violations.push('CONTROLLED_LIE_INVALID')
    if (slot) {
      if (!slot.acceptedAtomKeys.includes(candidate.truthAtom.key)) violations.push('ATOM_KEY_NOT_ACCEPTED')
      if (!slot.acceptedValueTypes.includes(candidate.truthAtom.valueType)) violations.push('ATOM_VALUE_TYPE_NOT_ACCEPTED')
      if (!slot.allowedTransformationKinds.includes(candidate.transformationKind)) violations.push('TRANSFORMATION_KIND_NOT_ALLOWED')
    }
  }

  if (violations.length > 0 || !base || !slot || !candidate) {
    return { valid: false, violations: [...new Set(violations)] }
  }

  const requiredRole = slot.subjectPolicy === 'SOURCE_PLAYER_MUST_BE_LIAR' ? 'LIAR' : null
  const compileFingerprint = `pre-game-scenario:${stable({
    base: { id: base.id, scenarioId: base.scenarioId, scenarioVersionId: base.scenarioVersionId, gameId: base.gameId, contentFingerprint: base.contentFingerprint },
    candidate: { id: candidate.id, sourceTruthSeedId: candidate.sourceTruthSeedId, sourcePlayerId: candidate.sourcePlayerId, sourceAtomId: candidate.sourceAtomId, fingerprint: candidate.fingerprint },
    slot: { slotId: slot.slotId, scenarioVersionId: slot.scenarioVersionId, acceptedAtomKeys: slot.acceptedAtomKeys, acceptedValueTypes: slot.acceptedValueTypes, allowedTransformationKinds: slot.allowedTransformationKinds, subjectPolicy: slot.subjectPolicy },
  })}`

  return {
    valid: true,
    draft: freezeDraft({
      id: compileFingerprint,
      gameId: base.gameId,
      baseScenario: base,
      controlledLieCandidateId: candidate.id,
      sourceTruthSeedId: candidate.sourceTruthSeedId,
      sourcePlayerId: candidate.sourcePlayerId,
      sourceAtomId: candidate.sourceAtomId,
      transformationKind: candidate.transformationKind,
      truthAtom: candidate.truthAtom,
      falseAtom: candidate.falseAtom,
      slotId: slot.slotId,
      sourcePlayerRequirement: { playerId: candidate.sourcePlayerId, requiredRole },
      compileFingerprint,
    }),
  }
}

export function serializePreGameScenarioDraft(draft: PreGameScenarioDraft): PreGameScenarioDraft {
  return freezeDraft({
    ...draft,
    baseScenario: { ...draft.baseScenario },
    truthAtom: { ...draft.truthAtom },
    falseAtom: { ...draft.falseAtom },
    sourcePlayerRequirement: { ...draft.sourcePlayerRequirement },
  })
}
