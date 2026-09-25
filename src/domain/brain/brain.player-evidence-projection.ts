import type { FragmentGraph } from './brain.fragment-graph'
import type { EvidenceReleasePhase, EvidenceReleasePlan } from './brain.evidence-release'
import type { LiveRuntimeSnapshot } from './brain.live-runtime-bootstrap'
import type { TableEvidenceDistribution } from './brain.table-evidence-distribution'

export const PLAYER_EVIDENCE_PROJECTION_POLICY_VERSION = 'player-evidence-projection-v0.54'

export type AuthoritativePlayer = Readonly<{ playerId: string; gameId: string; active: boolean }>
export type AuthoritativeTableAssignment = Readonly<{ playerId: string; gameId: string; tableId: string }>
export type PlayerEvidenceItem = Readonly<{ evidenceId: string }>
export type PlayerEvidenceProjection = Readonly<{
  gameId: string
  playerId: string
  tableId: string
  releasePhase: EvidenceReleasePhase
  availableEvidenceRefs: readonly PlayerEvidenceItem[]
  projectionFingerprint: string
  immutable: true
}>

export type PlayerEvidenceProjectionViolation =
  | 'PLAYER_MISSING' | 'PLAYER_GAME_MISMATCH' | 'PLAYER_INACTIVE' | 'TABLE_ASSIGNMENT_MISSING'
  | 'TABLE_GAME_MISMATCH' | 'RUNTIME_GAME_MISMATCH' | 'INVALID_RUNTIME_SNAPSHOT'
  | 'INVALID_DISTRIBUTION' | 'INVALID_RELEASE_PLAN' | 'UNKNOWN_FRAGMENT'
  | 'FRAGMENT_NOT_DISTRIBUTED' | 'UNRELEASED_FRAGMENT' | 'REFERENCE_MISMATCH'

export type PlayerEvidenceProjectionResult = Readonly<
  | { valid: true; projection: PlayerEvidenceProjection }
  | { valid: false; violations: readonly PlayerEvidenceProjectionViolation[] }
>

const phases = new Set<EvidenceReleasePhase>(['INVESTIGATION', 'DOUBT', 'FINAL_THEORY'])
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
const reference = (prefix: string, value: unknown): string => `${prefix}:${digest(value)}`
const freeze = <T>(value: T): T => Object.freeze(value)

function runtimeFingerprint(snapshot: LiveRuntimeSnapshot): string {
  const identity = {
    gameId: snapshot.gameId, truthFingerprint: snapshot.truthFingerprint, currentPhase: snapshot.currentPhase,
    liarAuthorityRef: snapshot.liarAuthorityRef, controlledLieRef: snapshot.controlledLieRef, decisiveDimension: snapshot.decisiveDimension,
    fragmentGraphRef: snapshot.fragmentGraphRef, resilientEvidencePlanRef: snapshot.resilientEvidencePlanRef,
    tableDistributionRef: snapshot.tableDistributionRef, releasePlanRef: snapshot.releasePlanRef,
    currentlyReleasedFragmentRefs: snapshot.currentlyReleasedFragmentRefs, runtimeSequence: snapshot.runtimeSequence,
    policyVersion: (snapshot as LiveRuntimeSnapshot & { policyVersion?: string }).policyVersion,
  }
  return reference('live-runtime-snapshot', identity)
}

/** Builds the initial Player-safe evidence view. Social circulation is deliberately absent. */
export function createPlayerEvidenceProjection(input: Readonly<{
  gameId: string
  player?: AuthoritativePlayer | null
  tableAssignment?: AuthoritativeTableAssignment | null
  runtimeSnapshot: LiveRuntimeSnapshot
  fragmentGraph: FragmentGraph
  distribution: TableEvidenceDistribution
  releasePlan: EvidenceReleasePlan
}>): PlayerEvidenceProjectionResult {
  const violations: PlayerEvidenceProjectionViolation[] = []
  if (!input?.player) violations.push('PLAYER_MISSING')
  if (input?.player && input.player.gameId !== input.gameId) violations.push('PLAYER_GAME_MISMATCH')
  if (input?.player && input.player.active !== true) violations.push('PLAYER_INACTIVE')
  if (!input?.tableAssignment) violations.push('TABLE_ASSIGNMENT_MISSING')
  if (input?.tableAssignment && input.tableAssignment.gameId !== input.gameId) violations.push('TABLE_GAME_MISMATCH')
  if (input?.tableAssignment && input.player && input.tableAssignment.playerId !== input.player.playerId) violations.push('TABLE_ASSIGNMENT_MISSING')
  if (input?.runtimeSnapshot?.gameId !== input?.gameId) violations.push('RUNTIME_GAME_MISMATCH')
  if (!input?.runtimeSnapshot?.immutable || !phases.has(input.runtimeSnapshot.currentPhase)) violations.push('INVALID_RUNTIME_SNAPSHOT')
  if (input?.runtimeSnapshot && input.runtimeSnapshot.fingerprint !== runtimeFingerprint(input.runtimeSnapshot)) violations.push('INVALID_RUNTIME_SNAPSHOT')
  if (!input?.fragmentGraph?.immutable || input.fragmentGraph.gameId !== input.gameId) violations.push('INVALID_RUNTIME_SNAPSHOT')
  if (!input?.distribution?.immutable || input.distribution.status !== 'PLAYABLE_DISTRIBUTION' || input.distribution.gameId !== input.gameId) violations.push('INVALID_DISTRIBUTION')
  if (!input?.releasePlan?.immutable || input.releasePlan.status === 'INVALID_PLAN' || input.releasePlan.gameId !== input.gameId) violations.push('INVALID_RELEASE_PLAN')
  if (input?.releasePlan && input.fragmentGraph && input.releasePlan.fragmentGraphRef !== input.fragmentGraph.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (input?.releasePlan && input.distribution && input.releasePlan.distributionRef !== input.distribution.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (input?.runtimeSnapshot && input.releasePlan && input.runtimeSnapshot.releasePlanRef !== input.releasePlan.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (input?.runtimeSnapshot && input.fragmentGraph && input.runtimeSnapshot.fragmentGraphRef !== input.fragmentGraph.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (input?.runtimeSnapshot && input.distribution && input.runtimeSnapshot.tableDistributionRef !== input.distribution.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })

  const phase = input.runtimeSnapshot.currentPhase
  const coverage = input.releasePlan.phaseCoverage.find(item => item.phase === phase)
  if (!coverage) return freeze({ valid: false, violations: freeze(['INVALID_RELEASE_PLAN']) })
  const graphIds = new Set(input.fragmentGraph.fragments.map(fragment => fragment.fragmentId))
  const distributed = new Set(input.distribution.assignments.map(assignment => assignment.fragmentId))
  if (input.distribution.assignments.some(assignment => !graphIds.has(assignment.fragmentId))) return freeze({ valid: false, violations: freeze(['UNKNOWN_FRAGMENT']) })
  const released = new Set(input.runtimeSnapshot.currentlyReleasedFragmentRefs)
  const planReleased = new Set(coverage.cumulativeFragmentRefs)
  if ([...released].some(id => !graphIds.has(id) || !planReleased.has(id))) return freeze({ valid: false, violations: freeze(['UNRELEASED_FRAGMENT']) })
  if ([...planReleased].some(id => !graphIds.has(id))) return freeze({ valid: false, violations: freeze(['UNKNOWN_FRAGMENT']) })
  if ([...released].some(id => !distributed.has(id))) return freeze({ valid: false, violations: freeze(['FRAGMENT_NOT_DISTRIBUTED']) })
  const tableId = input.tableAssignment!.tableId
  const tableAssignments = input.distribution.assignments.filter(assignment => assignment.tableId === tableId)
  if (tableAssignments.length === 0) return freeze({ valid: false, violations: freeze(['TABLE_GAME_MISMATCH']) })
  const available = tableAssignments.map(assignment => assignment.fragmentId).filter(id => released.has(id))
  if (available.some(id => !distributed.has(id))) return freeze({ valid: false, violations: freeze(['FRAGMENT_NOT_DISTRIBUTED']) })
  const refs = [...new Set(available)].sort().map(evidenceId => freeze({ evidenceId }))
  const identity = { gameId: input.gameId, playerId: input.player!.playerId, tableId, releasePhase: phase, availableEvidenceRefs: refs, policyVersion: PLAYER_EVIDENCE_PROJECTION_POLICY_VERSION }
  const projection: PlayerEvidenceProjection = freeze({ gameId: input.gameId, playerId: input.player!.playerId, tableId, releasePhase: phase,
    availableEvidenceRefs: freeze(refs), projectionFingerprint: reference('player-evidence-projection', identity), immutable: true })
  return freeze({ valid: true, projection })
}
