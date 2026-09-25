import { createInvestigationPair, type InvestigationPair, type InvestigationOverlap } from './brain.investigation-line'

export const FRAGMENT_GRAPH_POLICY_VERSION = 'fragment-graph-v0.42'
export type InvestigationFragmentLine = 'CORE' | 'DECOY' | 'SHARED'
export type InvestigationFragmentStrength = 'HARD' | 'SOFT' | 'NOISE'
export type InvestigationFragmentSourceKind = 'TRUSTED_ATOM' | 'CONTROLLED_LIE_TRUTH' | 'CONTROLLED_LIE_FALSE' | 'OVERLAP_METADATA'

export type InvestigationFragmentSourceRef = Readonly<{
  kind: InvestigationFragmentSourceKind
  line: 'CORE' | 'DECOY' | 'SHARED'
  sourceId: string
  atomId: string | null
}>

export type InvestigationFragment = Readonly<{
  fragmentId: string
  line: InvestigationFragmentLine
  strength: InvestigationFragmentStrength
  sourceAtomRefs: readonly InvestigationFragmentSourceRef[]
  semanticDimensions: readonly string[]
  decisive: boolean
  fingerprint: string
}>

export type FragmentEvidencePath = Readonly<{
  pathId: string
  gameId: string
  fragmentIds: readonly string[]
  conclusion: 'CONTROLLED_LIE_CONTRADICTION'
  decisiveDimension: string
  fingerprint: string
}>

export type FragmentGraph = Readonly<{
  gameId: string
  investigationPairRef: string
  policyVersion: string
  fragments: readonly InvestigationFragment[]
  evidencePaths: readonly FragmentEvidencePath[]
  decisiveDimension: string
  fingerprint: string
  immutable: true
}>

export type FragmentGraphPolicy = Readonly<{
  noiseAtomRefs?: readonly Readonly<{ line: 'CORE' | 'DECOY'; atomId: string }>[]
}>

export type FragmentGraphViolation =
  | 'INVESTIGATION_PAIR_INVALID'
  | 'GAME_OWNERSHIP_MISMATCH'
  | 'INSUFFICIENT_TRUSTED_MATERIAL'
  | 'MISSING_CORE_REPRESENTATION'
  | 'MISSING_DECOY_REPRESENTATION'
  | 'HARD_FRAGMENT_COUNT_INVALID'
  | 'SOFT_FRAGMENT_COUNT_INVALID'
  | 'SINGLE_FRAGMENT_SOLUTION'
  | 'UNTRUSTED_FRAGMENT_SOURCE'
  | 'INVENTED_NOISE'
  | 'DECOY_CONTROLLED_LIE_FORBIDDEN'
  | 'EVIDENCE_PATH_TOO_SHORT'
  | 'EVIDENCE_PATH_INVALID'
  | 'FRAGMENT_GRAPH_INVALID'

export type FragmentGraphResult =
  | Readonly<{ valid: true; graph: FragmentGraph }>
  | Readonly<{ valid: false; violations: readonly FragmentGraphViolation[] }>

const stable = (value: unknown): string => JSON.stringify(value)
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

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

function freezeRef(ref: InvestigationFragmentSourceRef): InvestigationFragmentSourceRef { return Object.freeze({ ...ref }) }
function freezeFragment(fragment: InvestigationFragment): InvestigationFragment {
  return Object.freeze({ ...fragment, sourceAtomRefs: Object.freeze(fragment.sourceAtomRefs.map(freezeRef)), semanticDimensions: Object.freeze([...fragment.semanticDimensions]) })
}

function makeFragment(input: Omit<InvestigationFragment, 'fragmentId' | 'fingerprint'>): InvestigationFragment {
  const canonical = { line: input.line, strength: input.strength, sourceAtomRefs: input.sourceAtomRefs, semanticDimensions: input.semanticDimensions, decisive: input.decisive }
  const fingerprint = reference('investigation-fragment', canonical)
  return freezeFragment({ ...input, fragmentId: fingerprint, fingerprint })
}

function overlapForDimension(pair: InvestigationPair, dimension: string): InvestigationOverlap | undefined {
  return pair.overlaps.find((overlap) => overlap.dimension === dimension)
}

function trustedFactsByLine(pair: InvestigationPair, line: 'CORE' | 'DECOY') {
  return line === 'CORE' ? pair.coreLine.trustedFacts : pair.decoyLine.trustedFacts
}

function atomRef(pair: InvestigationPair, line: 'CORE' | 'DECOY', atomId: string): InvestigationFragmentSourceRef {
  const materialId = line === 'CORE' ? pair.coreLine.trustedMaterialId : pair.decoyLine.trustedMaterialId
  return Object.freeze({ kind: 'TRUSTED_ATOM', line, sourceId: reference(`${line.toLowerCase()}-trusted-material`, materialId), atomId })
}

function pairIsValid(pair: InvestigationPair): boolean {
  if (!pair || pair.immutable !== true || !nonEmpty(pair.gameId) || !nonEmpty(pair.fingerprint) || pair.id !== pair.fingerprint
    || pair.coreLine?.gameId !== pair.gameId || pair.decoyLine?.gameId !== pair.gameId) return false
  const rebuilt = createInvestigationPair({ coreLine: pair.coreLine, decoyLine: pair.decoyLine, decisiveDimension: pair.decisiveDimension })
  return rebuilt.valid && rebuilt.pair.fingerprint === pair.fingerprint && stable(rebuilt.pair.overlaps) === stable(pair.overlaps)
}

function buildFragments(pair: InvestigationPair, policy: FragmentGraphPolicy): { fragments: InvestigationFragment[]; violations: FragmentGraphViolation[] } {
  const fragments: InvestigationFragment[] = []
  const violations: FragmentGraphViolation[] = []
  const coreLie = pair.coreLine.controlledLie
  const decisiveDimension = pair.decisiveDimension
  const lieRef = reference('controlled-lie', coreLie.fingerprint)
  const truthRef: InvestigationFragmentSourceRef = Object.freeze({ kind: 'CONTROLLED_LIE_TRUTH', line: 'CORE', sourceId: lieRef, atomId: coreLie.truthAtom.atomId })
  const falseRef: InvestigationFragmentSourceRef = Object.freeze({ kind: 'CONTROLLED_LIE_FALSE', line: 'CORE', sourceId: lieRef, atomId: coreLie.falseAtom.atomId })
  fragments.push(makeFragment({ line: 'CORE', strength: 'HARD', sourceAtomRefs: [truthRef], semanticDimensions: [decisiveDimension], decisive: true }))
  fragments.push(makeFragment({ line: 'CORE', strength: 'HARD', sourceAtomRefs: [falseRef], semanticDimensions: [decisiveDimension], decisive: true }))

  const noiseRefs = policy.noiseAtomRefs ?? []
  const noiseKeys = new Set<string>()
  for (const ref of noiseRefs) {
    const found = trustedFactsByLine(pair, ref.line).find((fact) => fact.atomId === ref.atomId)
    const key = `${ref.line}:${ref.atomId}`
    if (!found || !nonEmpty(ref.atomId) || noiseKeys.has(key) || found.key === decisiveDimension || overlapForDimension(pair, found.key)) {
      violations.push('INVENTED_NOISE')
      continue
    }
    noiseKeys.add(key)
  }

  for (const overlap of pair.overlaps) {
    const coreFacts = pair.coreLine.trustedFacts.filter((fact) => fact.key === overlap.dimension)
    const decoyFacts = pair.decoyLine.trustedFacts.filter((fact) => fact.key === overlap.dimension)
    if (!coreFacts.length || !decoyFacts.length) { violations.push('UNTRUSTED_FRAGMENT_SOURCE'); continue }
    const refs = [...coreFacts.map((fact) => atomRef(pair, 'CORE', fact.atomId)), ...decoyFacts.map((fact) => atomRef(pair, 'DECOY', fact.atomId)),
      Object.freeze({ kind: 'OVERLAP_METADATA' as const, line: 'SHARED' as const, sourceId: `overlap:${overlap.dimension}`, atomId: null })]
    fragments.push(makeFragment({ line: 'SHARED', strength: 'SOFT', sourceAtomRefs: refs, semanticDimensions: [overlap.dimension], decisive: overlap.dimension === decisiveDimension }))
  }

  for (const line of ['CORE', 'DECOY'] as const) {
    for (const fact of trustedFactsByLine(pair, line)) {
      if (fact.key === decisiveDimension || overlapForDimension(pair, fact.key)) continue
      const refKey = `${line}:${fact.atomId}`
      fragments.push(makeFragment({ line, strength: noiseKeys.has(refKey) ? 'NOISE' : 'SOFT', sourceAtomRefs: [atomRef(pair, line, fact.atomId)],
        semanticDimensions: [fact.key], decisive: false }))
    }
  }
  return { fragments, violations }
}

function validateGraph(pair: InvestigationPair, graph: FragmentGraph): FragmentGraphViolation[] {
  const violations: FragmentGraphViolation[] = []
  if (graph.gameId !== pair.gameId || graph.fragments.some((fragment) => !fragment || !nonEmpty(fragment.fragmentId) || fragment.fingerprint !== fragment.fragmentId)) violations.push('GAME_OWNERSHIP_MISMATCH')
  if (graph.fragments.length < 5) violations.push('INSUFFICIENT_TRUSTED_MATERIAL')
  if (!graph.fragments.some((fragment) => fragment.line === 'CORE')) violations.push('MISSING_CORE_REPRESENTATION')
  if (!graph.fragments.some((fragment) => fragment.line === 'DECOY' || fragment.line === 'SHARED' && fragment.sourceAtomRefs.some((ref) => ref.line === 'DECOY'))) violations.push('MISSING_DECOY_REPRESENTATION')
  if (graph.fragments.filter((fragment) => fragment.strength === 'HARD').length < 2) violations.push('HARD_FRAGMENT_COUNT_INVALID')
  if (graph.fragments.filter((fragment) => fragment.strength === 'SOFT').length < 2) violations.push('SOFT_FRAGMENT_COUNT_INVALID')
  for (const fragment of graph.fragments) {
    const kinds = new Set(fragment.sourceAtomRefs.map((ref) => ref.kind))
    if (kinds.has('CONTROLLED_LIE_TRUTH') && kinds.has('CONTROLLED_LIE_FALSE')) violations.push('SINGLE_FRAGMENT_SOLUTION')
    if (fragment.line === 'DECOY' && [...kinds].some((kind) => kind === 'CONTROLLED_LIE_TRUTH' || kind === 'CONTROLLED_LIE_FALSE')) violations.push('DECOY_CONTROLLED_LIE_FORBIDDEN')
    for (const ref of fragment.sourceAtomRefs) {
      const valid = ref.kind === 'TRUSTED_ATOM'
        ? (ref.line === 'CORE' || ref.line === 'DECOY')
          && ref.sourceId === reference(`${ref.line.toLowerCase()}-trusted-material`, ref.line === 'CORE' ? pair.coreLine.trustedMaterialId : pair.decoyLine.trustedMaterialId)
          && trustedFactsByLine(pair, ref.line).some((fact) => fact.atomId === ref.atomId)
        : ref.kind === 'OVERLAP_METADATA'
          ? ref.line === 'SHARED' && pair.overlaps.some((overlap) => ref.sourceId === `overlap:${overlap.dimension}`)
          : ref.line === 'CORE' && ref.sourceId === reference('controlled-lie', pair.coreLine.controlledLie.fingerprint) && (ref.kind === 'CONTROLLED_LIE_TRUTH' ? ref.atomId === pair.coreLine.controlledLie.truthAtom.atomId : ref.atomId === pair.coreLine.controlledLie.falseAtom.atomId)
      if (!valid) violations.push('UNTRUSTED_FRAGMENT_SOURCE')
    }
  }
  if (!graph.evidencePaths.length) violations.push('EVIDENCE_PATH_INVALID')
  for (const path of graph.evidencePaths) {
    if (path.fragmentIds.length < 2) violations.push('EVIDENCE_PATH_TOO_SHORT')
    if (path.gameId !== pair.gameId || path.decisiveDimension !== pair.decisiveDimension || path.conclusion !== 'CONTROLLED_LIE_CONTRADICTION'
      || path.fragmentIds.some((id) => !graph.fragments.some((fragment) => fragment.fragmentId === id))) violations.push('EVIDENCE_PATH_INVALID')
  }
  return [...new Set(violations)]
}

/** Builds a bounded, deterministic evidence graph from a valid v0.41 pair. */
export function createFragmentGraph(pair: InvestigationPair, policy: FragmentGraphPolicy = {}): FragmentGraphResult {
  if (!pairIsValid(pair)) return Object.freeze({ valid: false, violations: Object.freeze(['INVESTIGATION_PAIR_INVALID'] as FragmentGraphViolation[]) })
  if (pair.coreLine.gameId !== pair.decoyLine.gameId || pair.gameId !== pair.coreLine.gameId) return Object.freeze({ valid: false, violations: Object.freeze(['GAME_OWNERSHIP_MISMATCH'] as FragmentGraphViolation[]) })
  const noiseAtomRefs = [...(policy.noiseAtomRefs ?? [])].sort((left, right) => `${left.line}:${left.atomId}`.localeCompare(`${right.line}:${right.atomId}`))
  const canonicalPolicy = { noiseAtomRefs }
  const built = buildFragments(pair, canonicalPolicy)
  const hardFragments = built.fragments.filter((fragment) => fragment.strength === 'HARD')
  const pathFingerprint = reference('fragment-evidence-path', { gameId: pair.gameId, fragmentIds: hardFragments.map((fragment) => fragment.fragmentId), decisiveDimension: pair.decisiveDimension })
  const path: FragmentEvidencePath = Object.freeze({ pathId: pathFingerprint, gameId: pair.gameId, fragmentIds: Object.freeze(hardFragments.map((fragment) => fragment.fragmentId)),
    conclusion: 'CONTROLLED_LIE_CONTRADICTION', decisiveDimension: pair.decisiveDimension, fingerprint: pathFingerprint })
  const investigationPairRef = reference('investigation-pair', pair.fingerprint)
  const identity = { gameId: pair.gameId, investigationPairRef, policyVersion: FRAGMENT_GRAPH_POLICY_VERSION,
    policy: canonicalPolicy, fragments: built.fragments, evidencePaths: [path], decisiveDimension: pair.decisiveDimension }
  const fingerprint = reference('fragment-graph', identity)
  const graph: FragmentGraph = Object.freeze({ gameId: pair.gameId, investigationPairRef, policyVersion: FRAGMENT_GRAPH_POLICY_VERSION,
    fragments: Object.freeze(built.fragments), evidencePaths: Object.freeze([path]), decisiveDimension: pair.decisiveDimension, fingerprint, immutable: true })
  const violations = [...built.violations, ...validateGraph(pair, graph)]
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })
  return Object.freeze({ valid: true, graph })
}

/** Re-checks graph invariants against its source pair, including the multi-fragment rule. */
export function validateFragmentGraph(pair: InvestigationPair, graph: FragmentGraph): readonly FragmentGraphViolation[] {
  if (!pairIsValid(pair)) return Object.freeze(['INVESTIGATION_PAIR_INVALID'])
  return Object.freeze(validateGraph(pair, graph))
}
