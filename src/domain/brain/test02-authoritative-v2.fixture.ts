import { S02_LA_BUSTA_NERA } from '../scenario/scenario.canonical'
import { createScenarioAuthorityCandidate } from '../scenario/scenario.authority-candidate'
import { createTest02ScenarioInvestigationGraph } from '../scenario/scenario.investigation-graph'
import { createTest02ScenarioPlayerEvidenceBlueprint } from '../scenario/scenario.player-evidence-blueprint'
import { createScenarioMissionBlueprint, getS01ScenarioMissionDefinitions, type ScenarioMissionDefinition } from '../scenario/scenario.mission-blueprint'
import { adaptScenarioPlayerEvidenceBlueprintToCanonicalV2 } from './brain.canonical-player-evidence-catalog-v2'
import { buildAuthoritativeGamePackageV2 } from './brain.authoritative-game-package-builder'
import { createTest02FinalTheoryBlueprintV2 } from './brain.final-theory-v2'

const discoveryUnits = ['s02-a-window', 's02-a-davide-repair'] as const
const comparisonUnits = ['s02-a-luca-absence'] as const
const pressureUnits = ['s02-b-organizer-message'] as const
const deliberationUnits = ['s02-a-access-distinction', 's02-b-reseal'] as const
const evidenceByUnit: Record<string, string[]> = {
  's02-a-window': ['S02_INFORMATION_ENVELOPE_WINDOW'],
  's02-a-davide-repair': ['S02_INFORMATION_BARISTA_TAPE'],
  's02-b-prior-knowledge': ['S02_DOUBT_PRIOR_KNOWLEDGE'],
  's02-a-luca-absence': ['S02_INFORMATION_LUCA_ABSENCE'],
  's02-b-organizer-message': ['S02_INFORMATION_ORGANIZER_MESSAGE'],
  's02-a-access-distinction': ['S02_PROMPT_TIMELINE'],
  's02-b-reseal': ['S02_DOUBT_MOTIVE'],
  's02-b-secret-actor': ['S02_DOUBT_MOTIVE'],
}

function adaptedMissionDefinitions(): readonly ScenarioMissionDefinition[] {
  return Object.freeze(getS01ScenarioMissionDefinitions().map((definition, index) => {
    const unitPool = definition.allowedPhase === 'DISCOVERY' ? discoveryUnits : definition.allowedPhase === 'COMPARISON' ? comparisonUnits : definition.allowedPhase === 'PRESSURE' ? pressureUnits : deliberationUnits
    const unitId = unitPool[index % unitPool.length]!
    const keys = evidenceByUnit[unitId]!
    return {
      ...definition,
      supportedTableRefs: Object.freeze(['SCENARIO_TABLE_1', 'SCENARIO_TABLE_2']),
      relatedInformationUnitIds: Object.freeze([unitId]),
      relatedEvidenceContentKeys: Object.freeze([keys[index % keys.length] as never]),
      text: definition.missionType === 'CHANGE_THEORY'
        ? 'Confronta la tua teoria con un altro tavolo e verifica cosa cambia.'
        : definition.missionType === 'SHARE_INFORMATION'
          ? 'Condividi il tuo frammento con un altro tavolo e ascolta cosa manca.'
          : definition.missionType === 'QUESTION_PLAYER'
            ? 'Chiedi dove si trovavano le persone durante il momento non visibile.'
            : definition.missionType === 'VERIFY_STATEMENT'
              ? 'Verifica con un altro tavolo la sequenza degli eventi.'
              : definition.missionType === 'OBSERVE_PLAYER'
                ? 'Osserva come un altro tavolo ricostruisce la propria sequenza.'
                : definition.text,
    } as ScenarioMissionDefinition
  }))
}

export function createTest02AuthoritativeV2(gameId: string, playerIds: Readonly<{ liar: string; accomplice: string; scapegoat: string; investigator: string }> = { liar: 'luca', accomplice: 'sara', scapegoat: 'davide', investigator: 'investigator' }) {
  const instance = {
    gameId,
    template: S02_LA_BUSTA_NERA,
    playerIds: [playerIds.liar, playerIds.accomplice, playerIds.scapegoat, playerIds.investigator],
    roleBindings: [
      { gameId, playerId: playerIds.liar, role: 'LIAR' as const }, { gameId, playerId: playerIds.accomplice, role: 'ACCOMPLICE' as const },
      { gameId, playerId: playerIds.scapegoat, role: 'SCAPEGOAT' as const }, { gameId, playerId: playerIds.investigator, role: 'INVESTIGATOR' as const },
    ],
    liarPlayerId: playerIds.liar, accomplicePlayerId: playerIds.accomplice, scapegoatPlayerId: playerIds.scapegoat,
    truth: { facts: S02_LA_BUSTA_NERA.truthDefinition.facts, concealedActionFactId: 'F03_LIAR_OPENS_EARLY', actorPlayerId: playerIds.liar, secret: S02_LA_BUSTA_NERA.hiddenSecret, gainedAdvantage: S02_LA_BUSTA_NERA.truthDefinition.gainedAdvantage, motive: S02_LA_BUSTA_NERA.liarMotive, reconstruction: { ...S02_LA_BUSTA_NERA.truthDefinition.reconstruction, who: { role: 'LIAR' as const, playerId: playerIds.liar } } },
    immutable: true as const,
  }
  const candidate = createScenarioAuthorityCandidate(instance)
  if (!candidate.valid) throw new Error(candidate.violations.join(','))
  const investigation = createTest02ScenarioInvestigationGraph(candidate.candidate)
  if (!investigation.valid) throw new Error(investigation.violations.join(','))
  const evidence = createTest02ScenarioPlayerEvidenceBlueprint(investigation.value.graph, investigation.value.releasePlan, investigation.value.distributionPlan)
  if (!evidence.valid) throw new Error(evidence.violations.join(','))
  const catalog = adaptScenarioPlayerEvidenceBlueprintToCanonicalV2({ blueprint: evidence.blueprint, graph: investigation.value.graph, releasePlan: investigation.value.releasePlan })
  if (!catalog.valid) throw new Error(catalog.violations.join(','))
  const missions = createScenarioMissionBlueprint({ candidate: candidate.candidate, graph: investigation.value.graph, evidenceBlueprint: evidence.blueprint, definitions: adaptedMissionDefinitions() })
  if (!missions.valid) throw new Error(missions.violations.join(','))
  const finalTheoryBlueprint = createTest02FinalTheoryBlueprintV2()
  const packageResult = buildAuthoritativeGamePackageV2({ candidate: candidate.candidate, investigation: investigation.value, catalog: catalog.catalog, missionBlueprint: missions.blueprint, finalTheoryBlueprint })
  if (!packageResult.valid) throw new Error(packageResult.violations.join(','))
  return Object.freeze({ gameId, scenarioVersionId: 'e0000000-0000-0000-0000-000000000016', candidate: candidate.candidate, investigation: investigation.value, catalog: catalog.catalog, missionBlueprint: missions.blueprint, finalTheoryBlueprint, package: packageResult.package })
}

export type Test02Authority = ReturnType<typeof createTest02AuthoritativeV2>
