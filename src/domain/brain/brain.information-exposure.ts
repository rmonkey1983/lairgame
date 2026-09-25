import { validateFragmentGraph, type FragmentGraph } from './brain.fragment-graph'
import { createResilientEvidencePlan, type ResilientEvidencePathInput, type ResilientEvidencePlan } from './brain.resilient-evidence'
import type { InvestigationPair } from './brain.investigation-line'
import type { GamePhase } from './brain.types'

export const INFORMATION_EXPOSURE_POLICY_VERSION = 'information-exposure-v0.48A'
export type InformationExposureStatus = 'SAFE_TO_RELEASE' | 'EARLY_SOLUTION_EXPOSURE' | 'INVALID_INPUT'
export type InformationExposureCause = 'ALREADY_EXPOSED' | 'WOULD_CAUSE_EXPOSURE' | 'REMAINS_PARTIAL'
export type InformationExposureAssessment = Readonly<{
  gameId: string
  phase: GamePhase
  currentAccessibleFragmentRefs: readonly string[]
  proposedFragmentRefs: readonly string[]
  prospectiveFragmentRefs: readonly string[]
  completedEvidencePathRefs: readonly string[]
  status: InformationExposureStatus
  cause: InformationExposureCause
  fingerprint: string
  immutable: true
}>
export type InformationExposurePolicy = Readonly<{ version: string; allowedFullReachabilityPhase: Extract<GamePhase, 'FINAL_THEORY'> }>
export const DEFAULT_INFORMATION_EXPOSURE_POLICY: InformationExposurePolicy = Object.freeze({ version: INFORMATION_EXPOSURE_POLICY_VERSION, allowedFullReachabilityPhase: 'FINAL_THEORY' })
export type InformationExposureViolation = 'GAME_ID_REQUIRED' | 'INVALID_PHASE' | 'GAME_MISMATCH' | 'INVALID_EVIDENCE_STATE' | 'UNKNOWN_FRAGMENT' | 'DUPLICATE_FRAGMENT_REFERENCE' | 'UNKNOWN_EVIDENCE_PATH' | 'POLICY_INVALID'
export type InformationExposureInput = Readonly<{
  gameId: string
  phase: GamePhase
  pair: InvestigationPair
  graph: FragmentGraph
  plan: ResilientEvidencePlan
  currentAccessibleFragmentRefs: readonly string[]
  proposedFragmentRefs: readonly string[]
  policy?: InformationExposurePolicy
}>
export type InformationExposureResult = Readonly<{ valid: true; assessment: InformationExposureAssessment }> | Readonly<{ valid: false; violations: readonly InformationExposureViolation[] }>
const stable = (value: unknown): string => JSON.stringify(value)
function digest(value: unknown): string { const source = stable(value); let hash = 14695981039346656037n; for (let i = 0; i < source.length; i += 1) { hash ^= BigInt(source.charCodeAt(i)); hash = BigInt.asUintN(64, hash * 1099511628211n) } return hash.toString(16).padStart(16, '0') }
const ref = (prefix: string, value: unknown) => `${prefix}:${digest(value)}`
const phases: readonly GamePhase[] = ['INVESTIGATION', 'DOUBT', 'FINAL_THEORY']
function canonicalPlan(pair: InvestigationPair, graph: FragmentGraph, plan: ResilientEvidencePlan): boolean {
  if (!plan?.immutable || plan.gameId !== pair.gameId || plan.fragmentGraphRef !== graph.fingerprint) return false
  const paths: ResilientEvidencePathInput[] = plan.evidencePaths.map((path) => ({ gameId: path.gameId, decisiveDimension: path.decisiveDimension, fragmentIds: path.fragmentIds }))
  const rebuilt = createResilientEvidencePlan(pair, graph, { evidencePaths: paths })
  return rebuilt.valid && stable(rebuilt.plan) === stable(plan)
}
/** Assesses cumulative structural exposure using only the caller's current access snapshot. */
export function assessInformationExposure(input: InformationExposureInput): InformationExposureResult {
  const policy = input.policy ?? DEFAULT_INFORMATION_EXPOSURE_POLICY
  const violations: InformationExposureViolation[] = []
  if (!input.gameId?.trim()) violations.push('GAME_ID_REQUIRED')
  if (!phases.includes(input.phase)) violations.push('INVALID_PHASE')
  if (!policy.version?.trim() || policy.allowedFullReachabilityPhase !== 'FINAL_THEORY') violations.push('POLICY_INVALID')
  if (input.pair?.gameId !== input.gameId || input.graph?.gameId !== input.gameId || input.plan?.gameId !== input.gameId) violations.push('GAME_MISMATCH')
  if (!input.pair?.immutable || !input.graph?.immutable || !canonicalPlan(input.pair, input.graph, input.plan) || validateFragmentGraph(input.pair, input.graph).length > 0) violations.push('INVALID_EVIDENCE_STATE')
  const known = new Set(input.graph?.fragments.map((fragment) => fragment.fragmentId) ?? [])
  const current = [...(input.currentAccessibleFragmentRefs ?? [])], proposed = [...(input.proposedFragmentRefs ?? [])]
  if (new Set(current).size !== current.length || new Set(proposed).size !== proposed.length) violations.push('DUPLICATE_FRAGMENT_REFERENCE')
  if (current.some((id) => !known.has(id)) || proposed.some((id) => !known.has(id))) violations.push('UNKNOWN_FRAGMENT')
  const pathIds = new Set(input.plan?.evidencePaths.map((path) => path.pathId) ?? [])
  const prospective = [...new Set([...current, ...proposed])].sort()
  const completedCurrent = input.plan?.evidencePaths.filter((path) => path.fragmentIds.every((id) => current.includes(id))) ?? []
  const completedProspective = input.plan?.evidencePaths.filter((path) => path.fragmentIds.every((id) => prospective.includes(id))) ?? []
  if (input.plan && completedProspective.some((path) => !pathIds.has(path.pathId))) violations.push('UNKNOWN_EVIDENCE_PATH')
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })
  const currentIds = completedCurrent.map((path) => path.pathId).sort(), prospectiveIds = completedProspective.map((path) => path.pathId).sort()
  const newlyCompleted = prospectiveIds.filter((id) => !currentIds.includes(id))
  const already = currentIds.length > 0
  const caused = newlyCompleted.length > 0
  const allowed = input.phase === policy.allowedFullReachabilityPhase
  const status: InformationExposureStatus = !allowed && caused ? 'EARLY_SOLUTION_EXPOSURE' : 'SAFE_TO_RELEASE'
  const cause: InformationExposureCause = already ? 'ALREADY_EXPOSED' : caused ? 'WOULD_CAUSE_EXPOSURE' : 'REMAINS_PARTIAL'
  const identity = { gameId: input.gameId, phase: input.phase, currentAccessibleFragmentRefs: [...current].sort(), proposedFragmentRefs: [...proposed].sort(), prospectiveFragmentRefs: prospective, completedEvidencePathRefs: prospectiveIds, status, cause, policyVersion: policy.version }
  return Object.freeze({ valid: true, assessment: Object.freeze({ ...identity, fingerprint: ref('information-exposure-assessment', identity), immutable: true }) })
}
