import type { FragmentGraph, InvestigationFragment } from './brain.fragment-graph'
import type { ResilientEvidencePlan } from './brain.resilient-evidence'
import type { TableEvidenceDistribution } from './brain.table-evidence-distribution'

export type PartialCrossTableEvidenceSelection = Readonly<{
  fragmentRefs: readonly string[]
  evidencePathRefs: readonly string[]
  semanticDimensions: readonly string[]
  tableRefs: readonly string[]
}>

const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0

function exposesBothLieSides(fragments: readonly InvestigationFragment[]): boolean {
  const refs = fragments.flatMap((fragment) => fragment.sourceAtomRefs)
  return refs.some((item) => item.kind === 'CONTROLLED_LIE_TRUTH') && refs.some((item) => item.kind === 'CONTROLLED_LIE_FALSE')
}

/**
 * Selects one deterministic cross-table connection from existing, assigned evidence.
 * The selection must touch a resilient path and may include no more than one decisive fragment.
 */
export function selectPartialCrossTableEvidence(input: {
  gameId: string
  graph: FragmentGraph
  plan: ResilientEvidencePlan
  distribution: TableEvidenceDistribution
}): PartialCrossTableEvidenceSelection | undefined {
  if (input.graph.gameId !== input.gameId || input.plan.gameId !== input.gameId || input.distribution.gameId !== input.gameId
    || input.plan.fragmentGraphRef !== input.graph.fingerprint || input.plan.resilienceAssessment.status !== 'RESILIENT'
    || input.plan.resilienceAssessment.criticalFragmentIds.length > 0 || input.distribution.status !== 'PLAYABLE_DISTRIBUTION'
    || input.distribution.resilientEvidencePlanRef !== input.plan.fingerprint) return undefined

  const assigned = new Map(input.distribution.assignments.map((assignment) => [assignment.fragmentId, assignment.tableId]))
  const pathsByFragment = new Map<string, string[]>()
  for (const path of input.plan.evidencePaths) for (const fragmentId of path.fragmentIds) {
    pathsByFragment.set(fragmentId, [...(pathsByFragment.get(fragmentId) ?? []), path.pathId])
  }
  const fragments = input.graph.fragments.filter((fragment) => fragment.strength !== 'NOISE')
    .sort((left, right) => compareText(left.fragmentId, right.fragmentId))
  const options: { fragments: [InvestigationFragment, InvestigationFragment]; tables: [string, string]; pathRefs: readonly string[] }[] = []
  for (let left = 0; left < fragments.length; left += 1) for (let right = left + 1; right < fragments.length; right += 1) {
    const leftFragment = fragments[left], rightFragment = fragments[right]
    const leftTable = assigned.get(leftFragment.fragmentId), rightTable = assigned.get(rightFragment.fragmentId)
    const pathRefs = [...new Set([...(pathsByFragment.get(leftFragment.fragmentId) ?? []), ...(pathsByFragment.get(rightFragment.fragmentId) ?? [])])].sort()
    if (!leftTable || !rightTable || leftTable === rightTable || pathRefs.length === 0
      || Number(leftFragment.decisive) + Number(rightFragment.decisive) > 1
      || exposesBothLieSides([leftFragment, rightFragment])) continue
    options.push({ fragments: [leftFragment, rightFragment], tables: [leftTable, rightTable], pathRefs })
  }
  options.sort((left, right) => compareText(left.fragments.map((fragment) => fragment.fragmentId).join('|'),
    right.fragments.map((fragment) => fragment.fragmentId).join('|')) || compareText(left.tables.join('|'), right.tables.join('|')))
  const selected = options[0]
  if (!selected) return undefined
  return Object.freeze({
    fragmentRefs: Object.freeze(selected.fragments.map((fragment) => fragment.fragmentId)),
    evidencePathRefs: Object.freeze([...selected.pathRefs]),
    semanticDimensions: Object.freeze([...new Set(selected.fragments.flatMap((fragment) => fragment.semanticDimensions))].sort()),
    tableRefs: Object.freeze([...new Set(selected.tables)].sort()),
  })
}
