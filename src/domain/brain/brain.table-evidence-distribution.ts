import { type FragmentGraph, type InvestigationFragment } from './brain.fragment-graph'
import type { InvestigationPair } from './brain.investigation-line'
import {
  createResilientEvidencePlan,
  type ResilientEvidencePathInput,
  type ResilientEvidencePlan,
  type ResilientEvidenceResult,
} from './brain.resilient-evidence'

export const TABLE_EVIDENCE_DISTRIBUTION_POLICY_VERSION = 'table-evidence-distribution-v0.44'
export const TABLE_TOPOLOGY_V1 = Object.freeze({ tableCount: 5, expectedPlayerCount: 30, expectedPlayersPerTable: 6 })

export type TableTopology = Readonly<{
  gameId: string
  tableIds: readonly string[]
  expectedPlayerCount: 30
  expectedPlayersPerTable: 6
  fingerprint: string
  immutable: true
}>

export type TableTopologyResult =
  | Readonly<{ valid: true; topology: TableTopology }>
  | Readonly<{ valid: false; status: 'INVALID_TOPOLOGY'; violations: readonly TableDistributionViolation[] }>

export type TableFragmentAssignment = Readonly<{ fragmentId: string; tableId: string }>

export type TablePathRemovalCoverage = Readonly<{ tableId: string; survives: boolean }>

export type TableEvidencePathCoverage = Readonly<{
  pathId: string
  fragmentIds: readonly string[]
  tableIds: readonly string[]
  distinctTableCount: number
  requiresCrossTableExchange: boolean
  tablesAbleToSolveAlone: readonly string[]
  survivesSingleTableRemoval: readonly TablePathRemovalCoverage[]
}>

export type TableCriticality = Readonly<{
  tableId: string
  critical: boolean
  survivingPathIdsAfterRemoval: readonly string[]
}>

export type TableDistributionStatus =
  | 'PLAYABLE_DISTRIBUTION'
  | 'CROSS_TABLE_REQUIREMENT_FAILED'
  | 'CRITICAL_TABLE_PRESENT'
  | 'INSUFFICIENT_TABLE_COVERAGE'
  | 'INVALID_TOPOLOGY'
  | 'INVALID_EVIDENCE_PLAN'

export type TableEvidenceDistribution = Readonly<{
  gameId: string
  resilientEvidencePlanRef: string
  topologyRef: string
  assignments: readonly TableFragmentAssignment[]
  pathCoverage: readonly TableEvidencePathCoverage[]
  tableCriticality: readonly TableCriticality[]
  criticalTableIds: readonly string[]
  status: 'PLAYABLE_DISTRIBUTION'
  policyVersion: string
  fingerprint: string
  immutable: true
}>

export type TableDistributionPolicy = Readonly<{
  /** Explicit references are useful for policy validation; otherwise a stable balanced placement is derived. */
  assignments?: readonly TableFragmentAssignment[]
  /** Repeated fragment references on different tables require explicit allowlisting. */
  replicatedFragmentIds?: readonly string[]
}>

export type TableDistributionViolation =
  | 'GAME_ID_REQUIRED'
  | 'TABLE_IDS_REQUIRED'
  | 'TABLE_COUNT_INVALID'
  | 'TABLE_ID_INVALID'
  | 'TABLE_IDS_NOT_UNIQUE'
  | 'PLAYER_CAPACITY_INVALID'
  | 'GAME_MISMATCH'
  | 'INVALID_TOPOLOGY_FINGERPRINT'
  | 'NON_RESILIENT_PLAN'
  | 'INVALID_FRAGMENT_GRAPH'
  | 'PLAN_GRAPH_MISMATCH'
  | 'PLAN_FINGERPRINT_INVALID'
  | 'UNKNOWN_FRAGMENT'
  | 'UNKNOWN_TABLE'
  | 'DUPLICATE_ASSIGNMENT'
  | 'UNAUTHORIZED_FRAGMENT_REPLICATION'
  | 'MISSING_FRAGMENT_ASSIGNMENT'
  | 'TABLE_SOLVES_PATH_ALONE'
  | 'HARD_SIDES_NOT_SEPARATED'
  | 'TABLE_COVERAGE_INSUFFICIENT'
  | 'CRITICAL_TABLE_PRESENT'
  | 'NO_VALID_ASSIGNMENT'

export type TableDistributionResult =
  | Readonly<{ valid: true; distribution: TableEvidenceDistribution }>
  | Readonly<{
      valid: false
      status: Exclude<TableDistributionStatus, 'PLAYABLE_DISTRIBUTION'>
      violations: readonly TableDistributionViolation[]
      criticalTableIds: readonly string[]
      pathCoverage: readonly TableEvidencePathCoverage[]
      tableCriticality: readonly TableCriticality[]
    }>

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

function reference(prefix: string, value: unknown): string { return `${prefix}:${digest(value)}` }

function validTopologyShape(input: { gameId: string; tableIds: readonly string[]; expectedPlayerCount: number; expectedPlayersPerTable: number }): TableDistributionViolation[] {
  const violations: TableDistributionViolation[] = []
  if (typeof input.gameId !== 'string' || input.gameId.trim().length === 0) violations.push('GAME_ID_REQUIRED')
  if (!Array.isArray(input.tableIds) || input.tableIds.length === 0) violations.push('TABLE_IDS_REQUIRED')
  else if (input.tableIds.length !== TABLE_TOPOLOGY_V1.tableCount) violations.push('TABLE_COUNT_INVALID')
  if (input.tableIds?.some((id) => typeof id !== 'string' || id.trim().length === 0)) violations.push('TABLE_ID_INVALID')
  if (Array.isArray(input.tableIds) && new Set(input.tableIds).size !== input.tableIds.length) violations.push('TABLE_IDS_NOT_UNIQUE')
  if (input.expectedPlayerCount !== TABLE_TOPOLOGY_V1.expectedPlayerCount
    || input.expectedPlayersPerTable !== TABLE_TOPOLOGY_V1.expectedPlayersPerTable
    || input.expectedPlayerCount !== input.tableIds.length * input.expectedPlayersPerTable) violations.push('PLAYER_CAPACITY_INVALID')
  return violations
}

export function createTableTopology(input: {
  gameId: string
  tableIds: readonly string[]
  expectedPlayerCount?: number
  expectedPlayersPerTable?: number
}): TableTopologyResult {
  const expectedPlayerCount = input.expectedPlayerCount ?? TABLE_TOPOLOGY_V1.expectedPlayerCount
  const expectedPlayersPerTable = input.expectedPlayersPerTable ?? TABLE_TOPOLOGY_V1.expectedPlayersPerTable
  const sortedTableIds = Array.isArray(input.tableIds) ? [...input.tableIds].sort() : []
  const violations = validTopologyShape({ ...input, tableIds: sortedTableIds, expectedPlayerCount, expectedPlayersPerTable })
  if (violations.length > 0) return Object.freeze({ valid: false, status: 'INVALID_TOPOLOGY', violations: Object.freeze([...new Set(violations)]) })
  const identity = { gameId: input.gameId, tableIds: sortedTableIds, expectedPlayerCount: 30 as const, expectedPlayersPerTable: 6 as const }
  const topology: TableTopology = Object.freeze({ ...identity, tableIds: Object.freeze(sortedTableIds), fingerprint: reference('table-topology', identity), immutable: true })
  return Object.freeze({ valid: true, topology })
}

function topologyIsCanonical(topology: TableTopology): boolean {
  if (!topology || topology.immutable !== true) return false
  const rebuilt = createTableTopology(topology)
  return rebuilt.valid && stable(rebuilt.topology) === stable(topology)
}

function planIsCanonical(pair: InvestigationPair, graph: FragmentGraph, plan: ResilientEvidencePlan): boolean {
  if (!plan || plan.immutable !== true || plan.resilienceAssessment?.status !== 'RESILIENT'
    || plan.resilienceAssessment.criticalFragmentIds.length !== 0 || plan.gameId !== pair.gameId
    || plan.fragmentGraphRef !== graph.fingerprint) return false
  const evidencePaths: ResilientEvidencePathInput[] = plan.evidencePaths.map((path) => ({ gameId: path.gameId,
    decisiveDimension: path.decisiveDimension, fragmentIds: path.fragmentIds }))
  const rebuilt: ResilientEvidenceResult = createResilientEvidencePlan(pair, graph, { evidencePaths })
  return rebuilt.valid && stable(rebuilt.plan) === stable(plan)
}

function fragmentOrder(graph: FragmentGraph): InvestigationFragment[] {
  const priority = (fragment: InvestigationFragment): number => {
    if (fragment.strength === 'HARD') return 0
    if (fragment.decisive) return 1
    if (fragment.strength === 'SOFT') return 2
    return 3
  }
  return [...graph.fragments].sort((left, right) => priority(left) - priority(right)
    || left.line.localeCompare(right.line) || left.fragmentId.localeCompare(right.fragmentId))
}

function hardLieSide(fragment: InvestigationFragment): 'TRUTH' | 'FALSE' | null {
  if (fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_TRUTH')) return 'TRUTH'
  if (fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_FALSE')) return 'FALSE'
  return null
}

function hasOpposingHardSidesInTable(graph: FragmentGraph, assigned: readonly TableFragmentAssignment[], tableId: string): boolean {
  const sides = new Set(assigned.filter((assignment) => assignment.tableId === tableId)
    .map((assignment) => hardLieSide(graph.fragments.find((fragment) => fragment.fragmentId === assignment.fragmentId)!)).filter(Boolean))
  return sides.has('TRUTH') && sides.has('FALSE')
}

function assignmentEvaluatesPlayable(
  pair: InvestigationPair,
  graph: FragmentGraph,
  plan: ResilientEvidencePlan,
  topology: TableTopology,
  assignments: readonly TableFragmentAssignment[],
): boolean {
  if (topology.tableIds.some((tableId) => hasOpposingHardSidesInTable(graph, assignments, tableId))) return false
  for (const path of plan.evidencePaths) {
    const tables = new Set(assignments.filter((assignment) => path.fragmentIds.includes(assignment.fragmentId)).map((assignment) => assignment.tableId))
    if (tables.size < 2) return false
  }
  const meaningful = new Set(graph.fragments.filter((fragment) => fragment.strength !== 'NOISE').map((fragment) => fragment.fragmentId))
  if (topology.tableIds.some((tableId) => !assignments.some((assignment) => assignment.tableId === tableId && meaningful.has(assignment.fragmentId)))) return false
  const coverage = calculateCoverage(plan, topology, assignments)
  return coverage.criticalTableIds.length === 0 && graph.gameId === pair.gameId
}

function deriveAssignments(pair: InvestigationPair, graph: FragmentGraph, plan: ResilientEvidencePlan, topology: TableTopology): TableFragmentAssignment[] | null {
  const fragments = fragmentOrder(graph)
  const tables = topology.tableIds
  const maximum = Math.max(2, Math.ceil(fragments.length / tables.length))
  const assigned: TableFragmentAssignment[] = []
  const counts = new Map(tables.map((tableId) => [tableId, 0]))
  let solution: TableFragmentAssignment[] | null = null
  const fallback: TableFragmentAssignment[] = fragments.map((fragment, index) => ({ fragmentId: fragment.fragmentId, tableId: tables[index % tables.length] }))
    .sort((left, right) => left.fragmentId.localeCompare(right.fragmentId) || left.tableId.localeCompare(right.tableId))

  const place = (index: number): boolean => {
    if (index === fragments.length) {
      if (assignmentEvaluatesPlayable(pair, graph, plan, topology, assigned)) {
        solution = [...assigned].sort((left, right) => left.fragmentId.localeCompare(right.fragmentId) || left.tableId.localeCompare(right.tableId))
        return true
      }
      return false
    }
    const fragment = fragments[index]
    const options = [...tables].sort((left, right) => (counts.get(left)! - counts.get(right)!) || left.localeCompare(right))
    for (const tableId of options) {
      if (counts.get(tableId)! >= maximum) continue
      const side = hardLieSide(fragment)
      if (side && assigned.some((assignment) => assignment.tableId === tableId
        && hardLieSide(graph.fragments.find((candidate) => candidate.fragmentId === assignment.fragmentId)!) !== null
        && hardLieSide(graph.fragments.find((candidate) => candidate.fragmentId === assignment.fragmentId)!) !== side)) continue
      assigned.push({ fragmentId: fragment.fragmentId, tableId })
      counts.set(tableId, counts.get(tableId)! + 1)
      const meaningfulRemaining = fragments.slice(index + 1).filter((item) => item.strength !== 'NOISE').length
      const emptyTables = tables.filter((id) => !assigned.some((assignment) => assignment.tableId === id
        && graph.fragments.find((item) => item.fragmentId === assignment.fragmentId)!.strength !== 'NOISE')).length
      const feasibleCoverage = meaningfulRemaining >= emptyTables
      if (feasibleCoverage && place(index + 1)) return true
      assigned.pop()
      counts.set(tableId, counts.get(tableId)! - 1)
    }
    return false
  }
  place(0)
  return solution ?? fallback
}

function normalizeAssignments(
  graph: FragmentGraph,
  topology: TableTopology,
  policy: TableDistributionPolicy,
): { assignments: TableFragmentAssignment[]; violations: TableDistributionViolation[] } {
  const assignments = policy.assignments ? [...policy.assignments] : []
  const violations: TableDistributionViolation[] = []
  if (!policy.assignments) return { assignments: [], violations }
  const knownFragments = new Set(graph.fragments.map((fragment) => fragment.fragmentId))
  const knownTables = new Set(topology.tableIds)
  const seenPairs = new Set<string>()
  const tablesByFragment = new Map<string, Set<string>>()
  for (const assignment of assignments) {
    if (!knownFragments.has(assignment.fragmentId)) violations.push('UNKNOWN_FRAGMENT')
    if (!knownTables.has(assignment.tableId)) violations.push('UNKNOWN_TABLE')
    const pairKey = `${assignment.fragmentId}\u0000${assignment.tableId}`
    if (seenPairs.has(pairKey)) violations.push('DUPLICATE_ASSIGNMENT')
    seenPairs.add(pairKey)
    const tables = tablesByFragment.get(assignment.fragmentId) ?? new Set<string>()
    tables.add(assignment.tableId)
    tablesByFragment.set(assignment.fragmentId, tables)
  }
  const replicated = new Set(policy.replicatedFragmentIds ?? [])
  for (const fragmentId of replicated) if (!knownFragments.has(fragmentId)) violations.push('UNKNOWN_FRAGMENT')
  for (const [fragmentId, tableIds] of tablesByFragment) {
    if (tableIds.size > 1 && !replicated.has(fragmentId)) violations.push('UNAUTHORIZED_FRAGMENT_REPLICATION')
  }
  for (const fragmentId of knownFragments) if (!tablesByFragment.has(fragmentId)) violations.push('MISSING_FRAGMENT_ASSIGNMENT')
  return { assignments: assignments.sort((left, right) => left.fragmentId.localeCompare(right.fragmentId) || left.tableId.localeCompare(right.tableId)),
    violations: [...new Set(violations)] }
}

function calculateCoverage(plan: Pick<ResilientEvidencePlan, 'evidencePaths'>, topology: TableTopology, assignments: readonly TableFragmentAssignment[]) {
  const coverage: TableEvidencePathCoverage[] = plan.evidencePaths.map((path) => {
    const tableIds = topology.tableIds.filter((tableId) => assignments.some((assignment) => assignment.tableId === tableId && path.fragmentIds.includes(assignment.fragmentId)))
    const tablesAbleToSolveAlone = topology.tableIds.filter((tableId) => path.fragmentIds.every((fragmentId) => assignments.some((assignment) => assignment.fragmentId === fragmentId && assignment.tableId === tableId)))
    const survivesSingleTableRemoval = topology.tableIds.map((removedTableId) => {
      const survives = path.fragmentIds.every((fragmentId) => assignments.some((assignment) => assignment.fragmentId === fragmentId && assignment.tableId !== removedTableId))
      return Object.freeze({ tableId: removedTableId, survives })
    })
    return Object.freeze({ pathId: path.pathId, fragmentIds: Object.freeze([...path.fragmentIds]), tableIds: Object.freeze(tableIds),
      distinctTableCount: tableIds.length, requiresCrossTableExchange: tablesAbleToSolveAlone.length === 0,
      tablesAbleToSolveAlone: Object.freeze(tablesAbleToSolveAlone), survivesSingleTableRemoval: Object.freeze(survivesSingleTableRemoval) })
  })
  const criticalTableIds: string[] = []
  const tableCriticality: TableCriticality[] = topology.tableIds.map((tableId) => {
    const survivingPathIds = coverage.filter((path) => path.survivesSingleTableRemoval.find((entry) => entry.tableId === tableId)?.survives).map((path) => path.pathId)
    const critical = survivingPathIds.length === 0
    if (critical) criticalTableIds.push(tableId)
    return Object.freeze({ tableId, critical, survivingPathIdsAfterRemoval: Object.freeze(survivingPathIds) })
  })
  return { pathCoverage: Object.freeze(coverage), tableCriticality: Object.freeze(tableCriticality), criticalTableIds: Object.freeze(criticalTableIds.sort()) }
}

/** Applies the physical route rules independently of plan construction, for contract checks and reuse. */
export function assessTableEvidenceCoverage(
  plan: Pick<ResilientEvidencePlan, 'evidencePaths'>,
  topology: TableTopology,
  assignments: readonly TableFragmentAssignment[],
) {
  return calculateCoverage(plan, topology, assignments)
}

export function evaluatePhysicalResilienceStatus(
  pathCoverage: readonly Pick<TableEvidencePathCoverage, 'requiresCrossTableExchange'>[],
  criticalTableIds: readonly string[],
): 'PLAYABLE_DISTRIBUTION' | 'CROSS_TABLE_REQUIREMENT_FAILED' | 'CRITICAL_TABLE_PRESENT' {
  if (criticalTableIds.length > 0) return 'CRITICAL_TABLE_PRESENT'
  if (pathCoverage.some((path) => !path.requiresCrossTableExchange)) return 'CROSS_TABLE_REQUIREMENT_FAILED'
  return 'PLAYABLE_DISTRIBUTION'
}

function failed(
  status: Exclude<TableDistributionStatus, 'PLAYABLE_DISTRIBUTION'>,
  violations: readonly TableDistributionViolation[],
  pathCoverage: readonly TableEvidencePathCoverage[] = [],
  tableCriticality: readonly TableCriticality[] = [],
  criticalTableIds: readonly string[] = [],
): TableDistributionResult {
  return Object.freeze({ valid: false, status, violations: Object.freeze([...new Set(violations)]), pathCoverage,
    tableCriticality, criticalTableIds: Object.freeze([...criticalTableIds]) })
}

/** Builds a deterministic 5-table assignment, or validates an explicit reference-only distribution policy. */
export function createTableEvidenceDistribution(
  pair: InvestigationPair,
  graph: FragmentGraph,
  plan: ResilientEvidencePlan,
  topology: TableTopology,
  policy: TableDistributionPolicy = {},
): TableDistributionResult {
  if (!topologyIsCanonical(topology)) return failed('INVALID_TOPOLOGY', ['INVALID_TOPOLOGY_FINGERPRINT'])
  const topologyViolations = validTopologyShape(topology)
  if (topologyViolations.length > 0 || topology.gameId !== pair?.gameId) return failed('INVALID_TOPOLOGY', [...topologyViolations, ...(topology.gameId !== pair?.gameId ? ['GAME_MISMATCH' as const] : [])])
  if (!planIsCanonical(pair, graph, plan)) return failed('INVALID_EVIDENCE_PLAN', [plan?.resilienceAssessment?.status === 'RESILIENT' ? 'PLAN_FINGERPRINT_INVALID' : 'NON_RESILIENT_PLAN'])

  const resolved = normalizeAssignments(graph, topology, policy)
  if (resolved.violations.length > 0) return failed('INVALID_EVIDENCE_PLAN', resolved.violations)
  const assignments = policy.assignments
    ? resolved.assignments
    : deriveAssignments(pair, graph, plan, topology)
  if (!assignments) return failed('CROSS_TABLE_REQUIREMENT_FAILED', ['NO_VALID_ASSIGNMENT'])

  const duplicateAssignments = new Set<string>()
  for (const assignment of assignments) {
    const key = `${assignment.fragmentId}\u0000${assignment.tableId}`
    if (duplicateAssignments.has(key)) return failed('INVALID_EVIDENCE_PLAN', ['DUPLICATE_ASSIGNMENT'])
    duplicateAssignments.add(key)
  }
  const coverage = calculateCoverage(plan, topology, assignments)
  const violations: TableDistributionViolation[] = []
  const meaningfulIds = new Set(graph.fragments.filter((fragment) => fragment.strength !== 'NOISE').map((fragment) => fragment.fragmentId))
  const coveredTables = new Set(assignments.filter((assignment) => meaningfulIds.has(assignment.fragmentId)).map((assignment) => assignment.tableId))
  if (topology.tableIds.some((tableId) => !coveredTables.has(tableId))) violations.push('TABLE_COVERAGE_INSUFFICIENT')
  if (coverage.pathCoverage.some((path) => !path.requiresCrossTableExchange)) violations.push('TABLE_SOLVES_PATH_ALONE')
  const truthFragmentIds = new Set(graph.fragments.filter((fragment) => hardLieSide(fragment) === 'TRUTH').map((fragment) => fragment.fragmentId))
  const falseFragmentIds = new Set(graph.fragments.filter((fragment) => hardLieSide(fragment) === 'FALSE').map((fragment) => fragment.fragmentId))
  if (assignments.some((left) => truthFragmentIds.has(left.fragmentId) && assignments.some((right) => falseFragmentIds.has(right.fragmentId) && right.tableId === left.tableId))) {
    violations.push('HARD_SIDES_NOT_SEPARATED')
  }
  const physicalStatus = evaluatePhysicalResilienceStatus(coverage.pathCoverage, coverage.criticalTableIds)
  if (physicalStatus === 'CRITICAL_TABLE_PRESENT') return failed('CRITICAL_TABLE_PRESENT', [...violations, 'CRITICAL_TABLE_PRESENT'], coverage.pathCoverage, coverage.tableCriticality, coverage.criticalTableIds)
  if (violations.includes('TABLE_COVERAGE_INSUFFICIENT')) return failed('INSUFFICIENT_TABLE_COVERAGE', violations, coverage.pathCoverage, coverage.tableCriticality, coverage.criticalTableIds)
  if (physicalStatus === 'CROSS_TABLE_REQUIREMENT_FAILED' || violations.includes('HARD_SIDES_NOT_SEPARATED')) {
    return failed('CROSS_TABLE_REQUIREMENT_FAILED', violations, coverage.pathCoverage, coverage.tableCriticality, coverage.criticalTableIds)
  }

  const canonicalAssignments = Object.freeze(assignments.map((assignment) => Object.freeze({ ...assignment })))
  const identity = { gameId: pair.gameId, resilientEvidencePlanRef: plan.fingerprint, topologyRef: topology.fingerprint,
    assignments: canonicalAssignments, pathCoverage: coverage.pathCoverage, tableCriticality: coverage.tableCriticality,
    criticalTableIds: coverage.criticalTableIds, policyVersion: TABLE_EVIDENCE_DISTRIBUTION_POLICY_VERSION, status: 'PLAYABLE_DISTRIBUTION' as const }
  const distribution: TableEvidenceDistribution = Object.freeze({ ...identity, assignments: canonicalAssignments, pathCoverage: coverage.pathCoverage,
    tableCriticality: coverage.tableCriticality, criticalTableIds: coverage.criticalTableIds,
    fingerprint: reference('table-evidence-distribution', identity), immutable: true })
  return Object.freeze({ valid: true, distribution })
}
