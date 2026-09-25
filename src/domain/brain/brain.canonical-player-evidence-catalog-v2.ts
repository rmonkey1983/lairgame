import type { CanonicalPlayerEvidenceCatalog } from './brain.canonical-player-evidence-catalog'
import { validateScenarioPlayerEvidenceBlueprint, type ScenarioPlayerEvidenceBlueprint } from '../scenario/scenario.player-evidence-blueprint'
import { validateScenarioInvestigationGraph, type ScenarioInvestigationGraph } from '../scenario/scenario.investigation-graph'
import type { ScenarioReleasePlan, ScenarioInvestigationPhase } from '../scenario/scenario.downstream-contracts'
import type { ScenarioFactRef } from '../scenario/scenario.types'

export const CANONICAL_PLAYER_EVIDENCE_CATALOG_V2_VERSION = 'canonical-player-evidence-catalog-v2'
export const CANONICAL_PLAYER_EVIDENCE_PRESENTATION_VERSION = 'it-v1'

export type CanonicalPlayerEvidenceSourceKindV2 = 'PERSONALIZED' | 'BBL_SCENARIO'
export type CanonicalPlayerEvidenceReleasePhase = ScenarioInvestigationPhase | 'LEGACY_UNSPECIFIED'
export type CanonicalPlayerEvidenceStrength = 'HARD' | 'SOFT' | 'NOISE'

export type CanonicalPlayerEvidenceSourceLineageV2 = Readonly<
  | {
    sourceKind: 'BBL_SCENARIO'
    scenarioBlueprintFingerprint: string
    graphFingerprint: string
    sourceInformationUnitId: string
    sourceScenarioFactRefs: readonly ScenarioFactRef[]
    pathMembership: readonly ('PATH_A' | 'PATH_B' | 'SHARED')[]
  }
  | {
    sourceKind: 'PERSONALIZED'
    legacyCatalogFingerprint: string
    legacyEvidenceId: string
    legacySourceFingerprint: string
    sourceAtomRefs?: readonly string[]
  }
>

export type CanonicalPlayerEvidenceDistributionEligibilityV2 = Readonly<{
  audienceType: 'TABLE' | 'PLAYER'
  audienceRef: string
}>

export type CanonicalPlayerEvidenceEntryV2 = Readonly<{
  semanticEvidenceId: string
  playerSafeContent: Readonly<{ text: string; presentationVersion: string }>
  releasePhase: CanonicalPlayerEvidenceReleasePhase
  structuralStrength: CanonicalPlayerEvidenceStrength
  decisive: boolean
  distributionEligibility: readonly CanonicalPlayerEvidenceDistributionEligibilityV2[]
  sourceLineage: CanonicalPlayerEvidenceSourceLineageV2
  contentFingerprint: string
}>

export type CanonicalPlayerEvidenceCatalogV2 = Readonly<{
  contractVersion: typeof CANONICAL_PLAYER_EVIDENCE_CATALOG_V2_VERSION
  gameId: string
  sourceKind: CanonicalPlayerEvidenceSourceKindV2
  sourceLineage: Readonly<{ sourceKind: CanonicalPlayerEvidenceSourceKindV2; sourceFingerprint: string }>
  catalogFingerprint: string
  entries: readonly CanonicalPlayerEvidenceEntryV2[]
  immutable: true
}>

export type CanonicalPlayerEvidenceCatalogV2Violation =
  | 'GAME_ID_REQUIRED'
  | 'UNKNOWN_SOURCE_KIND'
  | 'EMPTY_CATALOG'
  | 'DUPLICATE_SEMANTIC_EVIDENCE_ID'
  | 'SOURCE_LINEAGE_INVALID'
  | 'MIXED_SOURCE_LINEAGE'
  | 'PLAYER_CONTENT_EMPTY'
  | 'PLAYER_CONTENT_INTERNAL_METADATA'
  | 'INVALID_RELEASE_PHASE'
  | 'INVALID_DISTRIBUTION'
  | 'CONTENT_FINGERPRINT_INVALID'
  | 'CATALOG_FINGERPRINT_INVALID'

export type CanonicalPlayerEvidenceCatalogV2Result = Readonly<
  | { valid: true; catalog: CanonicalPlayerEvidenceCatalogV2 }
  | { valid: false; violations: readonly CanonicalPlayerEvidenceCatalogV2Violation[] }
>

const phases: readonly CanonicalPlayerEvidenceReleasePhase[] = ['DISCOVERY', 'COMPARISON', 'PRESSURE', 'DELIBERATION', 'LEGACY_UNSPECIFIED']
const unsafePlayerContent = /(?:ScenarioFact|sourceKind|fingerprint|database|metadata|Brain|FragmentGraph|ControlledLie|decisiveDimension|PATH_A|PATH_B|SHARED|HARD|SOFT|NOISE|playerId|gameId|truth|package)/i
const stable = (value: unknown): string => JSON.stringify(value, (_key, nested) => {
  if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return nested
  return Object.fromEntries(Object.entries(nested as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)))
})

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
const freeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach((nested) => freeze(nested))
    Object.freeze(value)
  }
  return value
}

function canonicalLineage(lineage: CanonicalPlayerEvidenceSourceLineageV2): unknown {
  return lineage.sourceKind === 'BBL_SCENARIO'
    ? { sourceKind: lineage.sourceKind, scenarioBlueprintFingerprint: lineage.scenarioBlueprintFingerprint, graphFingerprint: lineage.graphFingerprint, sourceInformationUnitId: lineage.sourceInformationUnitId, sourceScenarioFactRefs: lineage.sourceScenarioFactRefs, pathMembership: lineage.pathMembership }
    : { sourceKind: lineage.sourceKind, legacyCatalogFingerprint: lineage.legacyCatalogFingerprint, legacyEvidenceId: lineage.legacyEvidenceId, legacySourceFingerprint: lineage.legacySourceFingerprint, sourceAtomRefs: lineage.sourceAtomRefs }
}

function canonicalEntry(entry: Omit<CanonicalPlayerEvidenceEntryV2, 'contentFingerprint'>): unknown {
  return { semanticEvidenceId: entry.semanticEvidenceId, playerSafeContent: entry.playerSafeContent, releasePhase: entry.releasePhase, structuralStrength: entry.structuralStrength, decisive: entry.decisive, distributionEligibility: entry.distributionEligibility, sourceLineage: canonicalLineage(entry.sourceLineage) }
}

export function canonicalPlayerEvidenceContentFingerprint(entry: Omit<CanonicalPlayerEvidenceEntryV2, 'contentFingerprint'>): string {
  // Presentation wording keeps semanticEvidenceId but intentionally changes content/catalog fingerprints; presentationVersion records that evolution.
  return reference('canonical-player-evidence-v2-content', canonicalEntry(entry))
}

function canonicalCatalog(value: Omit<CanonicalPlayerEvidenceCatalogV2, 'catalogFingerprint'>): unknown {
  return { contractVersion: value.contractVersion, gameId: value.gameId, sourceKind: value.sourceKind, sourceLineage: value.sourceLineage, entries: [...value.entries].sort((left, right) => left.semanticEvidenceId.localeCompare(right.semanticEvidenceId)) }
}

export function canonicalPlayerEvidenceCatalogV2Fingerprint(value: Omit<CanonicalPlayerEvidenceCatalogV2, 'catalogFingerprint'>): string {
  return reference('canonical-player-evidence-catalog-v2', canonicalCatalog(value))
}

/** Semantic catalog identity deliberately excludes player-facing presentation copy. */
export function canonicalPlayerEvidenceCatalogV2SemanticFingerprint(value: CanonicalPlayerEvidenceCatalogV2): string {
  const semantic = {
    contractVersion: value.contractVersion,
    gameId: value.gameId,
    sourceKind: value.sourceKind,
    sourceLineage: value.sourceLineage,
    entries: [...value.entries].sort((left, right) => left.semanticEvidenceId.localeCompare(right.semanticEvidenceId)).map((entry) => ({
      semanticEvidenceId: entry.semanticEvidenceId,
      releasePhase: entry.releasePhase,
      structuralStrength: entry.structuralStrength,
      decisive: entry.decisive,
      distributionEligibility: entry.distributionEligibility,
      sourceLineage: canonicalLineage(entry.sourceLineage),
    })),
  }
  return reference('canonical-player-evidence-v2-semantic', semantic)
}

function validateEntry(entry: CanonicalPlayerEvidenceEntryV2, sourceKind: CanonicalPlayerEvidenceSourceKindV2): CanonicalPlayerEvidenceCatalogV2Violation[] {
  const violations: CanonicalPlayerEvidenceCatalogV2Violation[] = []
  if (!entry.semanticEvidenceId || !entry.sourceLineage || entry.sourceLineage.sourceKind !== sourceKind) violations.push('SOURCE_LINEAGE_INVALID')
  if (!entry.playerSafeContent.text.trim()) violations.push('PLAYER_CONTENT_EMPTY')
  if (unsafePlayerContent.test(entry.playerSafeContent.text)) violations.push('PLAYER_CONTENT_INTERNAL_METADATA')
  if (!phases.includes(entry.releasePhase)) violations.push('INVALID_RELEASE_PHASE')
  if (entry.distributionEligibility.length === 0 || entry.distributionEligibility.some((eligibility) => !['TABLE', 'PLAYER'].includes(eligibility.audienceType) || !eligibility.audienceRef.trim())) violations.push('INVALID_DISTRIBUTION')
  if (canonicalPlayerEvidenceContentFingerprint(entry) !== entry.contentFingerprint) violations.push('CONTENT_FINGERPRINT_INVALID')
  if (entry.sourceLineage.sourceKind === 'BBL_SCENARIO' && (!entry.sourceLineage.scenarioBlueprintFingerprint || !entry.sourceLineage.graphFingerprint || !entry.sourceLineage.sourceInformationUnitId || entry.sourceLineage.sourceScenarioFactRefs.length === 0 || entry.sourceLineage.pathMembership.length === 0)) violations.push('SOURCE_LINEAGE_INVALID')
  if (entry.sourceLineage.sourceKind === 'PERSONALIZED' && (!entry.sourceLineage.legacyCatalogFingerprint || !entry.sourceLineage.legacyEvidenceId || !entry.sourceLineage.legacySourceFingerprint)) violations.push('SOURCE_LINEAGE_INVALID')
  return violations
}

export function validateCanonicalPlayerEvidenceCatalogV2(catalog: CanonicalPlayerEvidenceCatalogV2): readonly CanonicalPlayerEvidenceCatalogV2Violation[] {
  const violations: CanonicalPlayerEvidenceCatalogV2Violation[] = []
  if (!catalog?.gameId?.trim()) violations.push('GAME_ID_REQUIRED')
  if (!['PERSONALIZED', 'BBL_SCENARIO'].includes(catalog?.sourceKind)) violations.push('UNKNOWN_SOURCE_KIND')
  if (!catalog?.entries?.length) violations.push('EMPTY_CATALOG')
  if (catalog?.entries && new Set(catalog.entries.map((entry) => entry.semanticEvidenceId)).size !== catalog.entries.length) violations.push('DUPLICATE_SEMANTIC_EVIDENCE_ID')
  if (catalog?.sourceLineage?.sourceKind !== catalog?.sourceKind || !catalog?.sourceLineage?.sourceFingerprint) violations.push('SOURCE_LINEAGE_INVALID')
  for (const entry of catalog?.entries ?? []) violations.push(...validateEntry(entry, catalog.sourceKind))
  if (catalog?.entries?.some((entry) => entry.sourceLineage.sourceKind !== catalog.sourceKind)) violations.push('MIXED_SOURCE_LINEAGE')
  if (catalog?.immutable !== true || canonicalPlayerEvidenceCatalogV2Fingerprint(catalog) !== catalog?.catalogFingerprint) violations.push('CATALOG_FINGERPRINT_INVALID')
  return freeze([...new Set(violations)])
}

function buildCatalog(input: { gameId: string; sourceKind: CanonicalPlayerEvidenceSourceKindV2; sourceFingerprint: string; entries: readonly Omit<CanonicalPlayerEvidenceEntryV2, 'contentFingerprint'>[] }): CanonicalPlayerEvidenceCatalogV2Result {
  const entries = freeze(input.entries.map((entry) => freeze({ ...entry, contentFingerprint: canonicalPlayerEvidenceContentFingerprint(entry) })))
  const base: Omit<CanonicalPlayerEvidenceCatalogV2, 'catalogFingerprint'> = { contractVersion: CANONICAL_PLAYER_EVIDENCE_CATALOG_V2_VERSION, gameId: input.gameId, sourceKind: input.sourceKind, sourceLineage: { sourceKind: input.sourceKind, sourceFingerprint: input.sourceFingerprint }, entries, immutable: true }
  const catalog = freeze({ ...base, catalogFingerprint: canonicalPlayerEvidenceCatalogV2Fingerprint(base) })
  const violations = validateCanonicalPlayerEvidenceCatalogV2(catalog)
  return violations.length ? freeze({ valid: false, violations }) : freeze({ valid: true, catalog })
}

function releasePhaseFor(entry: ScenarioPlayerEvidenceBlueprint['entries'][number], releasePlan: ScenarioReleasePlan): ScenarioInvestigationPhase | undefined {
  const constraint = releasePlan.unitConstraints.find((candidate) => candidate.informationUnitId === entry.sourceInformationUnitId)
  return constraint?.earliest === entry.earliestRelease ? entry.earliestRelease : undefined
}

export type ScenarioPlayerEvidenceBlueprintCatalogV2Input = Readonly<{ blueprint: ScenarioPlayerEvidenceBlueprint; graph: ScenarioInvestigationGraph; releasePlan: ScenarioReleasePlan }>

export function adaptScenarioPlayerEvidenceBlueprintToCanonicalV2(input: ScenarioPlayerEvidenceBlueprintCatalogV2Input): CanonicalPlayerEvidenceCatalogV2Result {
  const violations: CanonicalPlayerEvidenceCatalogV2Violation[] = []
  if (validateScenarioPlayerEvidenceBlueprint(input.blueprint).length || validateScenarioInvestigationGraph(input.graph).length) violations.push('SOURCE_LINEAGE_INVALID')
  if (input.blueprint.gameId !== input.graph.gameId || input.blueprint.graphFingerprint !== input.graph.fingerprint || input.releasePlan.gameId !== input.graph.gameId || input.releasePlan.graphFingerprint !== input.graph.fingerprint) violations.push('SOURCE_LINEAGE_INVALID')
  const units = new Set(input.graph.units.map((unit) => unit.unitId))
  const entries = input.blueprint.entries.map((entry) => {
    if (!units.has(entry.sourceInformationUnitId) || !releasePhaseFor(entry, input.releasePlan)) violations.push('SOURCE_LINEAGE_INVALID')
    const sourceLineage: CanonicalPlayerEvidenceSourceLineageV2 = { sourceKind: 'BBL_SCENARIO', scenarioBlueprintFingerprint: input.blueprint.fingerprint, graphFingerprint: input.graph.fingerprint, sourceInformationUnitId: entry.sourceInformationUnitId, sourceScenarioFactRefs: entry.sourceScenarioFactRefs, pathMembership: entry.pathMembership }
    const canonical = { semanticEvidenceId: entry.semantic.semanticEvidenceId, playerSafeContent: entry.playerSafeContent, releasePhase: entry.earliestRelease, structuralStrength: entry.structuralStrength, decisive: entry.decisive, distributionEligibility: entry.distributionEligibility.map((eligibility) => ({ audienceType: 'TABLE' as const, audienceRef: eligibility.audienceRef })), sourceLineage }
    if (entry.semantic.semanticEvidenceId !== entry.evidenceId || entry.sourceScenarioFactRefs.length === 0) violations.push('SOURCE_LINEAGE_INVALID')
    return canonical
  })
  if (violations.length) return freeze({ valid: false, violations: freeze([...new Set(violations)]) })
  return buildCatalog({ gameId: input.graph.gameId, sourceKind: 'BBL_SCENARIO', sourceFingerprint: input.blueprint.fingerprint, entries })
}

export type PersonalizedEvidenceV2Metadata = Readonly<{ releasePhase?: CanonicalPlayerEvidenceReleasePhase; structuralStrength?: CanonicalPlayerEvidenceStrength; decisive?: boolean; distributionEligibility?: readonly CanonicalPlayerEvidenceDistributionEligibilityV2[]; sourceAtomRefs?: readonly string[] }>

export function adaptLegacyPersonalizedCatalogToCanonicalV2(catalog: CanonicalPlayerEvidenceCatalog, metadataByEvidenceId: Readonly<Record<string, PersonalizedEvidenceV2Metadata>> = {}): CanonicalPlayerEvidenceCatalogV2Result {
  const entries = catalog.entries.map((entry) => {
    const metadata = metadataByEvidenceId[entry.evidenceId] ?? {}
    const sourceLineage: CanonicalPlayerEvidenceSourceLineageV2 = { sourceKind: 'PERSONALIZED', legacyCatalogFingerprint: catalog.catalogFingerprint, legacyEvidenceId: entry.evidenceId, legacySourceFingerprint: entry.sourceFingerprint, ...(metadata.sourceAtomRefs ? { sourceAtomRefs: metadata.sourceAtomRefs } : {}) }
    return { semanticEvidenceId: `canonical-player-evidence-v2:personalized:${digest({ sourceKind: 'PERSONALIZED', legacyEvidenceId: entry.evidenceId, legacySourceFingerprint: entry.sourceFingerprint })}`, playerSafeContent: { text: entry.text, presentationVersion: catalog.contentVersion }, releasePhase: metadata.releasePhase ?? 'LEGACY_UNSPECIFIED', structuralStrength: metadata.structuralStrength ?? 'SOFT', decisive: metadata.decisive ?? false, distributionEligibility: metadata.distributionEligibility ?? [{ audienceType: 'PLAYER', audienceRef: 'LEGACY_UNSPECIFIED' }], sourceLineage }
  })
  return buildCatalog({ gameId: catalog.gameId, sourceKind: 'PERSONALIZED', sourceFingerprint: catalog.catalogFingerprint, entries })
}
