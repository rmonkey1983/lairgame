import type {
  InvestigationInformationUnit,
  ReconstructionDimension,
  ScenarioDistributionPlan,
  ScenarioInvestigationPhase,
  ScenarioReleasePlan,
} from './scenario.downstream-contracts'
import {
  SCENARIO_SECRET_RECONSTRUCTION_TARGET,
  validateScenarioInvestigationGraph,
  type ScenarioGraphUnit,
  type ScenarioInvestigationClaim,
  type ScenarioInvestigationGraph,
} from './scenario.investigation-graph'
import type { ScenarioFactRef } from './scenario.types'

export const SCENARIO_PLAYER_EVIDENCE_BLUEPRINT_SCHEMA = 'scenario-player-evidence-blueprint-v0.67C1'
export const SCENARIO_PLAYER_EVIDENCE_PRESENTATION_VERSION = 'it-v1'

export type ScenarioEvidencePathMembership = 'PATH_A' | 'PATH_B' | 'SHARED'
export type ScenarioEvidenceContentKey =
  | 'RESERVED_MATERIAL_EXISTS'
  | 'AUTHORIZED_MATERIAL_INTERACTION'
  | 'AUTHORIZED_ACCESS_CONTEXT'
  | 'UNAUTHORIZED_OPENING'
  | 'AUTHORIZED_ACCESS_DISTINCTION'
  | 'ACCESS_COMPARISON'
  | 'ADVANTAGE_EXISTS'
  | 'ADVANTAGE_OBTAINED'
  | 'ADVANTAGE_CONCEALED'
  | 'SAME_UNAUTHORIZED_ACCESS'
  | 'S02_INFORMATION_ENVELOPE_WINDOW'
  | 'S02_INFORMATION_LUCA_ABSENCE'
  | 'S02_INFORMATION_BARISTA_TAPE'
  | 'S02_INFORMATION_DAVIDE_TAPE'
  | 'S02_DOUBT_PRIOR_KNOWLEDGE'
  | 'S02_INFORMATION_ORGANIZER_MESSAGE'
  | 'S02_PROMPT_TIMELINE'
  | 'S02_DOUBT_MOTIVE'

export type ScenarioPlayerEvidenceSemantic = Readonly<{
  semanticEvidenceId: string
  contentKey: ScenarioEvidenceContentKey
  claim: ScenarioInvestigationClaim
  sourceInformationUnitId: string
  sourceScenarioFactRefs: readonly ScenarioFactRef[]
  reasoningContribution: readonly ReconstructionDimension[]
  decisive: boolean
  earliestRelease: ScenarioInvestigationPhase
  pathMembership: readonly ScenarioEvidencePathMembership[]
}>

export type ScenarioPlayerEvidenceEntry = Readonly<{
  evidenceId: string
  sourceInformationUnitId: string
  sourceScenarioFactRefs: readonly ScenarioFactRef[]
  structuralStrength: InvestigationInformationUnit['strength']
  reasoningContribution: readonly ReconstructionDimension[]
  decisive: boolean
  earliestRelease: ScenarioInvestigationPhase
  pathMembership: readonly ScenarioEvidencePathMembership[]
  semantic: ScenarioPlayerEvidenceSemantic
  playerSafeContent: Readonly<{ text: string; presentationVersion: string }>
  distributionEligibility: readonly Readonly<{ audienceRef: string }>[]
}>

export type ScenarioEvidenceCumulativeExposure = Readonly<{
  throughPhase: ScenarioInvestigationPhase
  exposedEvidenceIds: readonly string[]
  exposedDimensions: readonly ReconstructionDimension[]
  completeReconstructionAvailable: boolean
}>

export type ScenarioEvidenceDistributionReadiness = Readonly<{
  valid: true
  audienceRefs: readonly string[]
  pathARepresented: true
  pathBRepresented: true
  decisiveInformationSplit: true
  scapegoatAmbiguityAudienceCount: number
  noSingleAudienceOwnsCompleteSolution: true
  requiresCrossAudienceInteraction: true
  audienceCount: number
}>

export type ScenarioPlayerEvidenceBlueprint = Readonly<{
  schemaVersion: typeof SCENARIO_PLAYER_EVIDENCE_BLUEPRINT_SCHEMA
  gameId: string
  graphFingerprint: string
  contentVersion: string
  entries: readonly ScenarioPlayerEvidenceEntry[]
  cumulativeExposure: readonly ScenarioEvidenceCumulativeExposure[]
  distributionReadiness: ScenarioEvidenceDistributionReadiness
  fingerprint: string
  immutable: true
}>

export type ScenarioPlayerEvidenceBlueprintViolation =
  | 'GRAPH_INVALID'
  | 'GRAPH_LINEAGE_MISMATCH'
  | 'UNKNOWN_INFORMATION_UNIT'
  | 'MISSING_FACT_LINEAGE'
  | 'UNSUPPORTED_CONTENT_PROJECTION'
  | 'FICTIONAL_TESTIMONY'
  | 'INTERNAL_METADATA_IN_PLAYER_TEXT'
  | 'DIRECT_SOLUTION'
  | 'FALSE_SCAPEGOAT_IMPLICATION'
  | 'RELEASE_TOO_EARLY'
  | 'EARLY_CUMULATIVE_SOLVE'
  | 'FINAL_RECONSTRUCTION_UNREACHABLE'
  | 'DUPLICATE_SEMANTIC_EVIDENCE'
  | 'DISTRIBUTION_NOT_READY'
  | 'BLUEPRINT_FINGERPRINT_INVALID'

export type ScenarioPlayerEvidenceBlueprintResult = Readonly<
  | { valid: true; blueprint: ScenarioPlayerEvidenceBlueprint }
  | { valid: false; violations: readonly ScenarioPlayerEvidenceBlueprintViolation[] }
>

export type ScenarioPlayerEvidenceBlueprintInput = Readonly<{
  graph: ScenarioInvestigationGraph
  releasePlan: ScenarioReleasePlan
  distributionPlan: ScenarioDistributionPlan
  projections: readonly ScenarioPlayerEvidenceProjection[]
}>

export type ScenarioPlayerEvidenceProjection = Readonly<{
  sourceInformationUnitId: string
  contentKey: ScenarioEvidenceContentKey
  /** Partial projection of the source unit; the graph remains the authority for support. */
  sourceScenarioFactRefs?: readonly ScenarioFactRef[]
  pathMembership: readonly ScenarioEvidencePathMembership[]
  distributionAudienceRef?: string
  decisive?: boolean
  presentationVersion?: string
  text?: string
}>

const phases: readonly ScenarioInvestigationPhase[] = ['DISCOVERY', 'COMPARISON', 'PRESSURE', 'DELIBERATION']
const phaseIndex = (phase: ScenarioInvestigationPhase): number => phases.indexOf(phase)
const stable = (value: unknown): string => JSON.stringify(value)
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const unique = <T>(values: readonly T[]): readonly T[] => Object.freeze([...new Set(values)])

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

const canonicalText: Readonly<Record<ScenarioEvidenceContentKey, string>> = Object.freeze({
  RESERVED_MATERIAL_EXISTS: 'La busta riservata era presente prima dell’inizio e doveva restare chiusa fino al momento indicato.',
  AUTHORIZED_MATERIAL_INTERACTION: 'Una persona ha ricevuto e consultato materiale BBL autorizzato durante la partita.',
  AUTHORIZED_ACCESS_CONTEXT: 'Una persona ha ricevuto e consultato materiale BBL autorizzato durante la partita.',
  UNAUTHORIZED_OPENING: 'La busta riservata è stata aperta prima del momento autorizzato.',
  AUTHORIZED_ACCESS_DISTINCTION: 'L’interazione autorizzata riguardava materiale diverso dalla busta riservata.',
  ACCESS_COMPARISON: 'Gli accessi ai due materiali erano distinguibili per persona, materiale e autorizzazione.',
  ADVANTAGE_EXISTS: 'L’ordine di apertura della discussione del Round 1 conteneva un’informazione utile a prepararsi in anticipo.',
  ADVANTAGE_OBTAINED: 'Il contenuto riservato ha permesso a qualcuno di conoscere in anticipo l’ordine di apertura del Round 1.',
  ADVANTAGE_CONCEALED: 'Dopo l’accesso, la busta è stata riportata allo stato atteso, conservando l’informazione ottenuta.',
  SAME_UNAUTHORIZED_ACCESS: 'L’apertura anticipata della busta e l’accesso al suo contenuto fanno capo alla stessa azione non autorizzata.',
  S02_INFORMATION_ENVELOPE_WINDOW: 'La busta è rimasta fuori dalla vista tra le 20:16 e le 20:21.',
  S02_INFORMATION_LUCA_ABSENCE: 'Luca si è allontanato dal tavolo circa alle 20:16 ed è tornato pochi minuti dopo.',
  S02_INFORMATION_BARISTA_TAPE: 'Il barista ricorda di aver dato un piccolo pezzo di nastro adesivo a un ospite quella sera.',
  S02_INFORMATION_DAVIDE_TAPE: 'Davide ha chiesto del nastro, ma lo ha usato davanti ad altre persone per riparare qualcosa circa alle 20:11.',
  S02_DOUBT_PRIOR_KNOWLEDGE: 'Qualcuno sapeva dell’esistenza della busta prima che venisse mostrata agli altri ospiti.',
  S02_INFORMATION_ORGANIZER_MESSAGE: 'L’organizzatore aveva scritto prima della cena a una persona presente: “Se serve, sai già cosa fare.”',
  S02_PROMPT_TIMELINE: 'Scopri dove si trovavano Luca, Davide e Sara durante i cinque minuti in cui la busta non era visibile.',
  S02_DOUBT_MOTIVE: 'L’azione sulla busta potrebbe non essere stata motivata dalla curiosità.',
})

const keyClaims: Readonly<Record<ScenarioEvidenceContentKey, ScenarioInvestigationClaim>> = Object.freeze({
  RESERVED_MATERIAL_EXISTS: 'RESERVED_MATERIAL_EXISTS',
  AUTHORIZED_MATERIAL_INTERACTION: 'AUTHORIZED_MATERIAL_INTERACTION',
  AUTHORIZED_ACCESS_CONTEXT: 'AUTHORIZED_MATERIAL_INTERACTION',
  UNAUTHORIZED_OPENING: 'UNAUTHORIZED_SECRET_ACCESS',
  AUTHORIZED_ACCESS_DISTINCTION: 'ACCESS_AUTHORITY_DISTINCTION',
  ACCESS_COMPARISON: 'ACCESS_AUTHORITY_DISTINCTION',
  ADVANTAGE_EXISTS: 'INFORMATION_ADVANTAGE_EXISTS',
  ADVANTAGE_OBTAINED: 'LIAR_POSSESSED_ADVANTAGE',
  ADVANTAGE_CONCEALED: 'ADVANTAGE_SUPPORTS_CONCEALMENT',
  SAME_UNAUTHORIZED_ACCESS: 'LIAR_IS_SECRET_ACTOR',
  S02_INFORMATION_ENVELOPE_WINDOW: 'RESERVED_MATERIAL_EXISTS',
  S02_INFORMATION_LUCA_ABSENCE: 'UNAUTHORIZED_SECRET_ACCESS',
  S02_INFORMATION_BARISTA_TAPE: 'AUTHORIZED_MATERIAL_INTERACTION',
  S02_INFORMATION_DAVIDE_TAPE: 'AUTHORIZED_MATERIAL_INTERACTION',
  S02_DOUBT_PRIOR_KNOWLEDGE: 'INFORMATION_ADVANTAGE_EXISTS',
  S02_INFORMATION_ORGANIZER_MESSAGE: 'LIAR_POSSESSED_ADVANTAGE',
  S02_PROMPT_TIMELINE: 'ACCESS_AUTHORITY_DISTINCTION',
  S02_DOUBT_MOTIVE: 'ADVANTAGE_SUPPORTS_CONCEALMENT',
})

const unsafePlayerText = /(?:\b(?:CORE|DECOY|SHARED|HARD|SOFT|NOISE|LIAR|ACCOMPLICE|SCAPEGOAT|INVESTIGATOR|Brain|database|fingerprint|sourceKind|ScenarioFact|ScenarioInvestigation|testimony|testimonianza|metadata)\b|playerId|gameId|truth|package|FragmentGraph|ControlledLie|decisiveDimension)/i
const directSolution = /(?:\b(?:liar|bugiardo|complice|capro espiatorio)\b|player\s*[a-z0-9_-]+|ha aperto.*per|per conservare.*vantaggio)/i

function canonicalSemantic(value: Omit<ScenarioPlayerEvidenceSemantic, 'semanticEvidenceId'>): unknown {
  return {
    contentKey: value.contentKey,
    claim: value.claim,
    sourceInformationUnitId: value.sourceInformationUnitId,
    sourceScenarioFactRefs: [...value.sourceScenarioFactRefs].sort((a, b) => a.factId.localeCompare(b.factId)),
    reasoningContribution: value.reasoningContribution,
    decisive: value.decisive,
    earliestRelease: value.earliestRelease,
    pathMembership: value.pathMembership,
  }
}

export function scenarioPlayerEvidenceSemanticId(value: Omit<ScenarioPlayerEvidenceSemantic, 'semanticEvidenceId'>): string {
  return `scenario-player-evidence:${digest(canonicalSemantic(value))}`
}

function canonicalBlueprint(value: Omit<ScenarioPlayerEvidenceBlueprint, 'fingerprint'>): unknown {
  return {
    schemaVersion: value.schemaVersion,
    gameId: value.gameId,
    graphFingerprint: value.graphFingerprint,
    contentVersion: value.contentVersion,
    entries: [...value.entries].sort((a, b) => a.evidenceId.localeCompare(b.evidenceId)).map((entry) => ({
      evidenceId: entry.evidenceId,
      sourceInformationUnitId: entry.sourceInformationUnitId,
      sourceScenarioFactRefs: entry.sourceScenarioFactRefs,
      structuralStrength: entry.structuralStrength,
      reasoningContribution: entry.reasoningContribution,
      decisive: entry.decisive,
      earliestRelease: entry.earliestRelease,
      pathMembership: entry.pathMembership,
      semantic: entry.semantic,
      distributionEligibility: entry.distributionEligibility,
    })),
    cumulativeExposure: value.cumulativeExposure,
    distributionReadiness: value.distributionReadiness,
  }
}

export function scenarioPlayerEvidenceBlueprintFingerprint(value: Omit<ScenarioPlayerEvidenceBlueprint, 'fingerprint'>): string {
  return `scenario-player-evidence-blueprint:${digest(canonicalBlueprint(value))}`
}

function expectedText(projection: ScenarioPlayerEvidenceProjection): string {
  return canonicalText[projection.contentKey]
}

function sourceUnitsById(graph: ScenarioInvestigationGraph): Map<string, ScenarioGraphUnit> {
  return new Map(graph.units.map((unit) => [unit.unitId, unit]))
}

function pathMembershipFor(graph: ScenarioInvestigationGraph, unitId: string): readonly ScenarioEvidencePathMembership[] {
  const membership: ScenarioEvidencePathMembership[] = []
  const paths = graph.paths.filter((path) => path.informationUnitIds.includes(unitId))
  if (paths.some((path) => path.label === 'ACCESS_AUTHORIZATION')) membership.push('PATH_A')
  if (paths.some((path) => path.label === 'INFORMATION_ADVANTAGE')) membership.push('PATH_B')
  if (paths.length > 1) membership.push('SHARED')
  return Object.freeze(membership)
}

function validateDistribution(
  graph: ScenarioInvestigationGraph,
  distributionPlan: ScenarioDistributionPlan,
  entries: readonly ScenarioPlayerEvidenceEntry[],
): { valid: true; readiness: ScenarioEvidenceDistributionReadiness } | { valid: false } {
  const assignments = new Map(distributionPlan.assignments.map((assignment) => [assignment.informationUnitId, assignment.audience.audienceRef]))
  const audienceFor = (entry: ScenarioPlayerEvidenceEntry): string | undefined => entry.distributionEligibility[0]?.audienceRef ?? assignments.get(entry.sourceInformationUnitId)
  const allAssigned = entries.every((entry) => assignments.has(entry.sourceInformationUnitId) && audienceFor(entry))
  const audienceRefs = unique(entries.map(audienceFor).filter((value): value is string => Boolean(value)))
  const pathA = entries.filter((entry) => entry.pathMembership.includes('PATH_A'))
  const pathB = entries.filter((entry) => entry.pathMembership.includes('PATH_B'))
  const pathADecisiveAudiences = unique(pathA.filter((entry) => entry.decisive).map(audienceFor).filter((value): value is string => Boolean(value)))
  const pathBDecisiveAudiences = unique(pathB.filter((entry) => entry.decisive).map(audienceFor).filter((value): value is string => Boolean(value)))
  const decisiveRefs = unique(entries.filter((entry) => entry.decisive).map(audienceFor).filter((value): value is string => Boolean(value)))
  const scapegoatRefs = unique(entries.filter((entry) => entry.sourceScenarioFactRefs.some(({ factId }) => ['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE'].includes(factId))).map(audienceFor).filter((value): value is string => Boolean(value)))
  const ownsCompletePath = graph.paths.some((path) => audienceRefs.some((audienceRef) => path.informationUnitIds.every((unitId) => entries.filter((entry) => audienceFor(entry) === audienceRef).some((entry) => entry.sourceInformationUnitId === unitId))))
  const ownsCompleteScapegoatChain = audienceRefs.some((audienceRef) => ['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE'].every((factId) => entries.some((entry) => audienceFor(entry) === audienceRef && entry.sourceScenarioFactRefs.some((ref) => ref.factId === factId))))
  const expectedAudienceCount = graph.source.templateId === 'S02' ? 2 : 5
  if (!allAssigned || distributionPlan.completeSolutionOwnedBySingleAudience || !distributionPlan.requiresCrossAudienceInteraction || !distributionPlan.decisiveInformationDistributed
    || audienceRefs.length !== expectedAudienceCount || pathA.length === 0 || pathB.length === 0 || pathADecisiveAudiences.length < 2 || pathBDecisiveAudiences.length < 2 || decisiveRefs.length < 2 || scapegoatRefs.length < 2 || ownsCompletePath || ownsCompleteScapegoatChain) return { valid: false }
  return { valid: true, readiness: { valid: true, audienceRefs, pathARepresented: true, pathBRepresented: true, decisiveInformationSplit: true, scapegoatAmbiguityAudienceCount: scapegoatRefs.length, noSingleAudienceOwnsCompleteSolution: true, requiresCrossAudienceInteraction: true, audienceCount: expectedAudienceCount } }
}

function cumulativeExposure(graph: ScenarioInvestigationGraph, entries: readonly ScenarioPlayerEvidenceEntry[]): readonly ScenarioEvidenceCumulativeExposure[] {
  return Object.freeze(phases.map((throughPhase) => {
    const available = entries.filter((entry) => phaseIndex(entry.earliestRelease) <= phaseIndex(throughPhase))
    const exposedIds = available.map((entry) => entry.evidenceId)
    const exposedDimensions = unique(available.flatMap((entry) => entry.reasoningContribution)) as readonly ReconstructionDimension[]
    const complete = graph.paths.some((path) => path.completeReconstructionReachable && path.informationUnitIds.every((unitId) => available.some((entry) => entry.sourceInformationUnitId === unitId)))
    return Object.freeze({ throughPhase, exposedEvidenceIds: Object.freeze(exposedIds), exposedDimensions, completeReconstructionAvailable: complete })
  }))
}

function validateCumulativeExposure(exposure: readonly ScenarioEvidenceCumulativeExposure[]): ScenarioPlayerEvidenceBlueprintViolation[] {
  const violations: ScenarioPlayerEvidenceBlueprintViolation[] = []
  const beforeDeliberation = exposure.filter((boundary) => boundary.throughPhase !== 'DELIBERATION')
  if (beforeDeliberation.some((boundary) => boundary.completeReconstructionAvailable)) violations.push('EARLY_CUMULATIVE_SOLVE')
  if (!exposure.find((boundary) => boundary.throughPhase === 'DELIBERATION' && boundary.completeReconstructionAvailable)) violations.push('FINAL_RECONSTRUCTION_UNREACHABLE')
  return violations
}

export function createScenarioPlayerEvidenceBlueprint(input: ScenarioPlayerEvidenceBlueprintInput): ScenarioPlayerEvidenceBlueprintResult {
  const violations: ScenarioPlayerEvidenceBlueprintViolation[] = []
  const graphViolations = validateScenarioInvestigationGraph(input.graph)
  if (graphViolations.length) violations.push('GRAPH_INVALID')
  if (input.releasePlan.graphFingerprint !== input.graph.fingerprint || input.distributionPlan.gameId !== input.graph.gameId) violations.push('GRAPH_LINEAGE_MISMATCH')
  if (input.graph.target.targetKind !== SCENARIO_SECRET_RECONSTRUCTION_TARGET) violations.push('GRAPH_LINEAGE_MISMATCH')
  const units = sourceUnitsById(input.graph)
  const assignments = new Map(input.distributionPlan.assignments.map((assignment) => [assignment.informationUnitId, assignment.audience.audienceRef]))
  const entries: ScenarioPlayerEvidenceEntry[] = []
  const semanticIds = new Set<string>()
  for (const projection of input.projections) {
    const unit = units.get(projection.sourceInformationUnitId)
    if (!unit) { violations.push('UNKNOWN_INFORMATION_UNIT'); continue }
    if (!unit.sourceRefs.length || unit.sourceRefs.some((source) => source.sourceKind !== 'BBL_SCENARIO' || !nonEmpty(source.factRef.factId))) { violations.push('MISSING_FACT_LINEAGE'); continue }
    const text = projection.text ?? expectedText(projection)
    const claim = keyClaims[projection.contentKey]
    const expectedCoverage = unit.reasoningContribution
    const membership = projection.pathMembership.length ? projection.pathMembership : pathMembershipFor(input.graph, unit.unitId)
    const bblSources = unit.sourceRefs.filter((source): source is ScenarioGraphUnit['sourceRefs'][number] & { sourceKind: 'BBL_SCENARIO' } => source.sourceKind === 'BBL_SCENARIO')
    const sourceScenarioFactRefs = projection.sourceScenarioFactRefs ?? bblSources.map((source) => source.factRef)
    const allowedFactIds = new Set(bblSources.map((source) => source.factRef.factId))
    if (!sourceScenarioFactRefs.length || sourceScenarioFactRefs.some((source) => !allowedFactIds.has(source.factId))) violations.push('MISSING_FACT_LINEAGE')
    const decisive = projection.decisive ?? unit.decisive
    const semanticBase: Omit<ScenarioPlayerEvidenceSemantic, 'semanticEvidenceId'> = { contentKey: projection.contentKey, claim, sourceInformationUnitId: unit.unitId, sourceScenarioFactRefs, reasoningContribution: expectedCoverage, decisive, earliestRelease: unit.release.earliest, pathMembership: membership }
    const semanticEvidenceId = scenarioPlayerEvidenceSemanticId(semanticBase)
    if (semanticIds.has(semanticEvidenceId)) violations.push('DUPLICATE_SEMANTIC_EVIDENCE')
    semanticIds.add(semanticEvidenceId)
    const supportedPartialClaim = unit.unitId === 's01-a-access-distinction' && projection.contentKey === 'AUTHORIZED_ACCESS_CONTEXT'
      && sourceScenarioFactRefs.every(({ factId }) => factId === 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION')
    if ((claim !== unit.claim && !supportedPartialClaim) || text !== expectedText(projection)) violations.push('UNSUPPORTED_CONTENT_PROJECTION')
    if (/testimonianza|testimony/i.test(text)) violations.push('FICTIONAL_TESTIMONY')
    if (unsafePlayerText.test(text)) violations.push('INTERNAL_METADATA_IN_PLAYER_TEXT')
    if (directSolution.test(text) || unit.reasoningContribution.length === 3) violations.push('DIRECT_SOLUTION')
    if (projection.contentKey === 'UNAUTHORIZED_OPENING' && bblSources.every((source) => ['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET'].includes(source.factRef.factId))) violations.push('FALSE_SCAPEGOAT_IMPLICATION')
    if (phaseIndex(unit.release.earliest) < phaseIndex(input.releasePlan.unitConstraints.find((constraint) => constraint.informationUnitId === unit.unitId)?.earliest ?? unit.release.earliest)) violations.push('RELEASE_TOO_EARLY')
    const audienceRef = projection.distributionAudienceRef ?? assignments.get(unit.unitId)
    if (!audienceRef) violations.push('DISTRIBUTION_NOT_READY')
    const semantic: ScenarioPlayerEvidenceSemantic = { ...semanticBase, semanticEvidenceId }
    entries.push(freeze({ evidenceId: semanticEvidenceId, sourceInformationUnitId: unit.unitId, sourceScenarioFactRefs: semantic.sourceScenarioFactRefs, structuralStrength: unit.strength, reasoningContribution: unit.reasoningContribution, decisive, earliestRelease: unit.release.earliest, pathMembership: membership, semantic, playerSafeContent: { text, presentationVersion: projection.presentationVersion ?? SCENARIO_PLAYER_EVIDENCE_PRESENTATION_VERSION }, distributionEligibility: audienceRef ? [{ audienceRef }] : [] }))
  }
  const canonicalEntries = Object.freeze([...entries].sort((a, b) => a.evidenceId.localeCompare(b.evidenceId)))
  const distribution = validateDistribution(input.graph, input.distributionPlan, canonicalEntries)
  if (!distribution.valid) violations.push('DISTRIBUTION_NOT_READY')
  const exposure = cumulativeExposure(input.graph, canonicalEntries)
  violations.push(...validateCumulativeExposure(exposure))
  if (canonicalEntries.length === 0 || new Set(canonicalEntries.map((entry) => entry.sourceInformationUnitId)).size !== input.graph.units.length) violations.push('FINAL_RECONSTRUCTION_UNREACHABLE')
  if (violations.length || !distribution.valid) {
    const finalViolations: readonly ScenarioPlayerEvidenceBlueprintViolation[] = violations.length ? violations : ['DISTRIBUTION_NOT_READY']
    return Object.freeze({ valid: false, violations: unique(finalViolations) })
  }
  const identity: Omit<ScenarioPlayerEvidenceBlueprint, 'fingerprint'> = { schemaVersion: SCENARIO_PLAYER_EVIDENCE_BLUEPRINT_SCHEMA, gameId: input.graph.gameId, graphFingerprint: input.graph.fingerprint, contentVersion: SCENARIO_PLAYER_EVIDENCE_PRESENTATION_VERSION, entries: canonicalEntries, cumulativeExposure: exposure, distributionReadiness: distribution.readiness, immutable: true }
  return Object.freeze({ valid: true, blueprint: freeze({ ...identity, fingerprint: scenarioPlayerEvidenceBlueprintFingerprint(identity) }) })
}

export function createS01ScenarioPlayerEvidenceBlueprint(graph: ScenarioInvestigationGraph, releasePlan: ScenarioReleasePlan, distributionPlan: ScenarioDistributionPlan): ScenarioPlayerEvidenceBlueprintResult {
  const mapping: Readonly<Record<string, ScenarioEvidenceContentKey>> = Object.freeze({
    's01-a-context': 'RESERVED_MATERIAL_EXISTS',
    's01-a-authorized-scapegoat': 'AUTHORIZED_MATERIAL_INTERACTION',
    's01-a-unauthorized-open': 'UNAUTHORIZED_OPENING',
    's01-a-concealment': 'ADVANTAGE_CONCEALED',
    's01-b-advantage-exists': 'ADVANTAGE_EXISTS',
    's01-b-advantage-obtained': 'ADVANTAGE_OBTAINED',
    's01-b-concealment': 'ADVANTAGE_CONCEALED',
    's01-b-actor': 'SAME_UNAUTHORIZED_ACCESS',
  })
  const audienceByUnit: Readonly<Record<string, string>> = Object.freeze({
    's01-a-context': 'SCENARIO_TABLE_1', 's01-a-authorized-scapegoat': 'SCENARIO_TABLE_2', 's01-a-unauthorized-open': 'SCENARIO_TABLE_3', 's01-a-concealment': 'SCENARIO_TABLE_5',
    's01-b-advantage-exists': 'SCENARIO_TABLE_1', 's01-b-advantage-obtained': 'SCENARIO_TABLE_4', 's01-b-concealment': 'SCENARIO_TABLE_5', 's01-b-actor': 'SCENARIO_TABLE_3',
  })
  const projections = graph.units.flatMap((unit) => {
    if (unit.unitId === 's01-a-access-distinction') {
      return [
        { sourceInformationUnitId: unit.unitId, contentKey: 'AUTHORIZED_ACCESS_CONTEXT' as const, sourceScenarioFactRefs: [{ type: 'SCENARIO_FACT' as const, factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION' }], distributionAudienceRef: 'SCENARIO_TABLE_2', decisive: false, pathMembership: pathMembershipFor(graph, unit.unitId) },
        { sourceInformationUnitId: unit.unitId, contentKey: 'ACCESS_COMPARISON' as const, sourceScenarioFactRefs: [{ type: 'SCENARIO_FACT' as const, factId: 'F10_ACCESS_IS_DISTINGUISHABLE' }], distributionAudienceRef: 'SCENARIO_TABLE_4', pathMembership: pathMembershipFor(graph, unit.unitId) },
      ]
    }
    return [{ sourceInformationUnitId: unit.unitId, contentKey: mapping[unit.unitId] ?? 'RESERVED_MATERIAL_EXISTS', distributionAudienceRef: audienceByUnit[unit.unitId], pathMembership: pathMembershipFor(graph, unit.unitId) }]
  })
  return createScenarioPlayerEvidenceBlueprint({ graph, releasePlan, distributionPlan, projections })
}

export function createTest02ScenarioPlayerEvidenceBlueprint(graph: ScenarioInvestigationGraph, releasePlan: ScenarioReleasePlan, distributionPlan: ScenarioDistributionPlan): ScenarioPlayerEvidenceBlueprintResult {
  const projections: readonly ScenarioPlayerEvidenceProjection[] = [
    { sourceInformationUnitId: 's02-a-window', contentKey: 'S02_INFORMATION_ENVELOPE_WINDOW', distributionAudienceRef: 'SCENARIO_TABLE_1', pathMembership: pathMembershipFor(graph, 's02-a-window') },
    { sourceInformationUnitId: 's02-a-luca-absence', contentKey: 'S02_INFORMATION_LUCA_ABSENCE', distributionAudienceRef: 'SCENARIO_TABLE_2', pathMembership: pathMembershipFor(graph, 's02-a-luca-absence') },
    { sourceInformationUnitId: 's02-a-davide-repair', contentKey: 'S02_INFORMATION_BARISTA_TAPE', distributionAudienceRef: 'SCENARIO_TABLE_1', pathMembership: pathMembershipFor(graph, 's02-a-davide-repair') },
    { sourceInformationUnitId: 's02-a-davide-repair', contentKey: 'S02_INFORMATION_DAVIDE_TAPE', sourceScenarioFactRefs: [{ type: 'SCENARIO_FACT', factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION' }], distributionAudienceRef: 'SCENARIO_TABLE_2', decisive: false, pathMembership: pathMembershipFor(graph, 's02-a-davide-repair') },
    { sourceInformationUnitId: 's02-b-prior-knowledge', contentKey: 'S02_DOUBT_PRIOR_KNOWLEDGE', distributionAudienceRef: 'SCENARIO_TABLE_1', pathMembership: pathMembershipFor(graph, 's02-b-prior-knowledge') },
    { sourceInformationUnitId: 's02-b-organizer-message', contentKey: 'S02_INFORMATION_ORGANIZER_MESSAGE', distributionAudienceRef: 'SCENARIO_TABLE_2', pathMembership: pathMembershipFor(graph, 's02-b-organizer-message') },
    { sourceInformationUnitId: 's02-a-access-distinction', contentKey: 'S02_PROMPT_TIMELINE', sourceScenarioFactRefs: [{ type: 'SCENARIO_FACT', factId: 'F10_ACCESS_IS_DISTINGUISHABLE' }], distributionAudienceRef: 'SCENARIO_TABLE_2', pathMembership: pathMembershipFor(graph, 's02-a-access-distinction') },
    { sourceInformationUnitId: 's02-b-reseal', contentKey: 'S02_DOUBT_MOTIVE', distributionAudienceRef: 'SCENARIO_TABLE_1', pathMembership: pathMembershipFor(graph, 's02-b-reseal') },
  ]
  return createScenarioPlayerEvidenceBlueprint({ graph, releasePlan, distributionPlan, projections })
}

export function validateScenarioPlayerEvidenceBlueprint(blueprint: ScenarioPlayerEvidenceBlueprint): readonly ScenarioPlayerEvidenceBlueprintViolation[] {
  const { fingerprint, ...withoutFingerprint } = blueprint
  return scenarioPlayerEvidenceBlueprintFingerprint(withoutFingerprint) === fingerprint ? Object.freeze([]) : Object.freeze(['BLUEPRINT_FINGERPRINT_INVALID'])
}
