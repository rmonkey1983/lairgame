import type { InvestigationPair } from './brain.investigation-line'
import type { FragmentGraph, InvestigationFragment } from './brain.fragment-graph'
import type { ResilientEvidencePlan } from './brain.resilient-evidence'
import type { TableEvidenceDistribution } from './brain.table-evidence-distribution'

export const EVIDENCE_RELEASE_POLICY_VERSION = 'phased-evidence-release-v0.49'
export const EVIDENCE_RELEASE_PHASES = Object.freeze(['INVESTIGATION', 'DOUBT', 'FINAL_THEORY'] as const)
export type EvidenceReleasePhase = typeof EVIDENCE_RELEASE_PHASES[number]
export type EvidenceReleaseStatus = 'SAFE_PARTIAL_RELEASE' | 'DECISIVE_RELEASE_ALLOWED' | 'EARLY_SOLUTION_EXPOSURE' | 'INSUFFICIENT_FINAL_EVIDENCE' | 'INVALID_PLAN'
export type EvidenceReleaseFragmentCounts = Readonly<{ core: number; decoy: number; shared: number; hard: number; soft: number; noise: number }>
export type PhaseEvidenceRelease = Readonly<{ phase: EvidenceReleasePhase; fragmentRefs: readonly string[]; cumulativeFragmentRefs: readonly string[] }>
export type EvidencePhaseCoverage = Readonly<{
  phase: EvidenceReleasePhase
  newlyReleasedFragmentRefs: readonly string[]
  cumulativeFragmentRefs: readonly string[]
  availableCoreCount: number
  availableDecoyCount: number
  availableHardCount: number
  availableSoftCount: number
  availableNoiseCount: number
  completedDecisivePathIds: readonly string[]
  partialDecisivePathIds: readonly string[]
  status: EvidenceReleaseStatus
  counts: EvidenceReleaseFragmentCounts
}>
export type EvidenceReleasePlan = Readonly<{
  gameId: string
  distributionRef: string
  fragmentGraphRef: string
  resilientEvidencePlanRef: string
  releases: readonly PhaseEvidenceRelease[]
  phaseCoverage: readonly EvidencePhaseCoverage[]
  status: EvidenceReleaseStatus
  policyVersion: string
  fingerprint: string
  immutable: true
}>
export type EvidenceReleasePolicy = Readonly<{
  releases?: readonly Readonly<{ phase: EvidenceReleasePhase; fragmentRefs: readonly string[] }>[]
  policyVersion?: string
}>
export type EvidenceReleaseViolation =
  | 'INVALID_PAIR' | 'INVALID_FRAGMENT_GRAPH' | 'INVALID_RESILIENT_PLAN' | 'INVALID_DISTRIBUTION'
  | 'GAME_MISMATCH' | 'UNKNOWN_FRAGMENT' | 'DUPLICATE_FRAGMENT_RELEASE' | 'UNASSIGNED_FRAGMENT'
  | 'MISSING_PHASE' | 'INVALID_PHASE_ORDER' | 'EARLY_DECISIVE_PATH' | 'INSUFFICIENT_FINAL_EVIDENCE'
  | 'INVALID_RELEASE_FINGERPRINT' | 'UPSTREAM_MUTATED'
export type EvidenceReleaseResult = Readonly<
  | { valid: true; plan: EvidenceReleasePlan }
  | { valid: false; status: 'INVALID_PLAN' | 'EARLY_SOLUTION_EXPOSURE' | 'INSUFFICIENT_FINAL_EVIDENCE'; violations: readonly EvidenceReleaseViolation[]; phaseCoverage: readonly EvidencePhaseCoverage[] }
>

const stable = (v: unknown) => JSON.stringify(v)
function digest(value: unknown): string { const source = stable(value); let hash = 14695981039346656037n; for (let i = 0; i < source.length; i += 1) { hash ^= BigInt(source.charCodeAt(i)); hash = BigInt.asUintN(64, hash * 1099511628211n) }; return hash.toString(16).padStart(16, '0') }
const ref = (prefix: string, value: unknown) => `${prefix}:${digest(value)}`
const freeze = <T>(value: T): T => Object.freeze(value)

function fragmentCounts(fragments: readonly InvestigationFragment[]): EvidenceReleaseFragmentCounts {
  return freeze({ core: fragments.filter(f => f.line === 'CORE').length, decoy: fragments.filter(f => f.line === 'DECOY').length,
    shared: fragments.filter(f => f.line === 'SHARED').length, hard: fragments.filter(f => f.strength === 'HARD').length,
    soft: fragments.filter(f => f.strength === 'SOFT').length, noise: fragments.filter(f => f.strength === 'NOISE').length })
}
function coverageFor(phase: EvidenceReleasePhase, cumulative: readonly string[], graph: FragmentGraph, plan: ResilientEvidencePlan): EvidencePhaseCoverage {
  const available = new Set(cumulative); const fragments = graph.fragments.filter(f => available.has(f.fragmentId));
  const completed: string[] = []; const partial: string[] = []
  for (const path of plan.evidencePaths) { const count = path.fragmentIds.filter(id => available.has(id)).length; if (count === path.fragmentIds.length) completed.push(path.pathId); else if (count > 0) partial.push(path.pathId) }
  const counts = fragmentCounts(fragments)
  return freeze({ phase, newlyReleasedFragmentRefs: freeze([]), cumulativeFragmentRefs: freeze([...cumulative]), availableCoreCount: counts.core, availableDecoyCount: counts.decoy,
    availableHardCount: counts.hard, availableSoftCount: counts.soft, availableNoiseCount: counts.noise, completedDecisivePathIds: freeze(completed.sort()), partialDecisivePathIds: freeze(partial.sort()),
    status: phase === 'FINAL_THEORY' ? (completed.length ? 'DECISIVE_RELEASE_ALLOWED' : 'INSUFFICIENT_FINAL_EVIDENCE') : (completed.length ? 'EARLY_SOLUTION_EXPOSURE' : 'SAFE_PARTIAL_RELEASE'), counts })
}
function validUpstream(pair: InvestigationPair, graph: FragmentGraph, plan: ResilientEvidencePlan, distribution: TableEvidenceDistribution): EvidenceReleaseViolation[] {
  const violations: EvidenceReleaseViolation[] = []
  if (!pair?.immutable) violations.push('INVALID_PAIR')
  if (!graph?.immutable) violations.push('INVALID_FRAGMENT_GRAPH')
  if (!plan?.immutable || plan.resilienceAssessment.status !== 'RESILIENT') violations.push('INVALID_RESILIENT_PLAN')
  if (!distribution?.immutable || distribution.status !== 'PLAYABLE_DISTRIBUTION') violations.push('INVALID_DISTRIBUTION')
  if (pair?.gameId !== graph?.gameId || pair?.gameId !== plan?.gameId || pair?.gameId !== distribution?.gameId) violations.push('GAME_MISMATCH')
  if (plan?.fragmentGraphRef !== graph?.fingerprint || distribution?.resilientEvidencePlanRef !== plan?.fingerprint) violations.push('UPSTREAM_MUTATED')
  if (graph?.decisiveDimension !== pair?.decisiveDimension || plan?.decisiveDimension !== pair?.decisiveDimension) violations.push('UPSTREAM_MUTATED')
  const known = new Set(graph?.fragments.map(f => f.fragmentId) ?? [])
  if (distribution?.assignments.some(a => !known.has(a.fragmentId))) violations.push('UNKNOWN_FRAGMENT')
  return [...new Set(violations)]
}
function defaultReleases(graph: FragmentGraph, plan: ResilientEvidencePlan): readonly { phase: EvidenceReleasePhase; fragmentRefs: readonly string[] }[] {
  const pathIds = new Set(plan.evidencePaths.flatMap(p => p.fragmentIds));
  const decisive = graph.fragments.filter(f => pathIds.has(f.fragmentId));
  const held = new Set<string>();
  for (const path of plan.evidencePaths) { const candidate = [...path.fragmentIds].sort()[path.fragmentIds.length - 1]; if (candidate) held.add(candidate) }
  const investigation = graph.fragments.filter(f => !pathIds.has(f.fragmentId)).map(f => f.fragmentId)
  const doubt = decisive.filter(f => !held.has(f.fragmentId)).map(f => f.fragmentId)
  const final = [...held]
  return [{ phase: 'INVESTIGATION', fragmentRefs: investigation.sort() }, { phase: 'DOUBT', fragmentRefs: doubt.sort() }, { phase: 'FINAL_THEORY', fragmentRefs: final.sort() }]
}
function buildReleases(graph: FragmentGraph, plan: ResilientEvidencePlan, policy?: EvidenceReleasePolicy): { releases: PhaseEvidenceRelease[]; coverage: EvidencePhaseCoverage[]; violations: EvidenceReleaseViolation[] } {
  const raw = policy?.releases ?? defaultReleases(graph, plan); const violations: EvidenceReleaseViolation[] = []
  const byPhase = new Map<EvidenceReleasePhase, readonly string[]>(); const known = new Set(graph.fragments.map(f => f.fragmentId)); const assigned = new Set<string>();
  for (const release of raw) {
    if (byPhase.has(release.phase)) violations.push('INVALID_PHASE_ORDER')
    byPhase.set(release.phase, [...release.fragmentRefs].sort())
    for (const id of release.fragmentRefs) { if (!known.has(id)) violations.push('UNKNOWN_FRAGMENT'); if (assigned.has(id)) violations.push('DUPLICATE_FRAGMENT_RELEASE'); assigned.add(id) }
  }
  for (const phase of EVIDENCE_RELEASE_PHASES) if (!byPhase.has(phase)) violations.push('MISSING_PHASE')
  const distributionIds = new Set(graph.fragments.map(f => f.fragmentId))
  if ([...distributionIds].some(id => !assigned.has(id))) violations.push('UNASSIGNED_FRAGMENT')
  const releases: PhaseEvidenceRelease[] = []; let cumulative: string[] = []
  for (const phase of EVIDENCE_RELEASE_PHASES) { const newly = [...(byPhase.get(phase) ?? [])]; cumulative = [...new Set([...cumulative, ...newly])].sort(); releases.push(freeze({ phase, fragmentRefs: freeze(newly), cumulativeFragmentRefs: freeze([...cumulative]) })) }
  const coverage = releases.map((release) => { const c = coverageFor(release.phase, release.cumulativeFragmentRefs, graph, plan); return freeze({ ...c, newlyReleasedFragmentRefs: release.fragmentRefs }) })
  return { releases: freeze(releases), coverage: freeze(coverage), violations: [...new Set(violations)] }
}

export function createEvidenceReleasePlan(input: { pair: InvestigationPair; graph: FragmentGraph; plan: ResilientEvidencePlan; distribution: TableEvidenceDistribution; policy?: EvidenceReleasePolicy }): EvidenceReleaseResult {
  const upstream = validUpstream(input.pair, input.graph, input.plan, input.distribution)
  if (upstream.length) return freeze({ valid: false, status: 'INVALID_PLAN', violations: freeze(upstream), phaseCoverage: freeze([]) })
  const built = buildReleases(input.graph, input.plan, input.policy)
  if (built.violations.length) return freeze({ valid: false, status: 'INVALID_PLAN', violations: freeze(built.violations), phaseCoverage: built.coverage })
  const early = built.coverage.filter(c => c.phase !== 'FINAL_THEORY' && c.completedDecisivePathIds.length).length > 0
  const final = built.coverage.find(c => c.phase === 'FINAL_THEORY')!
  if (early) return freeze({ valid: false, status: 'EARLY_SOLUTION_EXPOSURE', violations: freeze(['EARLY_DECISIVE_PATH']), phaseCoverage: built.coverage })
  if (final.completedDecisivePathIds.length === 0) return freeze({ valid: false, status: 'INSUFFICIENT_FINAL_EVIDENCE', violations: freeze(['INSUFFICIENT_FINAL_EVIDENCE']), phaseCoverage: built.coverage })
  const identity = { gameId: input.pair.gameId, distributionRef: input.distribution.fingerprint, fragmentGraphRef: input.graph.fingerprint, resilientEvidencePlanRef: input.plan.fingerprint,
    releases: built.releases, phaseCoverage: built.coverage, policyVersion: input.policy?.policyVersion ?? EVIDENCE_RELEASE_POLICY_VERSION, status: final.status }
  const plan: EvidenceReleasePlan = freeze({ ...identity, fingerprint: ref('evidence-release-plan', identity), immutable: true })
  return freeze({ valid: true, plan })
}
export const createPhasedEvidenceReleasePlan = createEvidenceReleasePlan
export function validateEvidenceReleasePlan(input: { pair: InvestigationPair; graph: FragmentGraph; plan: ResilientEvidencePlan; distribution: TableEvidenceDistribution; releasePlan: EvidenceReleasePlan }): readonly EvidenceReleaseViolation[] {
  const result = createEvidenceReleasePlan({ ...input, policy: { releases: input.releasePlan.releases, policyVersion: input.releasePlan.policyVersion } })
  if (!result.valid) return result.violations
  return result.plan.fingerprint === input.releasePlan.fingerprint ? freeze([]) : freeze(['INVALID_RELEASE_FINGERPRINT'])
}
