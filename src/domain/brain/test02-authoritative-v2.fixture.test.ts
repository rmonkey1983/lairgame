import { describe, expect, it } from 'vitest'
import { validateAuthoritativeGamePackageV2 } from './brain.authoritative-contract-v2'
import { validateCanonicalPlayerEvidenceCatalogV2 } from './brain.canonical-player-evidence-catalog-v2'
import { validateFinalTheoryBlueprintV2 } from './brain.final-theory-v2'
import { validateScenarioMissionBlueprint } from '../scenario/scenario.mission-blueprint'
import { validateScenarioInvestigationGraph } from '../scenario/scenario.investigation-graph'
import { createTest02AuthoritativeV2 } from './test02-authoritative-v2.fixture'

describe('TEST02 La Busta Nera authoritative fixture', () => {
  it('builds the canonical package with incomplete cross-table information', () => {
    const authority = createTest02AuthoritativeV2('a0000000-0000-0000-0000-000000000051')
    expect(authority.candidate.source.templateId).toBe('S02')
    expect(authority.candidate.truth.actorPlayerId).toBe('luca')
    expect(authority.candidate.roleTruthRefs.accomplice.secret).toBe(false)
    expect(authority.catalog.entries).toHaveLength(8)
    expect(new Set(authority.catalog.entries.flatMap((entry) => entry.distributionEligibility.map((item) => item.audienceRef)))).toEqual(new Set(['SCENARIO_TABLE_1', 'SCENARIO_TABLE_2']))
    const lucaAbsence = authority.catalog.entries.find((entry) => entry.sourceLineage.sourceKind === 'BBL_SCENARIO' && entry.sourceLineage.sourceInformationUnitId === 's02-a-luca-absence')
    expect(lucaAbsence?.releasePhase).toBe('DISCOVERY')
    expect(lucaAbsence?.distributionEligibility).toEqual([{ audienceType: 'TABLE', audienceRef: 'SCENARIO_TABLE_2' }])
    expect(authority.investigation.releasePlan.completeReconstructionBeforeDeliberation).toBe(false)
    expect(authority.missionBlueprint.entries).toHaveLength(15)
    expect(authority.finalTheoryBlueprint.scenarioTemplateId).toBe('S02')
    expect(validateScenarioInvestigationGraph(authority.investigation.graph)).toEqual([])
    expect(validateCanonicalPlayerEvidenceCatalogV2(authority.catalog)).toEqual([])
    expect(validateScenarioMissionBlueprint(authority.missionBlueprint)).toEqual([])
    expect(validateFinalTheoryBlueprintV2(authority.finalTheoryBlueprint)).toEqual([])
    expect(validateAuthoritativeGamePackageV2(authority.package).valid).toBe(true)
  })
})
