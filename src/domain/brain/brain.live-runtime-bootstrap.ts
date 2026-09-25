import type { GameScenarioTruth } from './brain.game-scenario-truth'
import { validateGameScenarioTruth } from './brain.game-scenario-truth'
import type { FragmentGraph } from './brain.fragment-graph'
import type { ResilientEvidencePlan } from './brain.resilient-evidence'
import type { TableEvidenceDistribution } from './brain.table-evidence-distribution'
import type { EvidenceReleasePhase, EvidenceReleasePlan } from './brain.evidence-release'
import {
  validateAuthoritativeGamePackageV2,
  validateGameScenarioTruthV2,
  type AuthoritativeGamePackageV2,
  type GameScenarioTruthV2,
} from './brain.authoritative-contract-v2'
import type { ScenarioInvestigationPhase } from '../scenario/scenario.downstream-contracts'

export const LIVE_RUNTIME_BOOTSTRAP_POLICY_VERSION = 'live-runtime-bootstrap-v0.53'
export type RuntimePhase = EvidenceReleasePhase
export type LiveRuntimeSnapshot = Readonly<{
  gameId: string
  truthFingerprint: string
  currentPhase: RuntimePhase
  liarAuthorityRef: string
  controlledLieRef: string
  decisiveDimension: string
  fragmentGraphRef: string
  resilientEvidencePlanRef: string
  tableDistributionRef: string
  releasePlanRef: string
  currentlyReleasedFragmentRefs: readonly string[]
  runtimeSequence: number
  fingerprint: string
  immutable: true
}>
export type LiveRuntimeBootstrapViolation =
  | 'GAME_REQUIRED' | 'TRUTH_MISSING' | 'TRUTH_NOT_LOCKED' | 'TRUTH_INVALID' | 'GAME_MISMATCH'
  | 'LINEAGE_MISSING' | 'LIFECYCLE_INVALID' | 'MISSING_REFERENCE' | 'REFERENCE_MISMATCH'
  | 'BASE_SCENARIO_UNSUPPORTED' | 'DECISIVE_DIMENSION_MISMATCH'
  | 'INVALID_FRAGMENT_GRAPH' | 'INVALID_RESILIENT_PLAN' | 'INVALID_DISTRIBUTION' | 'INVALID_RELEASE_PLAN'
  | 'PHASE_INVALID' | 'UNRELEASED_REFERENCE'
export type LiveRuntimeBootstrapResult = Readonly<
  | { valid: true; snapshot: LiveRuntimeSnapshot }
  | { valid: false; violations: readonly LiveRuntimeBootstrapViolation[] }
>

const phases = new Set<EvidenceReleasePhase>(['INVESTIGATION', 'DOUBT', 'FINAL_THEORY'])
const stable = (value: unknown): string => JSON.stringify(value)
function digest(value: unknown): string {
  const source = stable(value); let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) { hash ^= BigInt(source.charCodeAt(index)); hash = BigInt.asUintN(64, hash * 1099511628211n) }
  return hash.toString(16).padStart(16, '0')
}
const reference = (prefix: string, value: unknown): string => `${prefix}:${digest(value)}`
const freeze = <T>(value: T): T => Object.freeze(value)

function runtimePhase(phase: string): RuntimePhase | undefined {
  if (phases.has(phase as RuntimePhase)) return phase as RuntimePhase
  if (['lobby', 'role_reveal', 'briefing', 'discovery', 'comparison', 'pressure', 'auction', 'deliberation'].includes(phase)) return 'INVESTIGATION'
  if (phase === 'final_vote' || phase === 'reveal') return 'FINAL_THEORY'
  return undefined
}

function matchesReference(value: string | undefined, direct: string, prefix: string): boolean {
  return value === direct || value === reference(prefix, direct)
}

export type LiveRuntimeBootstrapInput = Readonly<{
  gameId: string
  lifecycle: 'DRAFT' | 'READY' | 'CHECKIN_OPEN' | 'LIVE' | 'PAUSED'
  currentPhase: string
  truth: GameScenarioTruth
  fragmentGraph: FragmentGraph
  resilientEvidencePlan: ResilientEvidencePlan
  tableDistribution: TableEvidenceDistribution
  releasePlan: EvidenceReleasePlan
}>

export function bootstrapLiveGameRuntime(input: LiveRuntimeBootstrapInput): LiveRuntimeBootstrapResult {
  const violations: LiveRuntimeBootstrapViolation[] = []
  if (!input?.gameId?.trim()) violations.push('GAME_REQUIRED')
  if (!input?.truth) violations.push('TRUTH_MISSING')
  if (input?.truth && input.truth.status !== 'LOCKED') violations.push('TRUTH_NOT_LOCKED')
  if (input?.truth && validateGameScenarioTruth(input.truth).length) violations.push('TRUTH_INVALID')
  if (input?.truth?.gameId !== input?.gameId || input?.fragmentGraph?.gameId !== input?.gameId || input?.resilientEvidencePlan?.gameId !== input?.gameId || input?.tableDistribution?.gameId !== input?.gameId || input?.releasePlan?.gameId !== input?.gameId) violations.push('GAME_MISMATCH')
  if (input?.truth && !input.truth.sourceScenarioVersionId) violations.push('LINEAGE_MISSING')
  if (input?.truth?.sourceType === 'BASE_SCENARIO') violations.push('BASE_SCENARIO_UNSUPPORTED')
  if (!['DRAFT', 'READY', 'CHECKIN_OPEN', 'LIVE', 'PAUSED'].includes(input?.lifecycle)) violations.push('LIFECYCLE_INVALID')
  const phase = runtimePhase(input?.currentPhase ?? '')
  if (!phase) violations.push('PHASE_INVALID')
  const truth = input?.truth
  if (truth && (!truth.liarPlayerId || !truth.controlledLieRef || !truth.decisiveDimension || !truth.fragmentGraphRef || !truth.resilientEvidencePlanRef || !truth.tableDistributionRef || !truth.releasePlanRef)) violations.push('MISSING_REFERENCE')
  if (truth && input?.fragmentGraph && !matchesReference(truth.fragmentGraphRef, input.fragmentGraph.fingerprint, 'fragment-graph')) violations.push('REFERENCE_MISMATCH')
  if (truth && input?.resilientEvidencePlan && !matchesReference(truth.resilientEvidencePlanRef, input.resilientEvidencePlan.fingerprint, 'resilient-evidence-plan')) violations.push('REFERENCE_MISMATCH')
  if (truth && input?.tableDistribution && !matchesReference(truth.tableDistributionRef, input.tableDistribution.fingerprint, 'table-distribution')) violations.push('REFERENCE_MISMATCH')
  if (truth && input?.releasePlan && !matchesReference(truth.releasePlanRef, input.releasePlan.fingerprint, 'evidence-release-plan')) violations.push('REFERENCE_MISMATCH')
  if (!input?.fragmentGraph?.immutable) violations.push('INVALID_FRAGMENT_GRAPH')
  if (!input?.resilientEvidencePlan?.immutable || input.resilientEvidencePlan.resilienceAssessment.status !== 'RESILIENT') violations.push('INVALID_RESILIENT_PLAN')
  if (!input?.tableDistribution?.immutable || input.tableDistribution.status !== 'PLAYABLE_DISTRIBUTION') violations.push('INVALID_DISTRIBUTION')
  if (!input?.releasePlan?.immutable || input.releasePlan.status === 'INVALID_PLAN') violations.push('INVALID_RELEASE_PLAN')
  if (input?.releasePlan && input.fragmentGraph && input.releasePlan.fragmentGraphRef !== input.fragmentGraph.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (input?.releasePlan && input.resilientEvidencePlan && input.releasePlan.resilientEvidencePlanRef !== input.resilientEvidencePlan.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (input?.releasePlan && input.tableDistribution && input.releasePlan.distributionRef !== input.tableDistribution.fingerprint) violations.push('REFERENCE_MISMATCH')
  if (truth && input?.fragmentGraph && truth.decisiveDimension !== input.fragmentGraph.decisiveDimension) violations.push('DECISIVE_DIMENSION_MISMATCH')
  if (truth && input?.resilientEvidencePlan && truth.decisiveDimension !== input.resilientEvidencePlan.decisiveDimension) violations.push('DECISIVE_DIMENSION_MISMATCH')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })
  const resolvedPhase = phase!
  const coverage = input.releasePlan.phaseCoverage.find(item => item.phase === resolvedPhase)
  if (!coverage) return freeze({ valid: false, violations: freeze(['INVALID_RELEASE_PLAN']) })
  const known = new Set(input.fragmentGraph.fragments.map(fragment => fragment.fragmentId))
  if (coverage.cumulativeFragmentRefs.some(fragmentId => !known.has(fragmentId))) return freeze({ valid: false, violations: freeze(['UNRELEASED_REFERENCE']) })
  const identity = { gameId: input.gameId, truthFingerprint: truth!.truthFingerprint, currentPhase: resolvedPhase, liarAuthorityRef: truth!.liarPlayerId, controlledLieRef: truth!.controlledLieRef!, decisiveDimension: truth!.decisiveDimension!, fragmentGraphRef: truth!.fragmentGraphRef!, resilientEvidencePlanRef: truth!.resilientEvidencePlanRef!, tableDistributionRef: truth!.tableDistributionRef!, releasePlanRef: truth!.releasePlanRef!, currentlyReleasedFragmentRefs: [...coverage.cumulativeFragmentRefs].sort(), runtimeSequence: 0, policyVersion: LIVE_RUNTIME_BOOTSTRAP_POLICY_VERSION }
  const snapshot: LiveRuntimeSnapshot = freeze({ ...identity, currentlyReleasedFragmentRefs: freeze(identity.currentlyReleasedFragmentRefs), fingerprint: reference('live-runtime-snapshot', identity), immutable: true })
  return freeze({ valid: true, snapshot })
}

/** Source-neutral V2 view. It contains release authority, never secret or motive content. */
export type BblRuntimeBootstrapSnapshot = Readonly<{
  gameId: string
  truthFingerprint: string
  narrativePhase: string
  releasePhase: ScenarioInvestigationPhase | null
  scenarioTemplateId: string
  scenarioTemplateVersion: number
  roleBindings: readonly Readonly<{ playerId: string; role: string }>[]
  reconstructionTarget: string
  runtimePlanFingerprint: string
  distributionPlanFingerprint: string
  releasePlanFingerprint: string
  catalogFingerprint: string
  missionBlueprintFingerprint: string
  eligibleInformationUnitIds: readonly string[]
  runtimeSequence: 0
  fingerprint: string
  immutable: true
}>

export type BblRuntimeBootstrapViolation =
  | 'PACKAGE_MISSING' | 'TRUTH_MISSING' | 'PACKAGE_INVALID' | 'TRUTH_INVALID'
  | 'GAME_MISMATCH' | 'SOURCE_MISMATCH' | 'LINEAGE_MISMATCH' | 'PACKAGE_NOT_READY'
  | 'TRUTH_NOT_LOCKED' | 'ROLE_BINDINGS_INVALID' | 'RUNTIME_PLAN_INVALID'
  | 'DISTRIBUTION_INVALID' | 'RELEASE_PLAN_INVALID' | 'CATALOG_INVALID'
  | 'MISSION_BLUEPRINT_INVALID' | 'PHASE_INVALID' | 'UNRELEASED_REFERENCE'

export type BblRuntimeBootstrapInput = Readonly<{
  gameId: string
  lifecycle: 'DRAFT' | 'READY' | 'CHECKIN_OPEN' | 'LIVE' | 'PAUSED'
  narrativePhase: string
  package: AuthoritativeGamePackageV2
  truth: GameScenarioTruthV2
}>

export type BblRuntimeBootstrapResult = Readonly<
  | { valid: true; snapshot: BblRuntimeBootstrapSnapshot }
  | { valid: false; violations: readonly BblRuntimeBootstrapViolation[] }
>

const bblPhase = (phase: string): ScenarioInvestigationPhase | null | undefined => {
  if (phase === 'lobby' || phase === 'role_reveal' || phase === 'briefing') return null
  if (phase === 'discovery') return 'DISCOVERY'
  if (phase === 'comparison') return 'COMPARISON'
  if (phase === 'pressure') return 'PRESSURE'
  if (phase === 'deliberation') return 'DELIBERATION'
  if (phase === 'final_vote' || phase === 'reveal') return 'DELIBERATION'
  return undefined
}

function bblDigest(value: unknown): string {
  const source = JSON.stringify(value, (_key, nested) => {
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return nested
    return Object.fromEntries(Object.entries(nested as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
  })
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}

/**
 * Adapts the frozen BBL V2 authority into the common runtime boundary.
 * It deliberately does not expose Secret, Motive, or player-facing content.
 */
export function bootstrapBblScenarioRuntime(input: BblRuntimeBootstrapInput): BblRuntimeBootstrapResult {
  const violations: BblRuntimeBootstrapViolation[] = []
  const uniqueViolations = (): readonly BblRuntimeBootstrapViolation[] => [...new Set(violations)]
  const pkg = input?.package
  const truth = input?.truth
  if (!pkg) violations.push('PACKAGE_MISSING')
  if (!truth) violations.push('TRUTH_MISSING')
  if (pkg && !validateAuthoritativeGamePackageV2(pkg).valid) violations.push('PACKAGE_INVALID')
  if (truth && !validateGameScenarioTruthV2(truth).valid) violations.push('TRUTH_INVALID')
  if (!pkg || !truth) return Object.freeze({ valid: false, violations: Object.freeze(uniqueViolations()) })
  if (input.gameId !== pkg.gameId || input.gameId !== truth.gameId) violations.push('GAME_MISMATCH')
  if (pkg.sourceKind !== 'BBL_SCENARIO' || truth.sourceKind !== 'BBL_SCENARIO') violations.push('SOURCE_MISMATCH')
  if (pkg.status !== 'READY_FOR_PUBLICATION') violations.push('PACKAGE_NOT_READY')
  if (truth.status !== 'LOCKED') violations.push('TRUTH_NOT_LOCKED')
  if (pkg.sourceLineage.sourceKind !== truth.sourceLineage.sourceKind
    || pkg.sourceLineage.sourceId !== truth.sourceLineage.sourceId
    || pkg.sourceLineage.sourceVersion !== truth.sourceLineage.sourceVersion
    || pkg.sourceLineage.sourceFingerprint !== truth.sourceLineage.sourceFingerprint) violations.push('LINEAGE_MISMATCH')
  const payload = pkg.sourcePayload.sourceKind === 'BBL_SCENARIO' ? pkg.sourcePayload : undefined
  const truthPayload = truth.payload.sourceKind === 'BBL_SCENARIO' ? truth.payload : undefined
  if (!payload || !truthPayload
    || truthPayload.scenarioCandidateFingerprint !== payload.scenarioCandidateFingerprint
    || truthPayload.investigationRuntimePlanRef !== pkg.investigationRuntimePlan.fingerprint
    || payload.scenarioTemplateId !== pkg.sourceLineage.sourceId
    || payload.scenarioTemplateVersion !== pkg.sourceLineage.sourceVersion
    || payload.scenarioInvestigationGraphRef !== pkg.investigationRuntimePlan.sourceFingerprint
    || payload.scenarioDistributionPlan.fingerprint !== pkg.distributionPlanRef
    || payload.scenarioReleasePlan.fingerprint !== pkg.releasePlanRef
    || payload.canonicalPlayerEvidenceCatalogRef.catalogFingerprint !== pkg.playerSafeCatalog.catalogFingerprint
    || payload.scenarioMissionBlueprintRef.blueprintFingerprint === '') violations.push('LINEAGE_MISMATCH')
  if (!['DRAFT', 'READY', 'CHECKIN_OPEN', 'LIVE', 'PAUSED'].includes(input.lifecycle)) violations.push('PACKAGE_INVALID')
  const phase = bblPhase(input.narrativePhase)
  if (phase === undefined) violations.push('PHASE_INVALID')
  if (!pkg.roleBindings || pkg.roleBindings.filter((binding) => binding.role === 'LIAR').length !== 1
    || pkg.roleBindings.filter((binding) => binding.role === 'ACCOMPLICE').length !== 1
    || pkg.roleBindings.filter((binding) => binding.role === 'SCAPEGOAT').length !== 1
    || pkg.roleBindings.filter((binding) => binding.role === 'INVESTIGATOR').length === 0
    || new Set(pkg.roleBindings.map((binding) => binding.playerId)).size !== pkg.roleBindings.length) violations.push('ROLE_BINDINGS_INVALID')
  const runtime = pkg.investigationRuntimePlan
  if (!runtime || runtime.gameId !== input.gameId || runtime.sourceKind !== 'BBL_SCENARIO' || runtime.distributionPlanRef !== pkg.distributionPlanRef || runtime.releasePlanRef !== pkg.releasePlanRef || runtime.immutable !== true) violations.push('RUNTIME_PLAN_INVALID')
  const distribution = payload?.scenarioDistributionPlan
  const audienceRefs = distribution?.assignments.map((entry) => entry.audience.audienceRef) ?? []
  if (!distribution || distribution.gameId !== input.gameId || distribution.immutable !== true || distribution.assignments.length === 0 || !audienceRefs.some((ref) => ref === 'SCENARIO_PATH_A') || !audienceRefs.some((ref) => ref === 'SCENARIO_PATH_B') || !['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE'].every((factId) => distribution.scapegoatAmbiguityFactRefs.some((ref) => ref.factId === factId))) violations.push('DISTRIBUTION_INVALID')
  const release = payload?.scenarioReleasePlan
  if (!release || release.gameId !== input.gameId || release.immutable !== true || release.graphFingerprint !== payload?.scenarioInvestigationGraphRef || release.distributionPlanFingerprint !== pkg.distributionPlanRef || release.earliestCompleteReconstructionPhase !== 'DELIBERATION' || release.completeReconstructionBeforeDeliberation) violations.push('RELEASE_PLAN_INVALID')
  const catalog = payload?.canonicalPlayerEvidenceCatalogRef
  if (!catalog || catalog.gameId !== input.gameId || catalog.sourceKind !== 'BBL_SCENARIO' || catalog.entryCount !== 10 || catalog.catalogFingerprint !== pkg.playerSafeCatalog.catalogFingerprint) violations.push('CATALOG_INVALID')
  const mission = payload?.scenarioMissionBlueprintRef
  if (!mission || mission.gameId !== input.gameId || !mission.blueprintFingerprint || mission.semanticMissionIds.length !== 15 || mission.missionSemantics.length !== 15 || new Set(mission.semanticMissionIds).size !== 15 || !mission.missionSemantics.every((entry) => entry.allowedPhase && entry.eligibleRoles.length > 0 && entry.targetType && entry.targetConstraint)) violations.push('MISSION_BLUEPRINT_INVALID')
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze(uniqueViolations()) })
  const resolvedPhase = phase as ScenarioInvestigationPhase | null
  const eligibleInformationUnitIds = resolvedPhase === null ? [] : [...(release!.cumulativeExposure.find((entry) => entry.throughPhase === resolvedPhase)?.exposedUnitIds ?? [])].sort()
  if (resolvedPhase !== null && !release!.cumulativeExposure.some((entry) => entry.throughPhase === resolvedPhase)) return Object.freeze({ valid: false, violations: Object.freeze(['RELEASE_PLAN_INVALID' as const]) })
  const knownUnitIds = new Set(runtime.informationUnits.map((unit) => unit.unitId))
  if (eligibleInformationUnitIds.some((unitId) => !knownUnitIds.has(unitId))) return Object.freeze({ valid: false, violations: Object.freeze(['UNRELEASED_REFERENCE' as const]) })
  const identity = { gameId: input.gameId, truthFingerprint: truth.truthFingerprint, narrativePhase: input.narrativePhase, releasePhase: resolvedPhase, scenarioTemplateId: payload!.scenarioTemplateId, scenarioTemplateVersion: payload!.scenarioTemplateVersion, roleBindings: [...pkg.roleBindings].sort((a, b) => a.playerId.localeCompare(b.playerId)), reconstructionTarget: truthPayload!.reconstruction.type, runtimePlanFingerprint: runtime.fingerprint, distributionPlanFingerprint: pkg.distributionPlanRef, releasePlanFingerprint: pkg.releasePlanRef, catalogFingerprint: catalog!.catalogFingerprint, missionBlueprintFingerprint: mission!.blueprintFingerprint, eligibleInformationUnitIds, runtimeSequence: 0 as const, policyVersion: 'bbl-scenario-runtime-v0.72' }
  const snapshot = Object.freeze({ ...identity, eligibleInformationUnitIds: Object.freeze(eligibleInformationUnitIds), roleBindings: Object.freeze(identity.roleBindings), fingerprint: `bbl-scenario-runtime:${bblDigest(identity)}`, immutable: true as const })
  return Object.freeze({ valid: true, snapshot })
}
