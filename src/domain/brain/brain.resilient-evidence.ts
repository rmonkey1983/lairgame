import { createFragmentGraph, validateFragmentGraph, type FragmentEvidencePath, type FragmentGraph, type InvestigationFragment, type InvestigationFragmentSourceRef } from './brain.fragment-graph'
import type { InvestigationPair } from './brain.investigation-line'

export const RESILIENT_EVIDENCE_POLICY_VERSION = 'resilient-evidence-v0.43'

export type EvidencePathStructure = Readonly<{
  fragmentCount: number
  hardCount: number
  softCount: number
  noiseCount: number
}>

export type ResilientEvidencePath = Readonly<FragmentEvidencePath & {
  structure: EvidencePathStructure
}>

export type ResilienceStatus = 'RESILIENT' | 'INSUFFICIENT_REDUNDANCY' | 'SINGLE_POINT_OF_FAILURE' | 'INVALID_GRAPH'

export type ResilienceAssessment = Readonly<{
  status: ResilienceStatus
  criticalFragmentIds: readonly string[]
  pathCount: number
}>

export type ResilientEvidencePlan = Readonly<{
  gameId: string
  fragmentGraphRef: string
  decisiveDimension: string
  evidencePaths: readonly ResilientEvidencePath[]
  resilienceAssessment: ResilienceAssessment
  policyVersion: string
  fingerprint: string
  immutable: true
}>

export type ResilientEvidencePathInput = Readonly<{
  gameId: string
  fragmentIds: readonly string[]
  decisiveDimension: string
}>

export type ResilientEvidencePolicy = Readonly<{
  /** Optional explicit candidate routes. By default, routes are derived from decisive graph fragments. */
  evidencePaths?: readonly ResilientEvidencePathInput[]
}>

export type ResilientEvidenceViolation =
  | 'INVESTIGATION_PAIR_INVALID'
  | 'INVALID_GRAPH'
  | 'INSUFFICIENT_DECISIVE_PATHS'
  | 'IDENTICAL_PATHS'
  | 'PATHS_NOT_INDEPENDENT'
  | 'PATH_TOO_SHORT'
  | 'UNKNOWN_FRAGMENT'
  | 'GAME_MISMATCH'
  | 'DECISIVE_DIMENSION_MISMATCH'
  | 'PATH_DOES_NOT_EXPOSE_CONTROLLED_LIE'
  | 'DUPLICATE_FRAGMENT_EVIDENCE'
  | 'SINGLE_POINT_OF_FAILURE'

export type ResilientEvidenceResult =
  | Readonly<{ valid: true; plan: ResilientEvidencePlan }>
  | Readonly<{ valid: false; status: Exclude<ResilienceStatus, 'RESILIENT'>; violations: readonly ResilientEvidenceViolation[]; resilienceAssessment: ResilienceAssessment }>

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

function isCanonicalGraph(pair: InvestigationPair, graph: FragmentGraph): boolean {
  if (!graph || graph.immutable !== true) return false
  if (new Set(graph.fragments.map((fragment) => fragment.fragmentId)).size !== graph.fragments.length) return false
  const violations = validateFragmentGraph(pair, graph)
  if (violations.length > 0) return false
  const noiseAtomRefs = graph.fragments
    .filter((fragment) => fragment.strength === 'NOISE')
    .flatMap((fragment) => fragment.sourceAtomRefs
      .filter((ref) => ref.kind === 'TRUSTED_ATOM')
      .map((ref) => ({ line: ref.line as 'CORE' | 'DECOY', atomId: ref.atomId as string })))
  const rebuilt = createFragmentGraph(pair, { noiseAtomRefs })
  return rebuilt.valid && stable(rebuilt.graph) === stable(graph)
}

function fragmentById(graph: FragmentGraph, id: string): InvestigationFragment | undefined {
  return graph.fragments.find((fragment) => fragment.fragmentId === id)
}

function refsFor(path: ResilientEvidencePathInput, graph: FragmentGraph): { fragments: InvestigationFragment[]; violations: ResilientEvidenceViolation[] } {
  const violations: ResilientEvidenceViolation[] = []
  if (path.gameId !== graph.gameId) violations.push('GAME_MISMATCH')
  if (path.decisiveDimension !== graph.decisiveDimension) violations.push('DECISIVE_DIMENSION_MISMATCH')
  if (!Array.isArray(path.fragmentIds) || path.fragmentIds.length < 2) violations.push('PATH_TOO_SHORT')
  if (new Set(path.fragmentIds).size !== path.fragmentIds.length) violations.push('DUPLICATE_FRAGMENT_EVIDENCE')
  const fragments = (path.fragmentIds ?? []).map((id) => fragmentById(graph, id))
  if (fragments.some((fragment) => !fragment)) violations.push('UNKNOWN_FRAGMENT')
  return { fragments: fragments.filter((fragment): fragment is InvestigationFragment => fragment !== undefined), violations }
}

function referenceFact(pair: InvestigationPair, ref: InvestigationFragmentSourceRef) {
  if (ref.kind === 'CONTROLLED_LIE_TRUTH') return pair.coreLine.controlledLie.truthAtom
  if (ref.kind === 'CONTROLLED_LIE_FALSE') return pair.coreLine.controlledLie.falseAtom
  if (ref.kind !== 'TRUSTED_ATOM') return undefined
  const line = ref.line === 'CORE' ? pair.coreLine : ref.line === 'DECOY' ? pair.decoyLine : undefined
  return line?.trustedFacts.find((fact) => fact.atomId === ref.atomId)
}

function pathExposesControlledLie(pair: InvestigationPair, fragments: readonly InvestigationFragment[]): boolean {
  const dimension = pair.decisiveDimension
  const lieRefs = fragments.flatMap((fragment) => fragment.sourceAtomRefs)
    .filter((ref) => ref.kind === 'CONTROLLED_LIE_TRUTH' || ref.kind === 'CONTROLLED_LIE_FALSE')
  const hasControlledLieEvidence = lieRefs.length > 0
  const trustedCounterEvidence = fragments.flatMap((fragment) => fragment.sourceAtomRefs)
    .filter((ref) => ref.kind === 'TRUSTED_ATOM')
    .map((ref) => referenceFact(pair, ref))
    .some((fact) => fact !== undefined && fact.key === dimension && fact.value !== pair.coreLine.controlledLie.falseAtom.value)
  const includesBothLieVersions = lieRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_TRUTH')
    && lieRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_FALSE')
  return includesBothLieVersions || hasControlledLieEvidence && trustedCounterEvidence
}

function validatePath(pair: InvestigationPair, graph: FragmentGraph, path: ResilientEvidencePathInput): { fragments: InvestigationFragment[]; violations: ResilientEvidenceViolation[] } {
  const resolved = refsFor(path, graph)
  const violations = [...resolved.violations]
  const decisiveFragments = resolved.fragments.filter((fragment) => fragment.decisive && fragment.semanticDimensions.includes(pair.decisiveDimension))
  if (!pathExposesControlledLie(pair, decisiveFragments)) violations.push('PATH_DOES_NOT_EXPOSE_CONTROLLED_LIE')
  if (decisiveFragments.length !== resolved.fragments.length) violations.push('DECISIVE_DIMENSION_MISMATCH')
  if (resolved.fragments.some((fragment) => fragment.line === 'DECOY'
    && fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_FALSE' || ref.kind === 'CONTROLLED_LIE_TRUTH'))) {
    violations.push('PATH_DOES_NOT_EXPOSE_CONTROLLED_LIE')
  }
  return { fragments: resolved.fragments, violations }
}

function pathInput(fragments: readonly InvestigationFragment[], graph: FragmentGraph): ResilientEvidencePathInput {
  return { gameId: graph.gameId, decisiveDimension: graph.decisiveDimension,
    fragmentIds: Object.freeze(fragments.map((fragment) => fragment.fragmentId).sort()) }
}

function deriveRoutes(pair: InvestigationPair, graph: FragmentGraph): readonly ResilientEvidencePathInput[] {
  const decisive = graph.fragments
    .filter((fragment) => fragment.decisive && fragment.semanticDimensions.includes(pair.decisiveDimension))
    .slice()
    .sort((left, right) => left.fragmentId.localeCompare(right.fragmentId))
  const routes: ResilientEvidencePathInput[] = []
  for (let left = 0; left < decisive.length; left += 1) {
    for (let right = left + 1; right < decisive.length; right += 1) {
      const candidate = pathInput([decisive[left], decisive[right]], graph)
      if (validatePath(pair, graph, candidate).violations.length === 0) routes.push(candidate)
    }
  }
  return routes
}

function createPath(input: ResilientEvidencePathInput, fragments: readonly InvestigationFragment[]): ResilientEvidencePath {
  const fragmentIds = Object.freeze([...input.fragmentIds].sort())
  const canonical = { gameId: input.gameId, decisiveDimension: input.decisiveDimension, fragmentIds,
    conclusion: 'CONTROLLED_LIE_CONTRADICTION' as const }
  const fingerprint = reference('resilient-evidence-path', canonical)
  const structure: EvidencePathStructure = Object.freeze({ fragmentCount: fragments.length,
    hardCount: fragments.filter((fragment) => fragment.strength === 'HARD').length,
    softCount: fragments.filter((fragment) => fragment.strength === 'SOFT').length,
    noiseCount: fragments.filter((fragment) => fragment.strength === 'NOISE').length })
  return Object.freeze({ pathId: fingerprint, ...canonical, fingerprint, structure })
}

function failed(
  status: Exclude<ResilienceStatus, 'RESILIENT'>,
  violations: ResilientEvidenceViolation[],
  criticalFragmentIds: readonly string[] = [],
  pathCount = 0,
): ResilientEvidenceResult {
  const resilienceAssessment: ResilienceAssessment = Object.freeze({ status,
    criticalFragmentIds: Object.freeze([...criticalFragmentIds].sort()), pathCount })
  return Object.freeze({ valid: false, status, violations: Object.freeze([...new Set(violations)]), resilienceAssessment })
}

/** Derives or validates alternate decisive routes using only existing graph fragments. */
export function createResilientEvidencePlan(
  pair: InvestigationPair,
  graph: FragmentGraph,
  policy: ResilientEvidencePolicy = {},
): ResilientEvidenceResult {
  if (!pair || pair.immutable !== true) return failed('INVALID_GRAPH', ['INVESTIGATION_PAIR_INVALID'])
  if (!isCanonicalGraph(pair, graph)) return failed('INVALID_GRAPH', ['INVALID_GRAPH'])

  const inputs = policy.evidencePaths ?? deriveRoutes(pair, graph)
  const violations: ResilientEvidenceViolation[] = []
  const routeKeys = new Set<string>()
  const paths: ResilientEvidencePath[] = []
  const pathInputs: ResilientEvidencePathInput[] = []
  for (const input of inputs) {
    const key = [...(input.fragmentIds ?? [])].sort().join('|')
    if (routeKeys.has(key)) violations.push('IDENTICAL_PATHS')
    routeKeys.add(key)
    pathInputs.push(input)
    const resolved = validatePath(pair, graph, input)
    violations.push(...resolved.violations)
    if (resolved.violations.length === 0) paths.push(createPath(input, resolved.fragments))
  }
  for (let leftIndex = 0; leftIndex < pathInputs.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < pathInputs.length; rightIndex += 1) {
      const left = new Set(pathInputs[leftIndex].fragmentIds)
      const right = new Set(pathInputs[rightIndex].fragmentIds)
      const identical = left.size === right.size && [...left].every((id) => right.has(id))
      if (!identical && (![...left].some((id) => !right.has(id)) || ![...right].some((id) => !left.has(id)))) {
        violations.push('PATHS_NOT_INDEPENDENT')
      }
    }
  }
  if (violations.length > 0) return failed('INVALID_GRAPH', violations)
  const criticalFragmentIds = paths.length === 0 ? [] : graph.fragments.map((fragment) => fragment.fragmentId)
    .filter((id) => paths.every((path) => path.fragmentIds.includes(id)))
    .sort()
  if (criticalFragmentIds.length > 0) return failed('SINGLE_POINT_OF_FAILURE', ['SINGLE_POINT_OF_FAILURE'], criticalFragmentIds, paths.length)
  if (paths.length < 2) return failed('INSUFFICIENT_REDUNDANCY', ['INSUFFICIENT_DECISIVE_PATHS'], [], paths.length)

  const canonicalPaths = Object.freeze(paths)
  const resilienceAssessment: ResilienceAssessment = Object.freeze({ status: 'RESILIENT',
    criticalFragmentIds: Object.freeze(criticalFragmentIds), pathCount: canonicalPaths.length })
  const fragmentGraphRef = graph.fingerprint
  const identity = { gameId: pair.gameId, fragmentGraphRef, decisiveDimension: pair.decisiveDimension,
    policyVersion: RESILIENT_EVIDENCE_POLICY_VERSION, evidencePaths: canonicalPaths, resilienceAssessment }
  const plan: ResilientEvidencePlan = Object.freeze({ ...identity, evidencePaths: canonicalPaths, resilienceAssessment,
    fingerprint: reference('resilient-evidence-plan', identity), immutable: true })
  return Object.freeze({ valid: true, plan })
}
