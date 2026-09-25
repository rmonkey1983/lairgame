import type { InvestigationPair } from './brain.investigation-line'
import type { InvestigationFragment, InvestigationFragmentSourceRef } from './brain.fragment-graph'
import { createFragmentGraph, validateFragmentGraph, type FragmentGraph } from './brain.fragment-graph'

export const CANONICAL_PLAYER_EVIDENCE_CATALOG_VERSION = 'canonical-player-evidence-catalog-v0.59a.1'

export type CanonicalPlayerEvidenceEntry = Readonly<{
  evidenceId: string
  text: string
  sourceFingerprint: string
  contentFingerprint: string
}>

export type CanonicalPlayerEvidenceCatalog = Readonly<{
  gameId: string
  contentVersion: string
  fragmentGraphFingerprint: string
  entries: readonly CanonicalPlayerEvidenceEntry[]
  catalogFingerprint: string
  immutable: true
}>

export type CanonicalPlayerEvidenceCatalogViolation =
  | 'GAME_ID_REQUIRED'
  | 'GRAPH_INVALID'
  | 'PAIR_GAME_MISMATCH'
  | 'GRAPH_GAME_MISMATCH'
  | 'SOURCE_UNAVAILABLE'
  | 'UNSAFE_TEXT'
  | 'EMPTY_CATALOG'
  | 'UPSTREAM_MUTATED'

export type CanonicalPlayerEvidenceCatalogResult = Readonly<
  | { valid: true; catalog: CanonicalPlayerEvidenceCatalog }
  | { valid: false; violations: readonly CanonicalPlayerEvidenceCatalogViolation[] }
>

type CanonicalAtom = Readonly<{ atomId: string; key: string; value: string | number | boolean }>

const stable = (value: unknown): string => JSON.stringify(value)
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const freeze = <T>(value: T): T => Object.freeze(value)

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

// These are implementation/provenance names, never Player-facing prose.
const unsafe = /(?:\b(?:CORE|DECOY|SHARED|HARD|SOFT|NOISE|provider|story|TruthSeed)\b|decisiveDimension|controlledLie|liarPlayerId|accomplicePlayerId|truthFingerprint|packageFingerprint|fragmentGraphRef|distributionRef|releasePlanRef|sourceAtomRefs|safety|brain|metadata)/i

const playerLabels: Readonly<Record<string, string>> = Object.freeze({ city: 'Città', occupation: 'Occupazione', trade: 'Mestiere', hobby: 'Hobby' })
const playerValues: Readonly<Record<string, string>> = Object.freeze({ baker: 'fornaio', carpenter: 'falegname', chess: 'scacchi', Rome: 'Roma', Milan: 'Milano', Paris: 'Parigi' })

function playerLabel(key: string): string { return playerLabels[key] ?? key }
function playerValue(value: string | number | boolean): string { return typeof value === 'string' ? (playerValues[value] ?? value) : String(value) }

function atomForRef(pair: InvestigationPair, ref: InvestigationFragmentSourceRef): CanonicalAtom | undefined {
  if (ref.kind === 'TRUSTED_ATOM') {
    const line = ref.line === 'CORE' ? pair.coreLine : ref.line === 'DECOY' ? pair.decoyLine : undefined
    const atom = line?.trustedFacts.find((fact) => fact.atomId === ref.atomId)
    return atom && { atomId: atom.atomId, key: atom.key, value: atom.value }
  }
  if (ref.kind === 'CONTROLLED_LIE_TRUTH') {
    const atom = pair.coreLine.controlledLie.truthAtom
    return ref.line === 'CORE' && ref.atomId === atom.atomId ? { atomId: atom.atomId, key: atom.key, value: atom.value } : undefined
  }
  if (ref.kind === 'CONTROLLED_LIE_FALSE') {
    const atom = pair.coreLine.controlledLie.falseAtom
    return ref.line === 'CORE' && ref.atomId === atom.atomId ? { atomId: atom.atomId, key: atom.key, value: atom.value } : undefined
  }
  return undefined
}

function renderFragment(pair: InvestigationPair, fragment: InvestigationFragment): { text: string; sourceFingerprint: string } | null {
  const sources = fragment.sourceAtomRefs
    .filter((ref) => ref.kind !== 'OVERLAP_METADATA')
    .map((ref) => ({ ref, atom: atomForRef(pair, ref) }))
  if (!sources.length || sources.some((source) => !source.atom)) return null
  const atoms = sources.map((source) => source.atom!)
  if (atoms.some((atom) => unsafe.test(atom.key) || unsafe.test(String(atom.value)))) return null
  const distinct = [...new Map(atoms.map((atom) => [atom.atomId, atom])).values()]
  const text = `Una testimonianza verificata riporta: ${distinct.map((atom) => `${playerLabel(atom.key)}: ${playerValue(atom.value)}`).join(' · ')}.`
  if (unsafe.test(text)) return null
  return { text, sourceFingerprint: reference('canonical-player-evidence-source', { gameId: pair.gameId, evidenceId: fragment.fragmentId, fragmentFingerprint: fragment.fingerprint, sources }) }
}

export function createCanonicalPlayerEvidenceCatalog(input: Readonly<{ gameId: string; pair: InvestigationPair; graph: FragmentGraph }>): CanonicalPlayerEvidenceCatalogResult {
  const violations: CanonicalPlayerEvidenceCatalogViolation[] = []
  if (!nonEmpty(input?.gameId)) violations.push('GAME_ID_REQUIRED')
  if (input?.pair?.gameId !== input?.gameId) violations.push('PAIR_GAME_MISMATCH')
  if (input?.graph?.gameId !== input?.gameId) violations.push('GRAPH_GAME_MISMATCH')
  const noiseAtomRefs = input?.graph?.fragments
    ?.filter((fragment) => fragment.strength === 'NOISE')
    .flatMap((fragment) => fragment.sourceAtomRefs.filter((ref) => ref.kind === 'TRUSTED_ATOM').map((ref) => ({ line: ref.line as 'CORE' | 'DECOY', atomId: ref.atomId as string }))) ?? []
  const rebuiltGraph = input?.pair && input?.graph ? createFragmentGraph(input.pair, { noiseAtomRefs }) : null
  if (!input?.pair || !input?.graph || validateFragmentGraph(input.pair, input.graph).length > 0 || !rebuiltGraph?.valid || rebuiltGraph.graph.fingerprint !== input.graph.fingerprint) violations.push('GRAPH_INVALID')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })

  const entries: CanonicalPlayerEvidenceEntry[] = []
  for (const fragment of input.graph.fragments) {
    const rendered = renderFragment(input.pair, fragment)
    if (!rendered) { violations.push('SOURCE_UNAVAILABLE'); continue }
    const contentFingerprint = reference('canonical-player-evidence-content', { gameId: input.gameId, evidenceId: fragment.fragmentId, contentVersion: CANONICAL_PLAYER_EVIDENCE_CATALOG_VERSION, text: rendered.text, sourceFingerprint: rendered.sourceFingerprint })
    entries.push(freeze({ evidenceId: fragment.fragmentId, text: rendered.text, sourceFingerprint: rendered.sourceFingerprint, contentFingerprint }))
  }
  if (entries.length !== input.graph.fragments.length) violations.push('SOURCE_UNAVAILABLE')
  if (!entries.length) violations.push('EMPTY_CATALOG')
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })

  const canonicalEntries = freeze([...entries].sort((left, right) => left.evidenceId.localeCompare(right.evidenceId)))
  const identity = { gameId: input.gameId, contentVersion: CANONICAL_PLAYER_EVIDENCE_CATALOG_VERSION, fragmentGraphFingerprint: input.graph.fingerprint, entries: canonicalEntries }
  return freeze({ valid: true, catalog: freeze({ ...identity, entries: canonicalEntries, catalogFingerprint: reference('canonical-player-evidence-catalog', identity), immutable: true }) })
}

export function validateCanonicalPlayerEvidenceCatalog(catalog: CanonicalPlayerEvidenceCatalog): readonly CanonicalPlayerEvidenceCatalogViolation[] {
  if (!catalog?.immutable || !nonEmpty(catalog.gameId) || !nonEmpty(catalog.contentVersion) || !nonEmpty(catalog.fragmentGraphFingerprint)) return freeze(['UPSTREAM_MUTATED'])
  if (!catalog.entries.length || new Set(catalog.entries.map((entry) => entry.evidenceId)).size !== catalog.entries.length) return freeze(['EMPTY_CATALOG'])
  const expected = createCatalogFingerprint(catalog)
  return expected === catalog.catalogFingerprint ? freeze([]) : freeze(['UPSTREAM_MUTATED'])
}

export function createCatalogFingerprint(catalog: Pick<CanonicalPlayerEvidenceCatalog, 'gameId' | 'contentVersion' | 'fragmentGraphFingerprint' | 'entries'>): string {
  return reference('canonical-player-evidence-catalog', { gameId: catalog.gameId, contentVersion: catalog.contentVersion, fragmentGraphFingerprint: catalog.fragmentGraphFingerprint, entries: catalog.entries })
}
