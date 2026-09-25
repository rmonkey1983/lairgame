import { S01_LA_BUSTA_APERTA } from '../scenario/scenario.canonical'
import { createScenarioAuthorityCandidate } from '../scenario/scenario.authority-candidate'
import { createS01ScenarioInvestigationGraph } from '../scenario/scenario.investigation-graph'
import { createS01ScenarioPlayerEvidenceBlueprint } from '../scenario/scenario.player-evidence-blueprint'
import { createS01ScenarioMissionBlueprint } from '../scenario/scenario.mission-blueprint'
import { adaptScenarioPlayerEvidenceBlueprintToCanonicalV2 } from './brain.canonical-player-evidence-catalog-v2'
import { buildAuthoritativeGamePackageV2 } from './brain.authoritative-game-package-builder'

export function createTest01AuthoritativeV2(gameId: string, playerIds: Readonly<{ liar: string; accomplice: string; scapegoat: string; investigator: string }> = { liar: 'liar', accomplice: 'accomplice', scapegoat: 'scapegoat', investigator: 'investigator' }) {
  const instance = {
    gameId,
    template: S01_LA_BUSTA_APERTA,
    playerIds: [playerIds.liar, playerIds.accomplice, playerIds.scapegoat, playerIds.investigator],
    roleBindings: [
      { gameId, playerId: playerIds.liar, role: 'LIAR' as const }, { gameId, playerId: playerIds.accomplice, role: 'ACCOMPLICE' as const },
      { gameId, playerId: playerIds.scapegoat, role: 'SCAPEGOAT' as const }, { gameId, playerId: playerIds.investigator, role: 'INVESTIGATOR' as const },
    ],
    liarPlayerId: playerIds.liar, accomplicePlayerId: playerIds.accomplice, scapegoatPlayerId: playerIds.scapegoat,
    truth: { facts: S01_LA_BUSTA_APERTA.truthDefinition.facts, concealedActionFactId: 'F03_LIAR_OPENS_EARLY', actorPlayerId: playerIds.liar, secret: S01_LA_BUSTA_APERTA.hiddenSecret, gainedAdvantage: S01_LA_BUSTA_APERTA.truthDefinition.gainedAdvantage, motive: S01_LA_BUSTA_APERTA.liarMotive, reconstruction: { ...S01_LA_BUSTA_APERTA.truthDefinition.reconstruction, who: { role: 'LIAR' as const, playerId: playerIds.liar } } },
    immutable: true as const,
  }
  const candidate = createScenarioAuthorityCandidate(instance)
  if (!candidate.valid) throw new Error(candidate.violations.join(','))
  const investigation = createS01ScenarioInvestigationGraph(candidate.candidate)
  if (!investigation.valid) throw new Error(investigation.violations.join(','))
  const evidence = createS01ScenarioPlayerEvidenceBlueprint(investigation.value.graph, investigation.value.releasePlan, investigation.value.distributionPlan)
  if (!evidence.valid) throw new Error(evidence.violations.join(','))
  const catalog = adaptScenarioPlayerEvidenceBlueprintToCanonicalV2({ blueprint: evidence.blueprint, graph: investigation.value.graph, releasePlan: investigation.value.releasePlan })
  if (!catalog.valid) throw new Error(catalog.violations.join(','))
  const missions = createS01ScenarioMissionBlueprint(candidate.candidate, investigation.value.graph, evidence.blueprint)
  if (!missions.valid) throw new Error(missions.violations.join(','))
  const packageResult = buildAuthoritativeGamePackageV2({ candidate: candidate.candidate, investigation: investigation.value, catalog: catalog.catalog, missionBlueprint: missions.blueprint })
  if (!packageResult.valid) throw new Error(packageResult.violations.join(','))
  return Object.freeze({ gameId, scenarioVersionId: 'e0000000-0000-0000-0000-000000000015', candidate: candidate.candidate, investigation: investigation.value, catalog: catalog.catalog, missionBlueprint: missions.blueprint, package: packageResult.package })
}
