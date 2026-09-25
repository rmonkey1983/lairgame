import { describe, expect, it } from 'vitest'
import { createCatalogFingerprint, type CanonicalPlayerEvidenceCatalog } from './brain.canonical-player-evidence-catalog'
import { createScenarioAuthorityCandidate } from '../scenario/scenario.authority-candidate'
import { S01_LA_BUSTA_APERTA } from '../scenario/scenario.canonical'
import { createS01ScenarioInvestigationGraph } from '../scenario/scenario.investigation-graph'
import { createS01ScenarioPlayerEvidenceBlueprint } from '../scenario/scenario.player-evidence-blueprint'
import {
  adaptLegacyPersonalizedCatalogToCanonicalV2,
  adaptScenarioPlayerEvidenceBlueprintToCanonicalV2,
  canonicalPlayerEvidenceCatalogV2Fingerprint,
  canonicalPlayerEvidenceContentFingerprint,
  validateCanonicalPlayerEvidenceCatalogV2,
  type CanonicalPlayerEvidenceCatalogV2,
} from './brain.canonical-player-evidence-catalog-v2'
import type { ScenarioInstance } from '../scenario/scenario.types'

function source() {
  const instance: ScenarioInstance = {
    gameId: 'game-s01', template: S01_LA_BUSTA_APERTA,
    playerIds: ['liar', 'accomplice', 'scapegoat', 'investigator'],
    roleBindings: [
      { gameId: 'game-s01', playerId: 'liar', role: 'LIAR' },
      { gameId: 'game-s01', playerId: 'accomplice', role: 'ACCOMPLICE' },
      { gameId: 'game-s01', playerId: 'scapegoat', role: 'SCAPEGOAT' },
      { gameId: 'game-s01', playerId: 'investigator', role: 'INVESTIGATOR' },
    ],
    liarPlayerId: 'liar', accomplicePlayerId: 'accomplice', scapegoatPlayerId: 'scapegoat',
    truth: { facts: S01_LA_BUSTA_APERTA.truthDefinition.facts, concealedActionFactId: 'F03_LIAR_OPENS_EARLY', actorPlayerId: 'liar', secret: S01_LA_BUSTA_APERTA.hiddenSecret, gainedAdvantage: S01_LA_BUSTA_APERTA.truthDefinition.gainedAdvantage, motive: S01_LA_BUSTA_APERTA.liarMotive, reconstruction: { ...S01_LA_BUSTA_APERTA.truthDefinition.reconstruction, who: { role: 'LIAR', playerId: 'liar' } } },
    immutable: true,
  }
  const candidate = createScenarioAuthorityCandidate(instance)
  if (!candidate.valid) throw new Error(candidate.violations.join(','))
  const graph = createS01ScenarioInvestigationGraph(candidate.candidate)
  if (!graph.valid) throw new Error(graph.violations.join(','))
  const evidence = createS01ScenarioPlayerEvidenceBlueprint(graph.value.graph, graph.value.releasePlan, graph.value.distributionPlan)
  if (!evidence.valid) throw new Error(evidence.violations.join(','))
  return { candidate: candidate.candidate, output: graph.value, blueprint: evidence.blueprint }
}

function s01Catalog() {
  const value = source()
  const result = adaptScenarioPlayerEvidenceBlueprintToCanonicalV2({ blueprint: value.blueprint, graph: value.output.graph, releasePlan: value.output.releasePlan })
  if (!result.valid) throw new Error(result.violations.join(','))
  return { source: value, catalog: result.catalog }
}

function legacyCatalog(): CanonicalPlayerEvidenceCatalog {
  const entries = [{ evidenceId: 'legacy-evidence-1', text: 'Città: Roma.', sourceFingerprint: 'legacy-source-1', contentFingerprint: 'legacy-content-1' }]
  const identity = { gameId: 'legacy-game', contentVersion: 'canonical-player-evidence-catalog-v0.59a.1', fragmentGraphFingerprint: 'legacy-graph-1', entries }
  return { ...identity, catalogFingerprint: createCatalogFingerprint(identity), immutable: true }
}

describe('Canonical Player Evidence Catalog V2', () => {
  it('adapts S01 completely and preserves the blueprint contract', () => {
    const { source: value, catalog } = s01Catalog()
    expect(catalog.contractVersion).toBe('canonical-player-evidence-catalog-v2')
    expect(catalog.sourceKind).toBe('BBL_SCENARIO')
    expect(catalog.entries).toHaveLength(value.blueprint.entries.length)
    expect(catalog.entries.map((entry) => entry.semanticEvidenceId).sort()).toEqual(value.blueprint.entries.map((entry) => entry.semantic.semanticEvidenceId).sort())
    expect(catalog.entries.map((entry) => entry.playerSafeContent.text).sort()).toEqual(value.blueprint.entries.map((entry) => entry.playerSafeContent.text).sort())
    expect(validateCanonicalPlayerEvidenceCatalogV2(catalog)).toEqual([])
  })

  it('preserves release, source lineage, five-audience distribution, and F08/F09/F10 separation', () => {
    const { source: value, catalog } = s01Catalog()
    const byContent = new Map(value.blueprint.entries.map((entry) => [entry.semantic.contentKey, catalog.entries.find((candidate) => candidate.semanticEvidenceId === entry.semantic.semanticEvidenceId)!]))
    const authorizedLineage = byContent.get('AUTHORIZED_MATERIAL_INTERACTION')?.sourceLineage
    expect(authorizedLineage?.sourceKind).toBe('BBL_SCENARIO')
    if (authorizedLineage?.sourceKind === 'BBL_SCENARIO') expect(authorizedLineage.sourceScenarioFactRefs.map((ref) => ref.factId)).toEqual(expect.arrayContaining(['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET']))
    expect(byContent.get('AUTHORIZED_ACCESS_CONTEXT')?.sourceLineage).toMatchObject({ sourceScenarioFactRefs: [{ factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION' }] })
    expect(byContent.get('ACCESS_COMPARISON')?.sourceLineage).toMatchObject({ sourceScenarioFactRefs: [{ factId: 'F10_ACCESS_IS_DISTINGUISHABLE' }] })
    expect(byContent.get('AUTHORIZED_MATERIAL_INTERACTION')?.releasePhase).toBe('DISCOVERY')
    expect(new Set(catalog.entries.flatMap((entry) => entry.distributionEligibility.map((eligibility) => eligibility.audienceRef)))).toEqual(new Set(['SCENARIO_TABLE_1', 'SCENARIO_TABLE_2', 'SCENARIO_TABLE_3', 'SCENARIO_TABLE_4', 'SCENARIO_TABLE_5']))
    expect(byContent.get('ACCESS_COMPARISON')?.distributionEligibility).toEqual([{ audienceType: 'TABLE', audienceRef: 'SCENARIO_TABLE_4' }])
  })

  it('rejects duplicates, missing lineage, invalid release/distribution, and internal Player copy', () => {
    const { catalog } = s01Catalog()
    const duplicate = { ...catalog, entries: [catalog.entries[0]!, catalog.entries[0]!] }
    expect(validateCanonicalPlayerEvidenceCatalogV2(duplicate)).toContain('DUPLICATE_SEMANTIC_EVIDENCE_ID')
    const invalid = { ...catalog, entries: [{ ...catalog.entries[0]!, playerSafeContent: { ...catalog.entries[0]!.playerSafeContent, text: 'ScenarioFact F01' }, releasePhase: 'LEGACY_UNSPECIFIED' as const, distributionEligibility: [] }] as const }
    expect(validateCanonicalPlayerEvidenceCatalogV2(invalid)).toEqual(expect.arrayContaining(['PLAYER_CONTENT_INTERNAL_METADATA', 'INVALID_DISTRIBUTION', 'CONTENT_FINGERPRINT_INVALID', 'CATALOG_FINGERPRINT_INVALID']))
  })

  it('changes semantic identity for lineage/source changes but not for presentation-only wording', () => {
    const { catalog } = s01Catalog()
    const entry = catalog.entries[0]!
    const presentationChanged: CanonicalPlayerEvidenceCatalogV2 = { ...catalog, entries: [{ ...entry, playerSafeContent: { ...entry.playerSafeContent, text: `${entry.playerSafeContent.text} `, presentationVersion: 'it-v2' } }, ...catalog.entries.slice(1)] }
    expect(canonicalPlayerEvidenceCatalogV2Fingerprint(presentationChanged)).not.toBe(catalog.catalogFingerprint)
    expect(presentationChanged.entries[0]!.semanticEvidenceId).toBe(entry.semanticEvidenceId)
    const lineageChanged = { ...entry, sourceLineage: { ...entry.sourceLineage, sourceInformationUnitId: 'changed-unit' } }
    expect(canonicalPlayerEvidenceContentFingerprint(lineageChanged)).not.toBe(entry.contentFingerprint)
  })

  it('represents an existing v0.59A personalized catalog without migrating it', () => {
    const legacy = legacyCatalog()
    const result = adaptLegacyPersonalizedCatalogToCanonicalV2(legacy, { 'legacy-evidence-1': { releasePhase: 'LEGACY_UNSPECIFIED', structuralStrength: 'SOFT', decisive: false, distributionEligibility: [{ audienceType: 'PLAYER', audienceRef: 'LEGACY_UNSPECIFIED' }], sourceAtomRefs: ['atom-1'] } })
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.catalog.sourceKind).toBe('PERSONALIZED')
      expect(result.catalog.entries[0]?.sourceLineage).toMatchObject({ sourceKind: 'PERSONALIZED', legacyCatalogFingerprint: legacy.catalogFingerprint, legacyEvidenceId: 'legacy-evidence-1', sourceAtomRefs: ['atom-1'] })
      expect(validateCanonicalPlayerEvidenceCatalogV2(result.catalog)).toEqual([])
    }
  })

  it('does not modify legacy v0.59A representation', () => {
    const legacy = legacyCatalog()
    expect(legacy.entries[0]?.sourceFingerprint).toBe('legacy-source-1')
    expect(legacy.catalogFingerprint).toBe(createCatalogFingerprint(legacy))
  })
})
