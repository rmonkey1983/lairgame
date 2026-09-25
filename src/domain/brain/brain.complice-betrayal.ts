import { assignRoles, validateRoleAssignment, type RoleAssignmentInput, type RoleAssignmentResult } from './brain.roles'
import type { GamePhase } from './brain.types'
import { validateFragmentGraph, type FragmentGraph } from './brain.fragment-graph'
import type { InvestigationPair } from './brain.investigation-line'
import { createResilientEvidencePlan, type ResilientEvidencePathInput, type ResilientEvidencePlan } from './brain.resilient-evidence'
import {
  createTableEvidenceDistribution,
  createTableTopology,
  type TableEvidenceDistribution,
  type TableFragmentAssignment,
} from './brain.table-evidence-distribution'
import { selectPartialCrossTableEvidence } from './brain.partial-evidence-selection'
import { assessInformationExposure } from './brain.information-exposure'

export const COMPLICE_BETRAYAL_POLICY_VERSION = 'complice-betrayal-v0.47'
export type CompliceChoice = 'PROTECT' | 'BETRAY'
export type CompliceDecision = Readonly<{
  gameId: string
  playerId: string
  phase: GamePhase
  choice: CompliceChoice
  status: 'LOCKED'
  sequence: 1
  policyVersion: string
  fingerprint: string
  immutable: true
}>
export type CompliceDecisionEffectType = 'PRESERVE_CURRENT_INFORMATION_STATE' | 'PRIORITIZE_PARTIAL_EVIDENCE_CONNECTION'
export type CompliceDecisionEffect = Readonly<{
  gameId: string
  decisionRef: string
  effectType: CompliceDecisionEffectType
  fragmentRefs: readonly string[]
  evidencePathRefs: readonly string[]
  semanticDimensions: readonly string[]
  tableRefs: readonly string[]
  fingerprint: string
  immutable: true
}>
export type CompliceGamePlayer = Readonly<{ gameId: string; playerId: string; active: boolean }>
export type CompliceDecisionPolicy = Readonly<{ version: string; allowedPhases: readonly GamePhase[] }>
export const DEFAULT_COMPLICE_DECISION_POLICY: CompliceDecisionPolicy = Object.freeze({
  version: COMPLICE_BETRAYAL_POLICY_VERSION,
  allowedPhases: Object.freeze(['DOUBT', 'FINAL_THEORY'] as GamePhase[]),
})
export type CompliceDecisionInput = Readonly<{
  gameId: string
  playerId: string
  phase: GamePhase
  choice: CompliceChoice
  gamePlayers: readonly CompliceGamePlayer[]
  roleAssignmentInput: RoleAssignmentInput
  authoritativeRoleAssignment: RoleAssignmentResult
  pair: InvestigationPair
  graph: FragmentGraph
  plan: ResilientEvidencePlan
  distribution: TableEvidenceDistribution
  currentAccessibleFragmentRefs?: readonly string[]
  existingDecision?: CompliceDecision
  policy?: CompliceDecisionPolicy
}>
export type CompliceDecisionViolation =
  | 'GAME_ID_REQUIRED' | 'CHOICE_INVALID' | 'PLAYER_NOT_IN_GAME' | 'PLAYER_INACTIVE' | 'GAME_ROSTER_INVALID'
  | 'ROLE_ASSIGNMENT_INVALID' | 'ROLE_ASSIGNMENT_MISSING' | 'PLAYER_NOT_COMPLICE'
  | 'CORE_LIAR_ASSIGNMENT_MISMATCH'
  | 'PHASE_NOT_ALLOWED' | 'POLICY_INVALID' | 'INVALID_EVIDENCE_STATE' | 'EVIDENCE_GAME_MISMATCH'
  | 'EVIDENCE_PLAN_INVALID' | 'DISTRIBUTION_INVALID' | 'EXISTING_DECISION_INVALID'
  | 'DECISION_ALREADY_LOCKED' | 'NO_SAFE_PARTIAL_EVIDENCE'
export type CompliceDecisionResult =
  | Readonly<{ valid: true; decision: CompliceDecision; effect: CompliceDecisionEffect; idempotent: boolean }>
  | Readonly<{ valid: false; violations: readonly CompliceDecisionViolation[] }>

const stable = (value: unknown): string => JSON.stringify(value)
function digest(value: unknown): string {
  const source = stable(value)
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}
const ref = (prefix: string, value: unknown): string => `${prefix}:${digest(value)}`
const configuredLatePhases: readonly GamePhase[] = ['DOUBT', 'FINAL_THEORY']

function decisionIsCanonical(decision: CompliceDecision, policyVersion: string): boolean {
  if (!decision || decision.immutable !== true || decision.status !== 'LOCKED' || decision.sequence !== 1
    || decision.policyVersion !== policyVersion || !decision.gameId || !decision.playerId
    || !configuredLatePhases.includes(decision.phase) || !['PROTECT', 'BETRAY'].includes(decision.choice)) return false
  const identity = { gameId: decision.gameId, playerId: decision.playerId, phase: decision.phase, choice: decision.choice,
    status: decision.status, sequence: decision.sequence, policyVersion: decision.policyVersion }
  return decision.fingerprint === ref('complice-decision', identity)
}

function makeDecision(input: CompliceDecisionInput, policy: CompliceDecisionPolicy): CompliceDecision {
  const identity = { gameId: input.gameId, playerId: input.playerId, phase: input.phase, choice: input.choice,
    status: 'LOCKED' as const, sequence: 1 as const, policyVersion: policy.version }
  return Object.freeze({ ...identity, fingerprint: ref('complice-decision', identity), immutable: true })
}

function validateEvidence(input: CompliceDecisionInput): CompliceDecisionViolation[] {
  const violations: CompliceDecisionViolation[] = []
  if (input.pair?.gameId !== input.gameId || input.graph?.gameId !== input.gameId || input.plan?.gameId !== input.gameId
    || input.distribution?.gameId !== input.gameId) violations.push('EVIDENCE_GAME_MISMATCH')
  if (!input.pair?.immutable || !input.graph?.immutable || !input.plan?.immutable || !input.distribution?.immutable
    || input.plan?.resilienceAssessment?.status !== 'RESILIENT' || input.plan.resilienceAssessment.criticalFragmentIds.length > 0
    || input.graph?.fingerprint !== input.plan?.fragmentGraphRef
    || input.distribution?.resilientEvidencePlanRef !== input.plan?.fingerprint) violations.push('INVALID_EVIDENCE_STATE')
  if (input.pair?.immutable && input.graph?.immutable && input.plan?.immutable) {
    if (validateFragmentGraph(input.pair, input.graph).length > 0) violations.push('INVALID_EVIDENCE_STATE')
    const paths: ResilientEvidencePathInput[] = input.plan.evidencePaths.map((path) => ({
      gameId: path.gameId, decisiveDimension: path.decisiveDimension, fragmentIds: path.fragmentIds,
    }))
    const plan = createResilientEvidencePlan(input.pair, input.graph, { evidencePaths: paths })
    if (!plan.valid || stable(plan.plan) !== stable(input.plan)) violations.push('EVIDENCE_PLAN_INVALID')
  }
  if (input.pair?.immutable && input.graph?.immutable && input.plan?.immutable && input.distribution?.immutable) {
    const assignments: readonly TableFragmentAssignment[] = input.distribution.assignments
    const tableIds = [...new Set(assignments.map((assignment) => assignment.tableId))].sort()
    const topology = createTableTopology({ gameId: input.gameId, tableIds })
    const distribution = topology.valid
      ? createTableEvidenceDistribution(input.pair, input.graph, input.plan, topology.topology, { assignments })
      : undefined
    if (!distribution?.valid || stable(distribution.distribution) !== stable(input.distribution)) violations.push('DISTRIBUTION_INVALID')
  }
  return violations
}

function makeEffect(decision: CompliceDecision, input: CompliceDecisionInput): CompliceDecisionEffect | undefined {
  const selection = decision.choice === 'BETRAY'
    ? selectPartialCrossTableEvidence({ gameId: decision.gameId, graph: input.graph, plan: input.plan, distribution: input.distribution })
    : undefined
  if (decision.choice === 'BETRAY' && !selection) return undefined
  if (decision.choice === 'BETRAY' && input.currentAccessibleFragmentRefs) {
    const exposure = assessInformationExposure({ gameId: decision.gameId, phase: decision.phase, pair: input.pair, graph: input.graph, plan: input.plan,
      currentAccessibleFragmentRefs: input.currentAccessibleFragmentRefs, proposedFragmentRefs: selection!.fragmentRefs })
    if (!exposure.valid || exposure.assessment.status === 'EARLY_SOLUTION_EXPOSURE') {
      return Object.freeze({ gameId: decision.gameId, decisionRef: decision.fingerprint, effectType: 'PRIORITIZE_PARTIAL_EVIDENCE_CONNECTION',
        fragmentRefs: Object.freeze([]), evidencePathRefs: Object.freeze([]), semanticDimensions: Object.freeze([]), tableRefs: Object.freeze([]),
        fingerprint: ref('complice-decision-effect', { gameId: decision.gameId, decisionRef: decision.fingerprint, effectType: 'PRIORITIZE_PARTIAL_EVIDENCE_CONNECTION', fragmentRefs: [], evidencePathRefs: [], semanticDimensions: [], tableRefs: [] }), immutable: true })
    }
  }
  const identity = {
    gameId: decision.gameId,
    decisionRef: decision.fingerprint,
    effectType: decision.choice === 'PROTECT' ? 'PRESERVE_CURRENT_INFORMATION_STATE' as const : 'PRIORITIZE_PARTIAL_EVIDENCE_CONNECTION' as const,
    fragmentRefs: selection?.fragmentRefs ?? Object.freeze([] as string[]),
    evidencePathRefs: selection?.evidencePathRefs ?? Object.freeze([] as string[]),
    semanticDimensions: selection?.semanticDimensions ?? Object.freeze([] as string[]),
    tableRefs: selection?.tableRefs ?? Object.freeze([] as string[]),
  }
  return Object.freeze({ ...identity, fingerprint: ref('complice-decision-effect', identity), immutable: true })
}

/** Records a one-shot Complice choice and its target-neutral, evidence-bounded effect. */
export function createCompliceDecision(input: CompliceDecisionInput): CompliceDecisionResult {
  const policy = input.policy ?? DEFAULT_COMPLICE_DECISION_POLICY
  const violations: CompliceDecisionViolation[] = []
  if (typeof input.gameId !== 'string' || input.gameId.trim().length === 0) violations.push('GAME_ID_REQUIRED')
  if (input.choice !== 'PROTECT' && input.choice !== 'BETRAY') violations.push('CHOICE_INVALID')
  if (!policy.version.trim() || !Array.isArray(policy.allowedPhases) || policy.allowedPhases.length === 0
    || policy.allowedPhases.some((phase) => !configuredLatePhases.includes(phase))
    || new Set(policy.allowedPhases).size !== policy.allowedPhases.length) violations.push('POLICY_INVALID')
  if (!policy.allowedPhases.includes(input.phase)) violations.push('PHASE_NOT_ALLOWED')

  const rosterIds = input.gamePlayers.map((player) => player.playerId)
  if (input.gamePlayers.length === 0 || input.gamePlayers.some((player) => player.gameId !== input.gameId || !player.playerId)
    || new Set(rosterIds).size !== rosterIds.length
    || input.roleAssignmentInput.players.length !== rosterIds.length
    || input.roleAssignmentInput.players.some((player) => !rosterIds.includes(player.playerId))
    || rosterIds.some((playerId) => !input.roleAssignmentInput.players.some((player) => player.playerId === playerId))) {
    violations.push('GAME_ROSTER_INVALID')
  }
  const actor = input.gamePlayers.find((player) => player.playerId === input.playerId && player.gameId === input.gameId)
  if (!actor) violations.push('PLAYER_NOT_IN_GAME')
  else if (!actor.active) violations.push('PLAYER_INACTIVE')

  const engineAssignment = assignRoles(input.roleAssignmentInput)
  const roleValidation = validateRoleAssignment(input.authoritativeRoleAssignment.assignments, input.roleAssignmentInput)
  if (input.authoritativeRoleAssignment.status === 'INVALID' || !roleValidation.valid
    || engineAssignment.status === 'INVALID'
    || engineAssignment.status !== input.authoritativeRoleAssignment.status
    || stable(engineAssignment.assignments) !== stable(input.authoritativeRoleAssignment.assignments)) {
    violations.push('ROLE_ASSIGNMENT_INVALID')
  }
  const actorRoles = input.authoritativeRoleAssignment.assignments.filter((assignment) => assignment.playerId === input.playerId)
  if (actorRoles.length === 0) violations.push('ROLE_ASSIGNMENT_MISSING')
  else if (actorRoles.length !== 1 || actorRoles[0].role !== 'ACCOMPLICE') violations.push('PLAYER_NOT_COMPLICE')
  const liarAssignments = input.authoritativeRoleAssignment.assignments.filter((assignment) => assignment.role === 'LIAR')
  if (liarAssignments.length !== 1 || liarAssignments[0]?.playerId !== input.pair?.coreLine?.sourcePlayerId) {
    violations.push('CORE_LIAR_ASSIGNMENT_MISMATCH')
  }
  violations.push(...validateEvidence(input))

  const prior = input.existingDecision
  if (prior && !decisionIsCanonical(prior, policy.version)) violations.push('EXISTING_DECISION_INVALID')
  if (prior && prior.gameId !== input.gameId) violations.push('EXISTING_DECISION_INVALID')
  if (prior && (prior.playerId !== input.playerId || prior.choice !== input.choice)) violations.push('DECISION_ALREADY_LOCKED')
  if (violations.length > 0) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })

  const decision = prior ?? makeDecision(input, policy)
  const effect = makeEffect(decision, input)
  if (!effect) return Object.freeze({ valid: false, violations: Object.freeze(['NO_SAFE_PARTIAL_EVIDENCE'] as CompliceDecisionViolation[]) })
  return Object.freeze({ valid: true, decision, effect, idempotent: prior !== undefined })
}
