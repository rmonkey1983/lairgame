import type { MissionCategory, MissionType } from '../brain/brain.types'
import type { ScenarioAuthorityCandidate } from './scenario.authority-candidate'
import type { ScenarioEvidenceContentKey, ScenarioPlayerEvidenceBlueprint } from './scenario.player-evidence-blueprint'
import { validateScenarioPlayerEvidenceBlueprint } from './scenario.player-evidence-blueprint'
import { validateScenarioInvestigationGraph, type ScenarioInvestigationGraph } from './scenario.investigation-graph'
import type { ReconstructionDimension, ScenarioInvestigationPhase } from './scenario.downstream-contracts'
import type { ScenarioRole } from './scenario.types'

export const SCENARIO_MISSION_BLUEPRINT_SCHEMA = 'scenario-mission-blueprint-v0.68'
export const SCENARIO_MISSION_PRESENTATION_VERSION = 'it-v1'

export type ScenarioMissionTargetType = 'PLAYER' | 'TABLE' | 'NONE'
export type ScenarioMissionPhase = ScenarioInvestigationPhase
export type ScenarioMissionPath = 'PATH_A' | 'PATH_B' | 'SHARED'
export type ScenarioMissionCompletionOwner = 'STAFF_CONFIRMED'
export type ScenarioMissionSafetyConstraint =
  | 'NO_SCRIPTED_DIALOGUE'
  | 'NO_FORCED_FALSE_STATEMENT'
  | 'NO_ROLE_DISCLOSURE'
  | 'NO_UNRELEASED_EVIDENCE'
  | 'NO_COERCION'
  | 'NO_PERSONAL_DISCLOSURE'
  | 'NO_PHYSICAL_CONTACT'

export type ScenarioMissionBlueprintEntry = Readonly<{
  semanticMissionId: string
  missionType: MissionType
  category: MissionCategory
  eligibleRoles: readonly ScenarioRole[]
  targetType: ScenarioMissionTargetType
  targetConstraint: 'NONE' | 'ANOTHER_PLAYER' | 'ANOTHER_TABLE'
  allowedPhase: ScenarioMissionPhase
  behavioralObjective: string
  investigationPurpose: string
  path: ScenarioMissionPath
  supportsDimensions: readonly ReconstructionDimension[]
  relatedInformationUnitIds: readonly string[]
  relatedEvidenceContentKeys: readonly ScenarioEvidenceContentKey[]
  supportedTableRefs: readonly string[]
  completionOwner: ScenarioMissionCompletionOwner
  safetyConstraints: readonly ScenarioMissionSafetyConstraint[]
  playerSafeContent: Readonly<{ text: string; presentationVersion: string }>
}>

export type ScenarioMissionBlueprint = Readonly<{
  schemaVersion: typeof SCENARIO_MISSION_BLUEPRINT_SCHEMA
  gameId: string
  scenarioCandidateFingerprint: string
  graphFingerprint: string
  evidenceBlueprintFingerprint: string
  contentVersion: string
  entries: readonly ScenarioMissionBlueprintEntry[]
  supportedTableRefs: readonly string[]
  pathCoverage: Readonly<{ pathA: true; pathB: true; shared: true }>
  crossTableInteractionRequired: true
  completionOwner: ScenarioMissionCompletionOwner
  immutable: true
  fingerprint: string
}>

export type ScenarioMissionBlueprintViolation =
  | 'CANDIDATE_INVALID'
  | 'GRAPH_INVALID'
  | 'EVIDENCE_BLUEPRINT_INVALID'
  | 'LINEAGE_MISMATCH'
  | 'EMPTY_CATALOG'
  | 'DUPLICATE_SEMANTIC_MISSION'
  | 'INVALID_MISSION_TYPE'
  | 'INVALID_CATEGORY'
  | 'INVALID_ROLE_POOL'
  | 'INVALID_TARGET'
  | 'INVALID_PHASE'
  | 'INVALID_INFORMATION_UNIT'
  | 'INVALID_EVIDENCE_REF'
  | 'UNRELEASED_EVIDENCE'
  | 'UNSUPPORTED_BEHAVIOR'
  | 'SCRIPTED_DIALOGUE'
  | 'FORCED_FALSE_STATEMENT'
  | 'ROLE_DISCLOSURE'
  | 'UNSAFE_SOCIAL_PRESSURE'
  | 'DIRECT_SOLUTION'
  | 'ROLE_EXPOSURE_PATTERN'
  | 'INSUFFICIENT_TABLE_COVERAGE'
  | 'MISSING_PATH_COVERAGE'
  | 'CROSS_TABLE_INTERACTION_MISSING'
  | 'FINGERPRINT_INVALID'

export type ScenarioMissionBlueprintResult = Readonly<
  | { valid: true; blueprint: ScenarioMissionBlueprint }
  | { valid: false; violations: readonly ScenarioMissionBlueprintViolation[] }
>

export type ScenarioMissionDefinition = Omit<ScenarioMissionBlueprintEntry, 'semanticMissionId' | 'playerSafeContent'> & { text: string }

const phases: readonly ScenarioMissionPhase[] = ['DISCOVERY', 'COMPARISON', 'PRESSURE', 'DELIBERATION']
const roles: readonly ScenarioRole[] = ['LIAR', 'ACCOMPLICE', 'SCAPEGOAT', 'INVESTIGATOR']
const tables = Object.freeze(['SCENARIO_TABLE_1', 'SCENARIO_TABLE_2', 'SCENARIO_TABLE_3', 'SCENARIO_TABLE_4', 'SCENARIO_TABLE_5'])
const tablesForScenario = (templateId: string): readonly string[] => templateId === 'S02' ? tables.slice(0, 2) : tables
const dimensions: readonly ReconstructionDimension[] = ['WHO', 'WHAT', 'WHY']
const missionTypes: readonly MissionType[] = ['OBSERVE_PLAYER', 'VERIFY_STATEMENT', 'GAIN_TRUST', 'SHARE_INFORMATION', 'QUESTION_PLAYER', 'PROTECT_PLAYER', 'INFLUENCE_PLAYER', 'FORM_ALLIANCE', 'CHANGE_THEORY']
const categories: readonly MissionCategory[] = ['OBSERVATION', 'TRUST', 'INFORMATION', 'INFLUENCE', 'ALLIANCE', 'THEORY']
const unsafe = /(?:script|dialogue|testimonianza|di'|dì|say exactly|must say|pretend|fingi|recita|acting|nervos|umilia|minaccia|costring|obbliga|segreto personale|salute|finanz|sessual|tocca|ruba|nascondi.*oggetto|accusa\s+(?:il|la|un|una)\s+(?:bugiardo|colpevole|capro|marco)|sei\s+(?:il|la)\s+(?:bugiardo|complice|capro espiatorio))/i
const roleLeak = /\b(?:LIAR|ACCOMPLICE|SCAPEGOAT|INVESTIGATOR|bugiardo|complice|capro espiatorio)\b/i
const forcedFalse = /(?:di'|dì|dichiara|sostieni|nega|racconta)\s+(?:che|di)\s+(?:non|hai|eri|sei)/i
const directSolution = /(?:chi\s+(?:è|era)\s+il|identifica\s+(?:il|la)\s+(?:bugiardo|colpevole)|accusa\s+(?:il|la)|risolvi|WHO|WHAT|WHY)/i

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
const freeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach((nested) => freeze(nested))
    Object.freeze(value)
  }
  return value
}

function canonicalEntry(entry: Omit<ScenarioMissionBlueprintEntry, 'semanticMissionId' | 'playerSafeContent'>): unknown {
  return {
    missionType: entry.missionType, category: entry.category, eligibleRoles: entry.eligibleRoles,
    targetType: entry.targetType, targetConstraint: entry.targetConstraint, allowedPhase: entry.allowedPhase,
    behavioralObjective: entry.behavioralObjective, investigationPurpose: entry.investigationPurpose,
    path: entry.path, supportsDimensions: entry.supportsDimensions, relatedInformationUnitIds: entry.relatedInformationUnitIds,
    relatedEvidenceContentKeys: entry.relatedEvidenceContentKeys, supportedTableRefs: entry.supportedTableRefs,
    completionOwner: entry.completionOwner, safetyConstraints: entry.safetyConstraints,
  }
}

export function scenarioMissionSemanticId(entry: Omit<ScenarioMissionBlueprintEntry, 'semanticMissionId' | 'playerSafeContent'>): string {
  return `scenario-mission:${digest(canonicalEntry(entry))}`
}

function canonicalBlueprint(value: Omit<ScenarioMissionBlueprint, 'fingerprint'>): unknown {
  return {
    schemaVersion: value.schemaVersion, gameId: value.gameId, scenarioCandidateFingerprint: value.scenarioCandidateFingerprint,
    graphFingerprint: value.graphFingerprint, evidenceBlueprintFingerprint: value.evidenceBlueprintFingerprint,
    contentVersion: value.contentVersion,
    entries: [...value.entries].sort((a, b) => a.semanticMissionId.localeCompare(b.semanticMissionId)).map((entry) => canonicalEntry(entry)),
    supportedTableRefs: value.supportedTableRefs, pathCoverage: value.pathCoverage, crossTableInteractionRequired: value.crossTableInteractionRequired,
    completionOwner: value.completionOwner, immutable: value.immutable,
  }
}

export function scenarioMissionBlueprintFingerprint(value: Omit<ScenarioMissionBlueprint, 'fingerprint'>): string {
  return `scenario-mission-blueprint:${digest(canonicalBlueprint(value))}`
}

const roleNeutralRoles: readonly ScenarioRole[] = ['LIAR', 'ACCOMPLICE', 'SCAPEGOAT', 'INVESTIGATOR']
const investigatorPool: readonly ScenarioRole[] = ['INVESTIGATOR', 'SCAPEGOAT', 'LIAR']
const liarPool: readonly ScenarioRole[] = ['LIAR', 'ACCOMPLICE', 'INVESTIGATOR']
const accomplicePool: readonly ScenarioRole[] = ['ACCOMPLICE', 'LIAR', 'SCAPEGOAT']
const scapegoatPool: readonly ScenarioRole[] = ['SCAPEGOAT', 'INVESTIGATOR', 'LIAR']

function mission(definition: ScenarioMissionDefinition): ScenarioMissionDefinition { return definition }

const s01Definitions: readonly ScenarioMissionDefinition[] = Object.freeze([
  mission({ missionType: 'SHARE_INFORMATION', category: 'INFORMATION', eligibleRoles: investigatorPool, targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE', allowedPhase: 'DISCOVERY', behavioralObjective: 'Confrontare informazioni iniziali tra tavoli.', investigationPurpose: 'Far emergere il contesto comune senza rivelare la soluzione.', path: 'SHARED', supportsDimensions: ['WHAT'], relatedInformationUnitIds: ['s01-a-context', 's01-b-advantage-exists'], relatedEvidenceContentKeys: ['RESERVED_MATERIAL_EXISTS', 'ADVANTAGE_EXISTS'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Confronta con un altro tavolo ciò che sapete sul contesto iniziale.' }),
  mission({ missionType: 'QUESTION_PLAYER', category: 'OBSERVATION', eligibleRoles: roleNeutralRoles, targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE', allowedPhase: 'DISCOVERY', behavioralObjective: 'Chiedere quale informazione iniziale è stata notata.', investigationPurpose: 'Ampliare la raccolta di informazioni tra tavoli.', path: 'SHARED', supportsDimensions: ['WHAT'], relatedInformationUnitIds: ['s01-a-context'], relatedEvidenceContentKeys: ['RESERVED_MATERIAL_EXISTS'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Chiedi a un altro tavolo quale informazione ha raccolto sull’inizio della partita.' }),
  mission({ missionType: 'OBSERVE_PLAYER', category: 'OBSERVATION', eligibleRoles: scapegoatPool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'DISCOVERY', behavioralObjective: 'Osservare come un altro tavolo organizza le proprie informazioni.', investigationPurpose: 'Favorire confronto sociale senza indirizzare il sospetto.', path: 'SHARED', supportsDimensions: ['WHO'], relatedInformationUnitIds: ['s01-a-authorized-scapegoat'], relatedEvidenceContentKeys: ['AUTHORIZED_MATERIAL_INTERACTION'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Osserva come un altro giocatore descrive il materiale ricevuto.' }),
  mission({ missionType: 'VERIFY_STATEMENT', category: 'INFORMATION', eligibleRoles: investigatorPool, targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE', allowedPhase: 'COMPARISON', behavioralObjective: 'Verificare la differenza tra accesso autorizzato e apertura anticipata.', investigationPurpose: 'Sostenere PATH A senza attribuire ruoli.', path: 'PATH_A', supportsDimensions: ['WHAT'], relatedInformationUnitIds: ['s01-a-unauthorized-open'], relatedEvidenceContentKeys: ['UNAUTHORIZED_OPENING'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Confronta con un altro tavolo cosa distingue i due accessi al materiale.' }),
  mission({ missionType: 'SHARE_INFORMATION', category: 'INFORMATION', eligibleRoles: roleNeutralRoles, targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE', allowedPhase: 'COMPARISON', behavioralObjective: 'Scambiare il frammento disponibile con un tavolo diverso.', investigationPurpose: 'Rendere necessaria la circolazione tra tavoli.', path: 'SHARED', supportsDimensions: ['WHO', 'WHAT'], relatedInformationUnitIds: ['s01-a-unauthorized-open', 's01-b-advantage-exists'], relatedEvidenceContentKeys: ['UNAUTHORIZED_OPENING', 'ADVANTAGE_EXISTS'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Confronta il tuo frammento con un altro tavolo e cerca una differenza.' }),
  mission({ missionType: 'QUESTION_PLAYER', category: 'OBSERVATION', eligibleRoles: liarPool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'COMPARISON', behavioralObjective: 'Chiedere quale spiegazione alternativa sembra plausibile.', investigationPurpose: 'Mantenere aperta l’interpretazione senza inventare fatti.', path: 'PATH_A', supportsDimensions: ['WHAT', 'WHY'], relatedInformationUnitIds: ['s01-a-unauthorized-open'], relatedEvidenceContentKeys: ['UNAUTHORIZED_OPENING'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Chiedi a un altro giocatore quale spiegazione alternativa considera possibile.' }),
  mission({ missionType: 'GAIN_TRUST', category: 'TRUST', eligibleRoles: accomplicePool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'COMPARISON', behavioralObjective: 'Costruire fiducia per favorire un confronto aperto.', investigationPurpose: 'Creare spazio sociale per lo scambio di informazioni.', path: 'SHARED', supportsDimensions: ['WHO'], relatedInformationUnitIds: ['s01-a-authorized-scapegoat'], relatedEvidenceContentKeys: ['AUTHORIZED_MATERIAL_INTERACTION'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Cerca un punto di accordo con un giocatore di un altro tavolo.' }),
  mission({ missionType: 'CHANGE_THEORY', category: 'THEORY', eligibleRoles: roleNeutralRoles, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'PRESSURE', behavioralObjective: 'Mettere alla prova una teoria confrontandola con un’altra.', investigationPurpose: 'Evitare che una sola lettura domini il confronto.', path: 'SHARED', supportsDimensions: ['WHO', 'WHY'], relatedInformationUnitIds: ['s01-b-advantage-obtained'], relatedEvidenceContentKeys: ['ADVANTAGE_OBTAINED'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Confrontati con un altro giocatore e verifica se la tua teoria regge.' }),
  mission({ missionType: 'INFLUENCE_PLAYER', category: 'INFLUENCE', eligibleRoles: liarPool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'PRESSURE', behavioralObjective: 'Portare qualcuno a considerare un’interpretazione alternativa.', investigationPurpose: 'Spostare l’attenzione senza negare fatti verificati.', path: 'PATH_B', supportsDimensions: ['WHY'], relatedInformationUnitIds: ['s01-b-advantage-exists', 's01-b-advantage-obtained'], relatedEvidenceContentKeys: ['ADVANTAGE_EXISTS', 'ADVANTAGE_OBTAINED'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Porta un giocatore a considerare una spiegazione alternativa, senza inventare informazioni.' }),
  mission({ missionType: 'PROTECT_PLAYER', category: 'TRUST', eligibleRoles: accomplicePool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'PRESSURE', behavioralObjective: 'Sostenere una persona mentre il gruppo valuta più spiegazioni.', investigationPurpose: 'Aumentare l’ambiguità senza accusare o assolvere qualcuno.', path: 'PATH_B', supportsDimensions: ['WHO', 'WHY'], relatedInformationUnitIds: ['s01-b-advantage-obtained', 's01-b-concealment'], relatedEvidenceContentKeys: ['ADVANTAGE_OBTAINED', 'ADVANTAGE_CONCEALED'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Sostieni una spiegazione alternativa mentre il gruppo confronta gli indizi.' }),
  mission({ missionType: 'FORM_ALLIANCE', category: 'ALLIANCE', eligibleRoles: scapegoatPool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'PRESSURE', behavioralObjective: 'Creare un accordo per confrontare informazioni tra tavoli.', investigationPurpose: 'Mantenere il coinvolgimento del gruppo senza autoaccusa.', path: 'SHARED', supportsDimensions: ['WHO', 'WHAT'], relatedInformationUnitIds: ['s01-a-unauthorized-open', 's01-b-advantage-obtained'], relatedEvidenceContentKeys: ['UNAUTHORIZED_OPENING', 'ADVANTAGE_OBTAINED'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Trova un accordo con un altro tavolo su cosa verificare insieme.' }),
  mission({ missionType: 'SHARE_INFORMATION', category: 'INFORMATION', eligibleRoles: roleNeutralRoles, targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE', allowedPhase: 'DELIBERATION', behavioralObjective: 'Condividere il confronto finale tra accessi e vantaggio.', investigationPurpose: 'Unire i due percorsi prima della ricostruzione.', path: 'SHARED', supportsDimensions: ['WHO', 'WHAT'], relatedInformationUnitIds: ['s01-a-access-distinction', 's01-b-concealment'], relatedEvidenceContentKeys: ['ACCESS_COMPARISON', 'ADVANTAGE_CONCEALED'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Confronta con un altro tavolo cosa sapete sugli accessi e sul vantaggio.' }),
  mission({ missionType: 'VERIFY_STATEMENT', category: 'INFORMATION', eligibleRoles: investigatorPool, targetType: 'TABLE', targetConstraint: 'ANOTHER_TABLE', allowedPhase: 'DELIBERATION', behavioralObjective: 'Verificare la sequenza e l’autorizzazione degli accessi.', investigationPurpose: 'Rafforzare la distinzione decisiva di PATH A.', path: 'PATH_A', supportsDimensions: ['WHO', 'WHAT'], relatedInformationUnitIds: ['s01-a-access-distinction'], relatedEvidenceContentKeys: ['ACCESS_COMPARISON'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Verifica con un altro tavolo la sequenza e l’autorizzazione degli accessi.' }),
  mission({ missionType: 'CHANGE_THEORY', category: 'THEORY', eligibleRoles: liarPool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'DELIBERATION', behavioralObjective: 'Portare a confrontare una teoria con il percorso alternativo.', investigationPurpose: 'Difendere una lettura incompleta senza fornire la soluzione.', path: 'PATH_B', supportsDimensions: ['WHY'], relatedInformationUnitIds: ['s01-b-actor', 's01-b-concealment'], relatedEvidenceContentKeys: ['SAME_UNAUTHORIZED_ACCESS', 'ADVANTAGE_CONCEALED'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Confronta la tua teoria con quella di un altro giocatore prima della decisione.' }),
  mission({ missionType: 'QUESTION_PLAYER', category: 'OBSERVATION', eligibleRoles: scapegoatPool, targetType: 'PLAYER', targetConstraint: 'ANOTHER_PLAYER', allowedPhase: 'DELIBERATION', behavioralObjective: 'Chiedere chi altro ha ricevuto materiale BBL.', investigationPurpose: 'Mantenere il ruolo innocente socialmente utile alla verifica.', path: 'PATH_A', supportsDimensions: ['WHO'], relatedInformationUnitIds: ['s01-a-access-distinction'], relatedEvidenceContentKeys: ['ACCESS_COMPARISON'], supportedTableRefs: tables, completionOwner: 'STAFF_CONFIRMED', safetyConstraints: ['NO_SCRIPTED_DIALOGUE', 'NO_FORCED_FALSE_STATEMENT', 'NO_ROLE_DISCLOSURE', 'NO_UNRELEASED_EVIDENCE', 'NO_COERCION', 'NO_PERSONAL_DISCLOSURE', 'NO_PHYSICAL_CONTACT'], text: 'Chiedi chi altro ha ricevuto materiale BBL e confronta le risposte.' }),
])

function validateDefinition(definition: ScenarioMissionDefinition, graph: ScenarioInvestigationGraph, evidence: ScenarioPlayerEvidenceBlueprint): ScenarioMissionBlueprintViolation[] {
  const violations: ScenarioMissionBlueprintViolation[] = []
  const supportedTables = tablesForScenario(graph.source.templateId)
  if (!missionTypes.includes(definition.missionType)) violations.push('INVALID_MISSION_TYPE')
  if (!categories.includes(definition.category)) violations.push('INVALID_CATEGORY')
  if (definition.eligibleRoles.length < 2 || definition.eligibleRoles.some((role) => !roles.includes(role)) || new Set(definition.eligibleRoles).size !== definition.eligibleRoles.length) violations.push('INVALID_ROLE_POOL')
  if (!['PLAYER', 'TABLE', 'NONE'].includes(definition.targetType) || (definition.targetType === 'PLAYER' && definition.targetConstraint !== 'ANOTHER_PLAYER') || (definition.targetType === 'TABLE' && definition.targetConstraint !== 'ANOTHER_TABLE') || (definition.targetType === 'NONE' && definition.targetConstraint !== 'NONE')) violations.push('INVALID_TARGET')
  if (!phases.includes(definition.allowedPhase)) violations.push('INVALID_PHASE')
  if (!definition.behavioralObjective.trim() || !definition.investigationPurpose.trim() || definition.supportsDimensions.length === 0 || definition.supportsDimensions.length > 2 || definition.supportsDimensions.some((dimension) => !dimensions.includes(dimension))) violations.push('UNSUPPORTED_BEHAVIOR')
  if (definition.completionOwner !== 'STAFF_CONFIRMED' || definition.safetyConstraints.length === 0) violations.push('UNSUPPORTED_BEHAVIOR')
  if (unsafe.test(definition.text)) violations.push('UNSAFE_SOCIAL_PRESSURE', 'SCRIPTED_DIALOGUE')
  if (forcedFalse.test(definition.text)) violations.push('FORCED_FALSE_STATEMENT')
  if (roleLeak.test(definition.text) || /role|ruolo|playerId|gameId|fact|evidence|scenario|fingerprint/i.test(definition.text)) violations.push('ROLE_DISCLOSURE')
  if (directSolution.test(definition.text)) violations.push('DIRECT_SOLUTION')
  if (!definition.supportedTableRefs.every((table) => supportedTables.includes(table)) || definition.supportedTableRefs.length !== supportedTables.length) violations.push('INSUFFICIENT_TABLE_COVERAGE')
  const units = new Map(graph.units.map((unit) => [unit.unitId, unit]))
  const entries = evidence.entries.filter((entry) => definition.relatedInformationUnitIds.includes(entry.sourceInformationUnitId))
  if (definition.relatedInformationUnitIds.some((unitId) => !units.has(unitId))) violations.push('INVALID_INFORMATION_UNIT')
  if (definition.relatedEvidenceContentKeys.some((key) => !entries.some((entry) => entry.semantic.contentKey === key))) violations.push('INVALID_EVIDENCE_REF')
  if (entries.some((entry) => phases.indexOf(entry.earliestRelease) > phases.indexOf(definition.allowedPhase))) violations.push('UNRELEASED_EVIDENCE')
  return violations
}

function validateCatalog(definitions: readonly ScenarioMissionDefinition[], graph: ScenarioInvestigationGraph, evidence: ScenarioPlayerEvidenceBlueprint): readonly ScenarioMissionBlueprintViolation[] {
  const violations: ScenarioMissionBlueprintViolation[] = []
  if (definitions.length === 0) violations.push('EMPTY_CATALOG')
  const ids = new Set<string>()
  definitions.forEach((definition) => {
    const semanticMissionId = scenarioMissionSemanticId(definition)
    if (ids.has(semanticMissionId)) violations.push('DUPLICATE_SEMANTIC_MISSION')
    ids.add(semanticMissionId)
  })
  definitions.forEach((definition) => violations.push(...validateDefinition(definition, graph, evidence)))
  const paths = new Set(definitions.map((definition) => definition.path))
  if (!paths.has('PATH_A') || !paths.has('PATH_B') || !paths.has('SHARED')) violations.push('MISSING_PATH_COVERAGE')
  if (!definitions.some((definition) => definition.targetType === 'TABLE' && definition.targetConstraint === 'ANOTHER_TABLE')) violations.push('CROSS_TABLE_INTERACTION_MISSING')
  if (!definitions.every((definition) => definition.eligibleRoles.length >= 2)) violations.push('ROLE_EXPOSURE_PATTERN')
  return Object.freeze([...new Set(violations)])
}

export type ScenarioMissionBlueprintInput = Readonly<{ candidate: ScenarioAuthorityCandidate; graph: ScenarioInvestigationGraph; evidenceBlueprint: ScenarioPlayerEvidenceBlueprint; definitions?: readonly ScenarioMissionDefinition[] }>

export function createScenarioMissionBlueprint(input: ScenarioMissionBlueprintInput): ScenarioMissionBlueprintResult {
  const violations: ScenarioMissionBlueprintViolation[] = []
  if (input.candidate.state !== 'CANDIDATE_ONLY' || input.candidate.source.type !== 'BBL_SCENARIO') violations.push('CANDIDATE_INVALID')
  if (input.graph.gameId !== input.candidate.gameId || input.evidenceBlueprint.gameId !== input.graph.gameId || input.evidenceBlueprint.graphFingerprint !== input.graph.fingerprint) violations.push('LINEAGE_MISMATCH')
  if (input.graph.immutable !== true || validateScenarioInvestigationGraph(input.graph).length) violations.push('GRAPH_INVALID')
  if (input.evidenceBlueprint.immutable !== true || validateScenarioPlayerEvidenceBlueprint(input.evidenceBlueprint).length) violations.push('EVIDENCE_BLUEPRINT_INVALID')
  const definitions = input.definitions ?? s01Definitions
  violations.push(...validateCatalog(definitions, input.graph, input.evidenceBlueprint))
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })
  const entries = Object.freeze(definitions.map((definition) => {
    const { text, ...withoutText } = definition
    const presentation = { text, presentationVersion: SCENARIO_MISSION_PRESENTATION_VERSION }
    const identity = { ...withoutText, playerSafeContent: presentation }
    return freeze({ ...identity, semanticMissionId: scenarioMissionSemanticId(identity) })
  }).sort((first, second) => first.semanticMissionId.localeCompare(second.semanticMissionId)))
  const base: Omit<ScenarioMissionBlueprint, 'fingerprint'> = {
    schemaVersion: SCENARIO_MISSION_BLUEPRINT_SCHEMA, gameId: input.graph.gameId, scenarioCandidateFingerprint: input.candidate.scenarioFingerprint,
    graphFingerprint: input.graph.fingerprint, evidenceBlueprintFingerprint: input.evidenceBlueprint.fingerprint, contentVersion: SCENARIO_MISSION_PRESENTATION_VERSION,
    entries, supportedTableRefs: tablesForScenario(input.graph.source.templateId), pathCoverage: { pathA: true, pathB: true, shared: true }, crossTableInteractionRequired: true,
    completionOwner: 'STAFF_CONFIRMED', immutable: true,
  }
  return Object.freeze({ valid: true, blueprint: freeze({ ...base, fingerprint: scenarioMissionBlueprintFingerprint(base) }) })
}

export function createS01ScenarioMissionBlueprint(candidate: ScenarioAuthorityCandidate, graph: ScenarioInvestigationGraph, evidenceBlueprint: ScenarioPlayerEvidenceBlueprint): ScenarioMissionBlueprintResult {
  return createScenarioMissionBlueprint({ candidate, graph, evidenceBlueprint })
}

export function validateScenarioMissionBlueprint(blueprint: ScenarioMissionBlueprint): readonly ScenarioMissionBlueprintViolation[] {
  const { fingerprint, ...withoutFingerprint } = blueprint
  return scenarioMissionBlueprintFingerprint(withoutFingerprint) === fingerprint ? Object.freeze([]) : Object.freeze(['FINGERPRINT_INVALID'])
}

export function getS01ScenarioMissionDefinitions(): readonly ScenarioMissionDefinition[] { return s01Definitions }
