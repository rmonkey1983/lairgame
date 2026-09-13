import { scorePlayerForRole, validateRoleAssignment, validateRoleAssignmentInput, type RoleAssignment, type RoleAssignmentInput, type RoleAssignmentResult } from './brain.roles'
import { validateControlledLieTransformation } from './brain.truth-seed.lie'
import type { ControlledLieTransformationKind } from './brain.truth-seed.lie'
import type { PreGameScenarioDraft } from './brain.scenario-compiler'

export type ScenarioRoleBindingContext = Readonly<{
  gameId: string
  roleAssignmentInput: RoleAssignmentInput
  /** Existing authoritative assignment, when the caller already has one. */
  existingRoleAssignments?: readonly RoleAssignment[]
  roleAssignmentResult?: RoleAssignmentResult
}>

export type PersonalizedScenarioCandidate = Readonly<{
  id: string
  gameId: string
  scenarioDraftId: string
  controlledLieId: string
  sourceTruthSeedId: string
  sourcePlayerId: string
  requiredRole: 'LIAR'
  roleBindingStatus: 'BOUND'
  roleAssignmentReference: Readonly<{ playerId: string; role: 'LIAR'; compatibilityScore: number }>
  sourceAtomId: string
  transformationKind: ControlledLieTransformationKind
  truthAtom: PreGameScenarioDraft['truthAtom']
  falseAtom: PreGameScenarioDraft['falseAtom']
  fingerprint: string
}>

export type ScenarioRoleBindingViolation =
  | 'DRAFT_INVALID'
  | 'GAME_OWNERSHIP_MISMATCH'
  | 'ROLE_CONTEXT_INVALID'
  | 'SOURCE_PLAYER_MISSING'
  | 'SOURCE_PLAYER_NOT_LIAR_ELIGIBLE'
  | 'ROLE_QUOTA_CONFLICT'
  | 'CONFLICTING_ROLE_ASSIGNMENT'
  | 'MULTIPLE_LIARS_WOULD_RESULT'
  | 'CONTROLLED_LIE_OWNER_MISMATCH'

export type ScenarioRoleBindingResult =
  | { valid: true; candidate: PersonalizedScenarioCandidate }
  | { valid: false; status: 'PERSONALIZATION_UNAVAILABLE'; violations: readonly ScenarioRoleBindingViolation[] }

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function stable(value: unknown): string {
  return JSON.stringify(value)
}

function draftIsValid(draft: PreGameScenarioDraft): boolean {
  return Boolean(draft)
    && draft.baseScenario.immutable === true
    && nonEmpty(draft.id)
    && draft.id === draft.compileFingerprint
    && draft.gameId === draft.baseScenario.gameId
    && nonEmpty(draft.controlledLieCandidateId)
    && nonEmpty(draft.sourceTruthSeedId)
    && nonEmpty(draft.sourcePlayerId)
    && nonEmpty(draft.sourceAtomId)
    && draft.sourceAtomId === draft.truthAtom.atomId
    && draft.falseAtom.atomId === draft.truthAtom.atomId
    && validateControlledLieTransformation(draft.truthAtom, draft.falseAtom).length === 0
    && !Object.prototype.hasOwnProperty.call(draft, 'storyText')
}

function freezeCandidate(candidate: PersonalizedScenarioCandidate): PersonalizedScenarioCandidate {
  return Object.freeze({
    ...candidate,
    roleAssignmentReference: Object.freeze({ ...candidate.roleAssignmentReference }),
    truthAtom: Object.freeze({ ...candidate.truthAtom }),
    falseAtom: Object.freeze({ ...candidate.falseAtom }),
  })
}

function roleContextIsValid(context: ScenarioRoleBindingContext): boolean {
  const input = context.roleAssignmentInput
  return context.gameId.length > 0 && validateRoleAssignmentInput(input).valid
}

function roleAssignmentFingerprint(context: ScenarioRoleBindingContext): string {
  const input = context.roleAssignmentInput
  return stable({
    gameId: context.gameId,
    players: [...input.players].map((player) => ({
      playerId: player.playerId,
      socialStyle: player.socialStyle,
      exposureLevel: player.exposureLevel,
      participationLevel: player.participationLevel,
      arrivedWithPlayerIds: [...player.arrivedWithPlayerIds],
      strategyPreference: player.strategyPreference,
    })),
    tables: [...input.tables].map((table) => ({ tableId: table.tableId, playerIds: [...table.playerIds] })),
    config: input.config,
    assignments: context.existingRoleAssignments?.map((assignment) => ({ playerId: assignment.playerId, role: assignment.role, compatibilityScore: assignment.compatibilityScore })),
    resultStatus: context.roleAssignmentResult?.status,
  })
}

export function bindPersonalizedScenarioToLiar(
  draft: PreGameScenarioDraft,
  context: ScenarioRoleBindingContext,
): ScenarioRoleBindingResult {
  const violations: ScenarioRoleBindingViolation[] = []
  if (!draftIsValid(draft)) violations.push('DRAFT_INVALID')
  if (!context || context.gameId !== draft?.gameId || context.roleAssignmentInput === undefined) violations.push('GAME_OWNERSHIP_MISMATCH')
  if (context && !roleContextIsValid(context)) violations.push('ROLE_CONTEXT_INVALID')

  const sourcePlayerId = draft?.sourcePlayerId
  const sourcePlayer = context?.roleAssignmentInput.players.find((player) => player.playerId === sourcePlayerId)
  if (!sourcePlayer) violations.push('SOURCE_PLAYER_MISSING')
  else if (scorePlayerForRole(sourcePlayer, 'LIAR').score <= 0) violations.push('SOURCE_PLAYER_NOT_LIAR_ELIGIBLE')

  if (context?.roleAssignmentResult) {
    const result = context.roleAssignmentResult
    if (result.status === 'INVALID') violations.push('ROLE_CONTEXT_INVALID')
    const resultLiars = result.assignments.filter((assignment) => assignment.role === 'LIAR')
    if (!resultLiars.some((assignment) => assignment.playerId === sourcePlayerId)) violations.push('SOURCE_PLAYER_NOT_LIAR_ELIGIBLE')
    if (resultLiars.some((assignment) => assignment.playerId !== sourcePlayerId)) violations.push('MULTIPLE_LIARS_WOULD_RESULT')
  }

  if (context && context.roleAssignmentInput.config.liarCount !== 1) violations.push('ROLE_QUOTA_CONFLICT')

  const assignments = context?.existingRoleAssignments ?? []
  const sourceAssignment = assignments.find((assignment) => assignment.playerId === sourcePlayerId)
  if (sourceAssignment && sourceAssignment.role !== 'LIAR') violations.push('CONFLICTING_ROLE_ASSIGNMENT')
  if (assignments.filter((assignment) => assignment.role === 'LIAR').some((assignment) => assignment.playerId !== sourcePlayerId)) violations.push('MULTIPLE_LIARS_WOULD_RESULT')
  if (assignments.filter((assignment) => assignment.role === 'LIAR').length > 1) violations.push('MULTIPLE_LIARS_WOULD_RESULT')
  if (assignments.length > 0 && context && !validateRoleAssignment([...assignments], context.roleAssignmentInput).valid) violations.push('ROLE_CONTEXT_INVALID')

  if (violations.length > 0 || !draft || !context || !sourcePlayer) {
    return { valid: false, status: 'PERSONALIZATION_UNAVAILABLE', violations: [...new Set(violations)] }
  }

  const compatibility = scorePlayerForRole(sourcePlayer, 'LIAR')
  const roleFingerprint = roleAssignmentFingerprint(context)
  const fingerprint = `personalized-scenario:${stable({ draftId: draft.id, gameId: draft.gameId, controlledLieId: draft.controlledLieCandidateId, sourcePlayerId, role: 'LIAR', roleFingerprint })}`
  return {
    valid: true,
    candidate: freezeCandidate({
      id: fingerprint,
      gameId: draft.gameId,
      scenarioDraftId: draft.id,
      controlledLieId: draft.controlledLieCandidateId,
      sourceTruthSeedId: draft.sourceTruthSeedId,
      sourcePlayerId,
      requiredRole: 'LIAR',
      roleBindingStatus: 'BOUND',
      roleAssignmentReference: { playerId: sourcePlayerId, role: 'LIAR', compatibilityScore: compatibility.score },
      sourceAtomId: draft.sourceAtomId,
      transformationKind: draft.transformationKind,
      truthAtom: draft.truthAtom,
      falseAtom: draft.falseAtom,
      fingerprint,
    }),
  }
}

export function serializePersonalizedScenarioCandidate(candidate: PersonalizedScenarioCandidate): PersonalizedScenarioCandidate {
  return freezeCandidate({ ...candidate, roleAssignmentReference: { ...candidate.roleAssignmentReference }, truthAtom: { ...candidate.truthAtom }, falseAtom: { ...candidate.falseAtom } })
}
