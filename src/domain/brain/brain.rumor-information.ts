import type { GamePhase } from './brain.types'
import { isCanonicalSuspicionDiary, type SuspicionDiaryState } from './brain.suspicion-diary'
import type { InvestigationPair } from './brain.investigation-line'
import { validateFragmentGraph, type FragmentGraph } from './brain.fragment-graph'
import { createResilientEvidencePlan, type ResilientEvidencePathInput, type ResilientEvidencePlan } from './brain.resilient-evidence'
import { createTableEvidenceDistribution, createTableTopology, type TableEvidenceDistribution } from './brain.table-evidence-distribution'
import { selectPartialCrossTableEvidence } from './brain.partial-evidence-selection'
import { assessInformationExposure } from './brain.information-exposure'

export const RUMOR_INFORMATION_POLICY_VERSION = 'rumor-information-v0.46'
export type RumorEventType = 'CROSS_TABLE_COMPARE' | 'RELEASE_EXISTING_EVIDENCE' | 'REVIEW_CONTRADICTING_DIMENSION' | 'CONNECT_EXISTING_CLUES'

export type SuspicionTargetCount = Readonly<{ targetPlayerId: string; count: number }>
/** Brain-internal aggregate. Never serialize this value as a Player event payload. */
export type SuspicionAggregate = Readonly<{
  gameId: string
  phase: GamePhase
  eligibleEntryCount: number
  targetCounts: readonly SuspicionTargetCount[]
  fingerprint: string
  immutable: true
}>

export type RumorThresholdPolicy = Readonly<{
  version: string
  allowedPhases: readonly GamePhase[]
  minimumEligibleEntries: number
  minimumTargetCount: number
  minimumConcentration: number
}>

export const DEFAULT_RUMOR_THRESHOLD_POLICY: RumorThresholdPolicy = Object.freeze({
  version: RUMOR_INFORMATION_POLICY_VERSION,
  allowedPhases: Object.freeze(['INVESTIGATION', 'DOUBT'] as GamePhase[]),
  minimumEligibleEntries: 4,
  minimumTargetCount: 3,
  minimumConcentration: 0.5,
})

/** Brain-internal decision; internalTargetRef is never copied into the information event. */
export type RumorTriggerAssessment = Readonly<{
  gameId: string
  phase: GamePhase
  status: 'NOT_TRIGGERED' | 'TRIGGERED'
  triggerReason: 'PHASE_NOT_CONFIGURED' | 'INSUFFICIENT_PARTICIPATION' | 'NO_CONCENTRATION' | 'PHASE_COOLDOWN' | 'SUSPICION_THRESHOLD'
  internalTargetRef?: string
  aggregateRef: string
  fingerprint: string
  immutable: true
}>

export type RumorInformationEvent = Readonly<{
  gameId: string
  phase: GamePhase
  eventId: string
  eventType: RumorEventType
  fragmentRefs: readonly string[]
  evidencePathRefs: readonly string[]
  semanticDimensions: readonly string[]
  tableRefs: readonly string[]
  fingerprint: string
  immutable: true
}>

export type RumorInformationInput = Readonly<{
  gameId: string
  phase: GamePhase
  diaries: readonly SuspicionDiaryState[]
  pair: InvestigationPair
  graph: FragmentGraph
  plan: ResilientEvidencePlan
  distribution: TableEvidenceDistribution
  previouslyTriggeredPhases?: readonly GamePhase[]
  currentAccessibleFragmentRefs?: readonly string[]
  policy?: RumorThresholdPolicy
}>

export type RumorInformationViolation =
  | 'GAME_ID_REQUIRED' | 'INVALID_PHASE' | 'DIARY_GAME_MISMATCH' | 'DIARY_INVALID' | 'DIARY_PLAYER_DUPLICATE'
  | 'INVALID_POLICY' | 'INVALID_EVIDENCE_STATE' | 'EVIDENCE_GAME_MISMATCH' | 'EVIDENCE_PLAN_MISMATCH'
  | 'DISTRIBUTION_INVALID' | 'NO_SAFE_CROSS_TABLE_EVIDENCE'

export type RumorInformationResult =
  | Readonly<{ valid: true; aggregate: SuspicionAggregate; assessment: RumorTriggerAssessment; event?: RumorInformationEvent }>
  | Readonly<{ valid: false; violations: readonly RumorInformationViolation[] }>

const stable = (value: unknown): string => JSON.stringify(value)
const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0
function digest(value: unknown): string {
  const source = stable(value)
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}
const ref = (prefix: string, value: unknown) => `${prefix}:${digest(value)}`
const phases: readonly GamePhase[] = ['INVESTIGATION', 'DOUBT', 'FINAL_THEORY']

function buildAggregate(gameId: string, phase: GamePhase, diaries: readonly SuspicionDiaryState[]): SuspicionAggregate {
  const eligible = diaries.filter((diary) => diary.activeSuspicion.phase === phase)
  const counts = new Map<string, number>()
  for (const diary of eligible) counts.set(diary.activeSuspicion.suspectPlayerId, (counts.get(diary.activeSuspicion.suspectPlayerId) ?? 0) + 1)
  const targetCounts = Object.freeze([...counts].map(([targetPlayerId, count]) => Object.freeze({ targetPlayerId, count }))
    .sort((a, b) => compareText(a.targetPlayerId, b.targetPlayerId)))
  const identity = { gameId, phase, eligibleEntryCount: eligible.length, targetCounts }
  return Object.freeze({ ...identity, fingerprint: ref('suspicion-aggregate', identity), immutable: true })
}

function makeAssessment(gameId: string, phase: GamePhase, aggregate: SuspicionAggregate, status: RumorTriggerAssessment['status'],
  triggerReason: RumorTriggerAssessment['triggerReason'], internalTargetRef?: string): RumorTriggerAssessment {
  const identity = { gameId, phase, status, triggerReason, ...(internalTargetRef ? { internalTargetRef } : {}), aggregateRef: aggregate.fingerprint }
  return Object.freeze({ ...identity, fingerprint: ref('rumor-trigger-assessment', identity), immutable: true })
}

function selectEvent(input: RumorInformationInput): RumorInformationEvent | undefined {
  const selected = selectPartialCrossTableEvidence(input)
  if (!selected) return undefined
  if (input.currentAccessibleFragmentRefs) {
    const exposure = assessInformationExposure({ gameId: input.gameId, phase: input.phase, pair: input.pair, graph: input.graph, plan: input.plan,
      currentAccessibleFragmentRefs: input.currentAccessibleFragmentRefs, proposedFragmentRefs: selected.fragmentRefs })
    if (!exposure.valid || exposure.assessment.status === 'EARLY_SOLUTION_EXPOSURE') return undefined
  }
  const identity = { gameId: input.gameId, phase: input.phase, eventType: 'CROSS_TABLE_COMPARE' as const, ...selected }
  const fingerprint = ref('rumor-information-event', identity)
  return Object.freeze({ ...identity, eventId: fingerprint, fingerprint, immutable: true })
}

/** Aggregates current private beliefs and, when policy permits, selects a neutral event from existing distributed evidence. */
export function createRumorInformation(input: RumorInformationInput): RumorInformationResult {
  const policy = input.policy ?? DEFAULT_RUMOR_THRESHOLD_POLICY
  const violations: RumorInformationViolation[] = []
  if (typeof input.gameId !== 'string' || !input.gameId.trim()) violations.push('GAME_ID_REQUIRED')
  if (!phases.includes(input.phase)) violations.push('INVALID_PHASE')
  if (policy.version.trim() === '' || !Array.isArray(policy.allowedPhases) || policy.allowedPhases.some((phase) => !phases.includes(phase))
    || !Number.isSafeInteger(policy.minimumEligibleEntries) || policy.minimumEligibleEntries < 1
    || !Number.isSafeInteger(policy.minimumTargetCount) || policy.minimumTargetCount < 1
    || !Number.isFinite(policy.minimumConcentration) || policy.minimumConcentration <= 0 || policy.minimumConcentration > 1) violations.push('INVALID_POLICY')
  const diaryPlayers = new Set<string>()
  for (const diary of input.diaries) {
    if (diary.gameId !== input.gameId) violations.push('DIARY_GAME_MISMATCH')
    if (!isCanonicalSuspicionDiary(diary, input.gameId, diary.playerId)) violations.push('DIARY_INVALID')
    if (diaryPlayers.has(diary.playerId)) violations.push('DIARY_PLAYER_DUPLICATE')
    diaryPlayers.add(diary.playerId)
  }
  if (input.pair?.gameId !== input.gameId || input.graph?.gameId !== input.gameId || input.plan?.gameId !== input.gameId) violations.push('EVIDENCE_GAME_MISMATCH')
  if (!input.pair?.immutable || !input.graph?.immutable || !input.plan?.immutable || input.graph.fingerprint !== input.plan.fragmentGraphRef) violations.push('INVALID_EVIDENCE_STATE')
  if (input.plan?.resilienceAssessment?.status !== 'RESILIENT' || input.plan.resilienceAssessment.criticalFragmentIds.length > 0) violations.push('EVIDENCE_PLAN_MISMATCH')
  if (input.distribution?.gameId !== input.gameId || input.distribution?.status !== 'PLAYABLE_DISTRIBUTION' || input.distribution?.immutable !== true
    || input.distribution?.resilientEvidencePlanRef !== input.plan?.fingerprint) violations.push('DISTRIBUTION_INVALID')
  if (input.pair?.immutable && input.graph?.immutable && input.plan?.immutable) {
    const rebuiltGraphViolations = validateFragmentGraph(input.pair, input.graph)
    const candidatePaths: ResilientEvidencePathInput[] = (input.plan.evidencePaths ?? []).map((path) => ({
      gameId: path.gameId, decisiveDimension: path.decisiveDimension, fragmentIds: path.fragmentIds,
    }))
    const rebuiltPlan = createResilientEvidencePlan(input.pair, input.graph, { evidencePaths: candidatePaths })
    if (rebuiltGraphViolations.length > 0) violations.push('INVALID_EVIDENCE_STATE')
    if (!rebuiltPlan.valid || stable(rebuiltPlan.plan) !== stable(input.plan)) violations.push('EVIDENCE_PLAN_MISMATCH')
  }
  if (input.distribution?.immutable && input.pair?.immutable && input.graph?.immutable && input.plan?.immutable) {
    const tableIds = [...new Set(input.distribution.assignments.map((assignment) => assignment.tableId))].sort()
    const topology = createTableTopology({ gameId: input.gameId, tableIds })
    const rebuiltDistribution = topology.valid
      ? createTableEvidenceDistribution(input.pair, input.graph, input.plan, topology.topology, { assignments: input.distribution.assignments })
      : undefined
    if (!rebuiltDistribution?.valid || stable(rebuiltDistribution.distribution) !== stable(input.distribution)) violations.push('DISTRIBUTION_INVALID')
  }
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })

  const aggregate = buildAggregate(input.gameId, input.phase, input.diaries)
  let assessment: RumorTriggerAssessment
  if (!policy.allowedPhases.includes(input.phase)) assessment = makeAssessment(input.gameId, input.phase, aggregate, 'NOT_TRIGGERED', 'PHASE_NOT_CONFIGURED')
  else if (input.previouslyTriggeredPhases?.includes(input.phase)) assessment = makeAssessment(input.gameId, input.phase, aggregate, 'NOT_TRIGGERED', 'PHASE_COOLDOWN')
  else if (aggregate.eligibleEntryCount < policy.minimumEligibleEntries) assessment = makeAssessment(input.gameId, input.phase, aggregate, 'NOT_TRIGGERED', 'INSUFFICIENT_PARTICIPATION')
  else {
    const leader = [...aggregate.targetCounts].sort((a, b) => b.count - a.count || compareText(a.targetPlayerId, b.targetPlayerId))[0]
    if (!leader || leader.count < policy.minimumTargetCount || leader.count / aggregate.eligibleEntryCount < policy.minimumConcentration) {
      assessment = makeAssessment(input.gameId, input.phase, aggregate, 'NOT_TRIGGERED', 'NO_CONCENTRATION')
    } else {
      assessment = makeAssessment(input.gameId, input.phase, aggregate, 'TRIGGERED', 'SUSPICION_THRESHOLD', ref('internal-target', { gameId: input.gameId, targetPlayerId: leader.targetPlayerId }))
    }
  }
  if (assessment.status !== 'TRIGGERED') return Object.freeze({ valid: true, aggregate, assessment })
  const event = selectEvent(input)
  if (!event && input.currentAccessibleFragmentRefs) return Object.freeze({ valid: true, aggregate, assessment })
  if (!event) return Object.freeze({ valid: false, violations: Object.freeze(['NO_SAFE_CROSS_TABLE_EVIDENCE'] as RumorInformationViolation[]) })
  return Object.freeze({ valid: true, aggregate, assessment, event })
}
