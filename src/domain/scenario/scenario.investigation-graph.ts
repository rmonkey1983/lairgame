import type { ScenarioAuthorityCandidate } from './scenario.authority-candidate'
import { S01_LA_BUSTA_APERTA } from './scenario.canonical'
import type { ScenarioFact, ScenarioFactRef } from './scenario.types'
import type {
  InvestigationInformationUnit,
  InvestigationRuntimePlan,
  ReconstructionDimension,
  ScenarioDistributionPlan,
  ScenarioInvestigationPhase,
  ScenarioReleasePlan,
  ScenarioResiliencePlan,
} from './scenario.downstream-contracts'

export const SCENARIO_INVESTIGATION_GRAPH_SCHEMA = 'scenario-investigation-graph-v0.67B'
export const SCENARIO_SECRET_RECONSTRUCTION_TARGET = 'SCENARIO_SECRET_RECONSTRUCTION'

export type ScenarioInvestigationClaim =
  | 'RESERVED_MATERIAL_EXISTS'
  | 'AUTHORIZED_MATERIAL_INTERACTION'
  | 'UNAUTHORIZED_SECRET_ACCESS'
  | 'ACCESS_AUTHORITY_DISTINCTION'
  | 'INFORMATION_ADVANTAGE_EXISTS'
  | 'LIAR_POSSESSED_ADVANTAGE'
  | 'ADVANTAGE_SUPPORTS_CONCEALMENT'
  | 'LIAR_IS_SECRET_ACTOR'

export type ScenarioGraphUnit = Readonly<InvestigationInformationUnit & {
  claim: ScenarioInvestigationClaim
  sourceRefs: readonly Readonly<{ sourceKind: 'BBL_SCENARIO'; factRef: ScenarioFactRef; valueSelector?: string }>[]
}>

export type ScenarioGraphDerivationType =
  | 'RULE_APPLICATION'
  | 'AUTHORIZATION_COMPARISON'
  | 'ADVANTAGE_LINK'
  | 'ACTOR_ATTRIBUTION'

export type ScenarioGraphDerivation = Readonly<{
  derivationId: string
  type: ScenarioGraphDerivationType
  sourceUnitIds: readonly string[]
  sourceFactRefs: readonly ScenarioFactRef[]
  supportedDimensions: readonly ReconstructionDimension[]
  claim: ScenarioInvestigationClaim
}>

export type ScenarioInvestigationPath = Readonly<{
  pathId: string
  label: 'ACCESS_AUTHORIZATION' | 'INFORMATION_ADVANTAGE'
  informationUnitIds: readonly string[]
  derivationIds: readonly string[]
  supports: readonly ReconstructionDimension[]
  decisiveUnitIds: readonly string[]
  independenceGroup: string
  completeReconstructionReachable: boolean
}>

export type ScenarioInvestigationTarget = Readonly<{
  targetKind: typeof SCENARIO_SECRET_RECONSTRUCTION_TARGET
  dimensions: readonly ['WHO', 'WHAT', 'WHY']
  targetFingerprint: string
}>

export type ScenarioInvestigationGraph = Readonly<{
  schemaVersion: typeof SCENARIO_INVESTIGATION_GRAPH_SCHEMA
  graphId: string
  gameId: string
  candidateFingerprint: string
  source: Readonly<{ type: 'BBL_SCENARIO'; templateId: string; templateVersion: number }>
  factRefs: readonly ScenarioFactRef[]
  target: ScenarioInvestigationTarget
  units: readonly ScenarioGraphUnit[]
  derivations: readonly ScenarioGraphDerivation[]
  paths: readonly ScenarioInvestigationPath[]
  fingerprint: string
  immutable: true
}>

export type ScenarioInvestigationGraphOutputs = Readonly<{
  graph: ScenarioInvestigationGraph
  resiliencePlan: ScenarioResiliencePlan
  distributionPlan: ScenarioDistributionPlan
  releasePlan: ScenarioReleasePlan
  runtimePlan: InvestigationRuntimePlan
}>

export type ScenarioInvestigationGraphViolation =
  | 'CANDIDATE_INVALID'
  | 'SOURCE_MISMATCH'
  | 'UNKNOWN_FACT_REF'
  | 'PRIVATE_ACCOMPLICE_KNOWLEDGE'
  | 'UNIT_INVALID'
  | 'UNSUPPORTED_DERIVATION'
  | 'DERIVATION_CYCLE'
  | 'PATH_INVALID'
  | 'MISSING_WHO_PATH'
  | 'MISSING_WHAT_PATH'
  | 'MISSING_WHY_PATH'
  | 'SINGLE_FRAGILE_PATH'
  | 'FULL_ANSWER_IN_SINGLE_UNIT'
  | 'FALSE_SCAPEGOAT_GUILT'
  | 'EARLY_COMPLETE_RECONSTRUCTION'
  | 'FINAL_RECONSTRUCTION_UNREACHABLE'
  | 'OUTPUT_INVALID'
  | 'FINGERPRINT_INVALID'

export type ScenarioInvestigationGraphResult = Readonly<
  | { valid: true; value: ScenarioInvestigationGraphOutputs }
  | { valid: false; violations: readonly ScenarioInvestigationGraphViolation[] }
>

type UnitInput = Omit<ScenarioGraphUnit, 'sourceRefs'> & { sourceRefs: readonly ScenarioGraphUnit['sourceRefs'][number][] }
export type ScenarioInvestigationGraphInput = Readonly<{
  candidate: ScenarioAuthorityCandidate
  target: Omit<ScenarioInvestigationTarget, 'targetFingerprint'>
  units: readonly UnitInput[]
  derivations: readonly ScenarioGraphDerivation[]
  paths: readonly ScenarioInvestigationPath[]
}>

const dimensions = ['WHO', 'WHAT', 'WHY'] as const
const phases: readonly ScenarioInvestigationPhase[] = ['DISCOVERY', 'COMPARISON', 'PRESSURE', 'DELIBERATION']
const phaseIndex = (phase: ScenarioInvestigationPhase): number => phases.indexOf(phase)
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

const ref = (factId: string): ScenarioFactRef => Object.freeze({ type: 'SCENARIO_FACT' as const, factId })
const unique = <T>(values: readonly T[]): readonly T[] => Object.freeze([...new Set(values)])

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach((nested) => deepFreeze(nested))
    Object.freeze(value)
  }
  return value
}

function canonicalGraph(value: Omit<ScenarioInvestigationGraph, 'fingerprint'>): unknown {
  const canonicalUnit = (unit: ScenarioGraphUnit) => ({ unitId: unit.unitId, sourceRefs: unit.sourceRefs, strength: unit.strength, reasoningContribution: unit.reasoningContribution, decisive: unit.decisive, release: unit.release, claim: unit.claim })
  const canonicalDerivation = (derivation: ScenarioGraphDerivation) => ({ derivationId: derivation.derivationId, type: derivation.type, sourceUnitIds: derivation.sourceUnitIds, sourceFactRefs: derivation.sourceFactRefs, supportedDimensions: derivation.supportedDimensions, claim: derivation.claim })
  const canonicalPath = (path: ScenarioInvestigationPath) => ({ pathId: path.pathId, label: path.label, informationUnitIds: path.informationUnitIds, derivationIds: path.derivationIds, supports: path.supports, decisiveUnitIds: path.decisiveUnitIds, independenceGroup: path.independenceGroup, completeReconstructionReachable: path.completeReconstructionReachable })
  return {
    schemaVersion: value.schemaVersion,
    graphId: value.graphId,
    gameId: value.gameId,
    candidateFingerprint: value.candidateFingerprint,
    source: value.source,
    factRefs: [...value.factRefs].sort((a, b) => a.factId.localeCompare(b.factId)),
    target: value.target,
    units: [...value.units].sort((a, b) => a.unitId.localeCompare(b.unitId)).map(canonicalUnit),
    derivations: [...value.derivations].sort((a, b) => a.derivationId.localeCompare(b.derivationId)).map(canonicalDerivation),
    paths: [...value.paths].sort((a, b) => a.pathId.localeCompare(b.pathId)).map(canonicalPath),
  }
}

export function scenarioInvestigationGraphFingerprint(value: Omit<ScenarioInvestigationGraph, 'fingerprint'>): string {
  return `scenario-investigation-graph:${digest(canonicalGraph(value))}`
}

function factMap(candidate: ScenarioAuthorityCandidate): Map<string, ScenarioFact> {
  return new Map(candidate.truth.facts.map((fact) => [fact.factId, fact]))
}

function factRefsOf(units: readonly ScenarioGraphUnit[], derivations: readonly ScenarioGraphDerivation[]): readonly ScenarioFactRef[] {
  const byFactId = new Map<string, ScenarioFactRef>()
  for (const factRef of [
    ...units.flatMap((unit) => unit.sourceRefs.filter((source): source is ScenarioGraphUnit['sourceRefs'][number] & { sourceKind: 'BBL_SCENARIO' } => source.sourceKind === 'BBL_SCENARIO').map(({ factRef }) => factRef)),
    ...derivations.flatMap((derivation) => derivation.sourceFactRefs),
  ]) byFactId.set(factRef.factId, factRef)
  return Object.freeze([...byFactId.values()].sort((a, b) => a.factId.localeCompare(b.factId)))
}

function hasDimension(values: readonly ReconstructionDimension[], dimension: ReconstructionDimension): boolean {
  return values.includes(dimension)
}

function hasFullAnswer(values: readonly ReconstructionDimension[]): boolean {
  return dimensions.every((dimension) => hasDimension(values, dimension))
}

function validatesDerivation(derivation: ScenarioGraphDerivation, units: Map<string, ScenarioGraphUnit>, facts: Map<string, ScenarioFact>): boolean {
  if (!derivation.derivationId || !derivation.type || derivation.sourceUnitIds.length === 0 || derivation.sourceFactRefs.length === 0 || derivation.supportedDimensions.length === 0) return false
  if (derivation.sourceUnitIds.some((unitId) => !units.has(unitId)) || derivation.sourceFactRefs.some((source) => !facts.has(source.factId))) return false
  if (new Set(derivation.supportedDimensions).size !== derivation.supportedDimensions.length || derivation.supportedDimensions.some((dimension) => !dimensions.includes(dimension))) return false
  if (!['RESERVED_MATERIAL_EXISTS', 'AUTHORIZED_MATERIAL_INTERACTION', 'UNAUTHORIZED_SECRET_ACCESS', 'ACCESS_AUTHORITY_DISTINCTION', 'INFORMATION_ADVANTAGE_EXISTS', 'LIAR_POSSESSED_ADVANTAGE', 'ADVANTAGE_SUPPORTS_CONCEALMENT', 'LIAR_IS_SECRET_ACTOR'].includes(derivation.claim)) return false
  if (derivation.type === 'AUTHORIZATION_COMPARISON' && !derivation.sourceFactRefs.some((source) => source.factId === 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION' || source.factId === 'F10_ACCESS_IS_DISTINGUISHABLE')) return false
  if (derivation.type === 'ADVANTAGE_LINK' && !derivation.sourceFactRefs.some((source) => ['F05_EARLY_GAME_INFORMATION_DEFINED', 'F06_LIAR_OBTAINS_ADVANTAGE', 'F05_ORGANIZER_MESSAGE_EXISTS', 'F06_LIAR_RECEIVES_INSTRUCTION'].includes(source.factId))) return false
  if (derivation.type === 'ACTOR_ATTRIBUTION' && !derivation.sourceFactRefs.some((source) => ['F03_LIAR_OPENS_EARLY', 'F04_LIAR_READS_CONTENT', 'F06_LIAR_OBTAINS_ADVANTAGE'].includes(source.factId))) return false
  return true
}

function hasCycle(derivations: readonly ScenarioGraphDerivation[]): boolean {
  const graph = new Map<string, readonly string[]>(derivations.map((derivation) => [derivation.derivationId, derivation.sourceUnitIds]))
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true
    if (visited.has(id)) return false
    visiting.add(id)
    for (const source of graph.get(id) ?? []) if (graph.has(source) && visit(source)) return true
    visiting.delete(id)
    visited.add(id)
    return false
  }
  return derivations.some(({ derivationId }) => visit(derivationId))
}

function validateGraphInput(input: ScenarioInvestigationGraphInput): readonly ScenarioInvestigationGraphViolation[] {
  const violations: ScenarioInvestigationGraphViolation[] = []
  const facts = factMap(input.candidate)
  const units = new Map(input.units.map((unit) => [unit.unitId, unit]))
  const derivations = new Map(input.derivations.map((derivation) => [derivation.derivationId, derivation]))
  if (input.candidate.state !== 'CANDIDATE_ONLY' || input.candidate.source.type !== 'BBL_SCENARIO') violations.push('CANDIDATE_INVALID')
  if (input.target.targetKind !== SCENARIO_SECRET_RECONSTRUCTION_TARGET || stable(input.target.dimensions) !== stable(dimensions)) violations.push('SOURCE_MISMATCH')
  if (new Set(input.units.map((unit) => unit.unitId)).size !== input.units.length || input.units.some((unit) => !unit.unitId || unit.sourceRefs.length === 0)) violations.push('UNIT_INVALID')
  for (const unit of input.units) {
    if (unit.sourceRefs.some((source) => source.sourceKind !== 'BBL_SCENARIO' || !facts.has(source.factRef.factId))) violations.push('UNKNOWN_FACT_REF')
    if (unit.sourceRefs.some((source) => {
      const fact = facts.get(source.factRef.factId)
      return fact?.source.type === 'ROLE_BOUND_EVENT' && fact.source.role === 'ACCOMPLICE'
    })) violations.push('PRIVATE_ACCOMPLICE_KNOWLEDGE')
    if (unit.strength === 'NOISE' && unit.decisive) violations.push('UNIT_INVALID')
    if (hasFullAnswer(unit.reasoningContribution)) violations.push('FULL_ANSWER_IN_SINGLE_UNIT')
    if (unit.claim === 'UNAUTHORIZED_SECRET_ACCESS' && unit.sourceRefs.every((source) => source.factRef.factId.startsWith('F08') || source.factRef.factId.startsWith('F09'))) violations.push('FALSE_SCAPEGOAT_GUILT')
  }
  for (const derivation of input.derivations) {
    if (derivation.claim === 'UNAUTHORIZED_SECRET_ACCESS' && derivation.sourceFactRefs.every((source) => source.factId.startsWith('F08') || source.factId.startsWith('F09'))) violations.push('FALSE_SCAPEGOAT_GUILT')
    if (derivation.sourceFactRefs.some((source) => {
      const fact = facts.get(source.factId)
      return fact?.source.type === 'ROLE_BOUND_EVENT' && fact.source.role === 'ACCOMPLICE'
    })) violations.push('PRIVATE_ACCOMPLICE_KNOWLEDGE')
  }
  if (derivations.size !== input.derivations.length || input.derivations.some((derivation) => !validatesDerivation(derivation, units, facts))) violations.push('UNSUPPORTED_DERIVATION')
  if (hasCycle(input.derivations)) violations.push('DERIVATION_CYCLE')
  const validPaths = input.paths.filter((path) => path.informationUnitIds.every((unitId) => units.has(unitId)) && path.derivationIds.every((id) => derivations.has(id)) && path.decisiveUnitIds.every((id) => path.informationUnitIds.includes(id)))
  if (validPaths.length !== input.paths.length || new Set(input.paths.map((path) => path.pathId)).size !== input.paths.length) violations.push('PATH_INVALID')
  if (!input.paths.some((path) => path.supports.includes('WHO'))) violations.push('MISSING_WHO_PATH')
  if (!input.paths.some((path) => path.supports.includes('WHAT'))) violations.push('MISSING_WHAT_PATH')
  if (!input.paths.some((path) => path.supports.includes('WHY'))) violations.push('MISSING_WHY_PATH')
  if (input.paths.length < 2 || new Set(input.paths.map((path) => path.independenceGroup)).size < 2) violations.push('SINGLE_FRAGILE_PATH')
  const groups = new Set(input.paths.map((path) => path.independenceGroup))
  if (groups.size < 2 || input.paths.some((path) => path.decisiveUnitIds.length === 0)) violations.push('SINGLE_FRAGILE_PATH')
  const independentPaths = [...input.paths].filter((path, index, paths) => paths.some((other, otherIndex) => otherIndex > index && other.independenceGroup !== path.independenceGroup
    && path.decisiveUnitIds.some((unitId) => other.decisiveUnitIds.includes(unitId))))
  if (independentPaths.length > 0) violations.push('SINGLE_FRAGILE_PATH')
  if (!input.paths.some((path) => path.completeReconstructionReachable && hasFullAnswer(path.supports))) violations.push('FINAL_RECONSTRUCTION_UNREACHABLE')
  const earliestByPhase = new Map(phases.map((phase) => [phase, input.units.filter((unit) => phaseIndex(unit.release.earliest) <= phaseIndex(phase)).map((unit) => unit.unitId)]))
  for (const phase of phases.slice(0, -1)) {
    const available = new Set(earliestByPhase.get(phase))
    if (input.paths.some((path) => path.completeReconstructionReachable && path.informationUnitIds.every((unitId) => available.has(unitId)))) violations.push('EARLY_COMPLETE_RECONSTRUCTION')
  }
  if (!input.paths.some((path) => path.completeReconstructionReachable && path.informationUnitIds.every((unitId) => input.units.find((unit) => unit.unitId === unitId)?.release.earliest === 'DELIBERATION' || phaseIndex(input.units.find((unit) => unit.unitId === unitId)?.release.earliest ?? 'DISCOVERY') <= phaseIndex('DELIBERATION')))) violations.push('FINAL_RECONSTRUCTION_UNREACHABLE')
  return unique(violations)
}

function buildOutputs(graph: ScenarioInvestigationGraph): ScenarioInvestigationGraphOutputs {
  const allDimensions = [...dimensions] as readonly ReconstructionDimension[]
  const paths = graph.paths.map((path) => ({ pathId: path.pathId, informationUnitIds: path.informationUnitIds, supports: path.supports, decisive: true as const, independenceGroup: path.independenceGroup }))
  const resilienceBase: Omit<ScenarioResiliencePlan, 'fingerprint'> = {
    gameId: graph.gameId, graphFingerprint: graph.fingerprint, paths, independentPathSets: [graph.paths.map((path) => path.pathId)], coveredDimensions: allDimensions,
    singlePointOfFailureUnitIds: [], finalReconstructionReachable: true, status: 'RESILIENT', immutable: true,
  }
  const resiliencePlan = deepFreeze({ ...resilienceBase, fingerprint: `scenario-resilience:${digest(resilienceBase)}` })
  const distributionBase: Omit<ScenarioDistributionPlan, 'fingerprint'> = {
    gameId: graph.gameId, resiliencePlanFingerprint: resiliencePlan.fingerprint,
    assignments: graph.units.map((unit, index) => ({ informationUnitId: unit.unitId, audience: { type: 'TABLE' as const, audienceRef: `SCENARIO_PATH_${index % 2 === 0 ? 'A' : 'B'}` } })),
    audienceCoverage: [], completeSolutionOwnedBySingleAudience: false, requiresCrossAudienceInteraction: true, decisiveInformationDistributed: true,
    scapegoatAmbiguityFactRefs: [ref('F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION'), ref('F09_SCAPEGOAT_ACTION_IS_NOT_SECRET'), ref('F10_ACCESS_IS_DISTINGUISHABLE')], immutable: true,
  }
  const distributionPlan = deepFreeze({ ...distributionBase, fingerprint: `scenario-distribution:${digest(distributionBase)}` })
  const unitConstraints = graph.units.map((unit) => ({ informationUnitId: unit.unitId, ...unit.release, decisive: unit.decisive }))
  const cumulativeExposure = phases.map((throughPhase) => {
    const exposed = graph.units.filter((unit) => phaseIndex(unit.release.earliest) <= phaseIndex(throughPhase)).map((unit) => unit.unitId)
    return { throughPhase, exposedUnitIds: exposed, exposedDimensions: [...new Set(graph.units.filter((unit) => exposed.includes(unit.unitId)).flatMap((unit) => unit.reasoningContribution))] as ReconstructionDimension[], completeReconstructionAvailable: throughPhase === 'DELIBERATION' }
  })
  const releaseBase: Omit<ScenarioReleasePlan, 'fingerprint'> = { gameId: graph.gameId, graphFingerprint: graph.fingerprint, resiliencePlanFingerprint: resiliencePlan.fingerprint, distributionPlanFingerprint: distributionPlan.fingerprint, unitConstraints, cumulativeExposure, earliestCompleteReconstructionPhase: 'DELIBERATION', completeReconstructionBeforeDeliberation: false, immutable: true }
  const releasePlan = deepFreeze({ ...releaseBase, fingerprint: `scenario-release:${digest(releaseBase)}` })
  const runtimeBase: Omit<InvestigationRuntimePlan, 'fingerprint'> = { gameId: graph.gameId, sourceKind: 'BBL_SCENARIO', sourceFingerprint: graph.fingerprint, target: { targetKind: SCENARIO_SECRET_RECONSTRUCTION_TARGET, targetFingerprint: graph.target.targetFingerprint, dimensions: allDimensions }, informationUnits: graph.units, decisivePaths: graph.paths.map((path) => ({ pathId: path.pathId, informationUnitIds: path.informationUnitIds, decisive: true })), distributionPlanRef: distributionPlan.fingerprint, releasePlanRef: releasePlan.fingerprint, immutable: true }
  const runtimePlan = deepFreeze({ ...runtimeBase, fingerprint: `scenario-runtime-plan:${digest(runtimeBase)}` })
  return deepFreeze({ graph, resiliencePlan, distributionPlan, releasePlan, runtimePlan })
}

export function createScenarioInvestigationGraph(input: ScenarioInvestigationGraphInput): ScenarioInvestigationGraphResult {
  const violations = validateGraphInput(input)
  if (violations.length) return Object.freeze({ valid: false as const, violations })
  const identity: Omit<ScenarioInvestigationGraph, 'fingerprint'> = {
    schemaVersion: SCENARIO_INVESTIGATION_GRAPH_SCHEMA,
    graphId: `scenario-graph:${input.candidate.source.templateId}:${input.candidate.source.templateVersion}:${input.candidate.gameId}`,
    gameId: input.candidate.gameId,
    candidateFingerprint: input.candidate.scenarioFingerprint,
    source: input.candidate.source,
    factRefs: factRefsOf(input.units as readonly ScenarioGraphUnit[], input.derivations), target: { ...input.target, targetFingerprint: `scenario-target:${digest(input.target)}` },
    units: input.units, derivations: input.derivations, paths: input.paths, immutable: true as const,
  }
  const graph = deepFreeze({ ...identity, fingerprint: scenarioInvestigationGraphFingerprint(identity), immutable: true as const })
  return Object.freeze({ valid: true as const, value: buildOutputs(graph) })
}

const unit = (unitId: string, claim: ScenarioInvestigationClaim, sourceRefs: readonly string[], strength: ScenarioGraphUnit['strength'], reasoningContribution: readonly ReconstructionDimension[], decisive: boolean, earliest: ScenarioInvestigationPhase, latest?: ScenarioInvestigationPhase): UnitInput => ({ unitId, claim, sourceRefs: sourceRefs.map((factId) => ({ sourceKind: 'BBL_SCENARIO' as const, factRef: ref(factId) })), strength, reasoningContribution, decisive, release: { earliest, latest } })

export function createS01ScenarioInvestigationGraph(candidate: ScenarioAuthorityCandidate): ScenarioInvestigationGraphResult {
  const units: readonly UnitInput[] = [
    unit('s01-a-context', 'RESERVED_MATERIAL_EXISTS', ['F01_RESERVED_ENVELOPE_EXISTS', 'F02_ENVELOPE_MUST_REMAIN_CLOSED'], 'SOFT', ['WHAT'], false, 'DISCOVERY'),
    unit('s01-a-authorized-scapegoat', 'AUTHORIZED_MATERIAL_INTERACTION', ['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET'], 'NOISE', ['WHO', 'WHAT'], false, 'DISCOVERY'),
    unit('s01-a-unauthorized-open', 'UNAUTHORIZED_SECRET_ACCESS', ['F02_ENVELOPE_MUST_REMAIN_CLOSED', 'F03_LIAR_OPENS_EARLY'], 'HARD', ['WHAT'], true, 'COMPARISON'),
    unit('s01-a-access-distinction', 'ACCESS_AUTHORITY_DISTINCTION', ['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE'], 'HARD', ['WHO', 'WHAT'], true, 'DELIBERATION', 'DELIBERATION'),
    unit('s01-a-concealment', 'ADVANTAGE_SUPPORTS_CONCEALMENT', ['F03_LIAR_OPENS_EARLY', 'F05_EARLY_GAME_INFORMATION_DEFINED', 'F07_ENVELOPE_RETURNED'], 'HARD', ['WHY'], true, 'DELIBERATION', 'DELIBERATION'),
    unit('s01-b-advantage-exists', 'INFORMATION_ADVANTAGE_EXISTS', ['F05_EARLY_GAME_INFORMATION_DEFINED'], 'SOFT', ['WHY'], false, 'DISCOVERY'),
    unit('s01-b-advantage-obtained', 'LIAR_POSSESSED_ADVANTAGE', ['F04_LIAR_READS_CONTENT', 'F06_LIAR_OBTAINS_ADVANTAGE'], 'HARD', ['WHO', 'WHY'], true, 'PRESSURE'),
    unit('s01-b-concealment', 'ADVANTAGE_SUPPORTS_CONCEALMENT', ['F06_LIAR_OBTAINS_ADVANTAGE', 'F07_ENVELOPE_RETURNED'], 'HARD', ['WHY'], true, 'PRESSURE'),
    unit('s01-b-actor', 'LIAR_IS_SECRET_ACTOR', ['F03_LIAR_OPENS_EARLY', 'F04_LIAR_READS_CONTENT', 'F06_LIAR_OBTAINS_ADVANTAGE'], 'HARD', ['WHO', 'WHAT'], true, 'DELIBERATION', 'DELIBERATION'),
  ]
  const derivations: readonly ScenarioGraphDerivation[] = [
    { derivationId: 's01-d-authority-comparison', type: 'AUTHORIZATION_COMPARISON', sourceUnitIds: ['s01-a-authorized-scapegoat', 's01-a-unauthorized-open'], sourceFactRefs: [ref('F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION'), ref('F09_SCAPEGOAT_ACTION_IS_NOT_SECRET'), ref('F10_ACCESS_IS_DISTINGUISHABLE')], supportedDimensions: ['WHO', 'WHAT'], claim: 'ACCESS_AUTHORITY_DISTINCTION' },
    { derivationId: 's01-d-liar-attribution', type: 'ACTOR_ATTRIBUTION', sourceUnitIds: ['s01-a-unauthorized-open', 's01-a-access-distinction'], sourceFactRefs: [ref('F03_LIAR_OPENS_EARLY'), ref('F10_ACCESS_IS_DISTINGUISHABLE')], supportedDimensions: ['WHO', 'WHAT'], claim: 'LIAR_IS_SECRET_ACTOR' },
    { derivationId: 's01-d-access-motive', type: 'ADVANTAGE_LINK', sourceUnitIds: ['s01-a-unauthorized-open', 's01-a-concealment'], sourceFactRefs: [ref('F03_LIAR_OPENS_EARLY'), ref('F05_EARLY_GAME_INFORMATION_DEFINED'), ref('F07_ENVELOPE_RETURNED')], supportedDimensions: ['WHY'], claim: 'ADVANTAGE_SUPPORTS_CONCEALMENT' },
    { derivationId: 's01-d-advantage-link', type: 'ADVANTAGE_LINK', sourceUnitIds: ['s01-b-advantage-exists', 's01-b-advantage-obtained'], sourceFactRefs: [ref('F05_EARLY_GAME_INFORMATION_DEFINED'), ref('F06_LIAR_OBTAINS_ADVANTAGE')], supportedDimensions: ['WHO', 'WHY'], claim: 'LIAR_POSSESSED_ADVANTAGE' },
    { derivationId: 's01-d-concealment', type: 'RULE_APPLICATION', sourceUnitIds: ['s01-b-advantage-obtained', 's01-b-concealment'], sourceFactRefs: [ref('F06_LIAR_OBTAINS_ADVANTAGE'), ref('F07_ENVELOPE_RETURNED')], supportedDimensions: ['WHAT', 'WHY'], claim: 'ADVANTAGE_SUPPORTS_CONCEALMENT' },
  ]
  const paths: readonly ScenarioInvestigationPath[] = [
    { pathId: 's01-path-access-authorization', label: 'ACCESS_AUTHORIZATION', informationUnitIds: ['s01-a-context', 's01-a-authorized-scapegoat', 's01-a-unauthorized-open', 's01-a-access-distinction', 's01-a-concealment'], derivationIds: ['s01-d-authority-comparison', 's01-d-liar-attribution', 's01-d-access-motive'], supports: ['WHO', 'WHAT', 'WHY'], decisiveUnitIds: ['s01-a-unauthorized-open', 's01-a-access-distinction', 's01-a-concealment'], independenceGroup: 'ACCESS_AUTHORIZATION', completeReconstructionReachable: true },
    { pathId: 's01-path-information-advantage', label: 'INFORMATION_ADVANTAGE', informationUnitIds: ['s01-b-advantage-exists', 's01-b-advantage-obtained', 's01-b-concealment', 's01-b-actor'], derivationIds: ['s01-d-advantage-link', 's01-d-concealment'], supports: ['WHO', 'WHAT', 'WHY'], decisiveUnitIds: ['s01-b-advantage-obtained', 's01-b-concealment', 's01-b-actor'], independenceGroup: 'INFORMATION_ADVANTAGE', completeReconstructionReachable: true },
  ]
  return createScenarioInvestigationGraph({ candidate, target: { targetKind: SCENARIO_SECRET_RECONSTRUCTION_TARGET, dimensions }, units, derivations, paths })
}

/** TEST02 uses the same graph contract with scenario-specific facts and release semantics. */
export function createTest02ScenarioInvestigationGraph(candidate: ScenarioAuthorityCandidate): ScenarioInvestigationGraphResult {
  const units: readonly UnitInput[] = [
    unit('s02-a-window', 'RESERVED_MATERIAL_EXISTS', ['F01_RESERVED_ENVELOPE_EXISTS', 'F02_ENVELOPE_NOT_VISIBLE_WINDOW'], 'SOFT', ['WHAT'], true, 'DISCOVERY'),
    unit('s02-a-luca-absence', 'UNAUTHORIZED_SECRET_ACCESS', ['F02_ENVELOPE_NOT_VISIBLE_WINDOW', 'F03_LIAR_OPENS_EARLY'], 'HARD', ['WHAT'], true, 'COMPARISON'),
    unit('s02-a-davide-repair', 'AUTHORIZED_MATERIAL_INTERACTION', ['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET'], 'NOISE', ['WHO', 'WHAT'], false, 'DISCOVERY'),
    unit('s02-a-access-distinction', 'ACCESS_AUTHORITY_DISTINCTION', ['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE'], 'HARD', ['WHO', 'WHAT'], true, 'DELIBERATION', 'DELIBERATION'),
    unit('s02-b-prior-knowledge', 'INFORMATION_ADVANTAGE_EXISTS', ['F05_ORGANIZER_MESSAGE_EXISTS'], 'SOFT', ['WHY'], false, 'PRESSURE'),
    unit('s02-b-organizer-message', 'LIAR_POSSESSED_ADVANTAGE', ['F04_LIAR_PRIOR_ORGANIZER_CONTACT', 'F06_LIAR_RECEIVES_INSTRUCTION'], 'HARD', ['WHO', 'WHY'], true, 'PRESSURE'),
    unit('s02-b-reseal', 'ADVANTAGE_SUPPORTS_CONCEALMENT', ['F03_LIAR_OPENS_EARLY', 'F05_ORGANIZER_MESSAGE_EXISTS', 'F07_ENVELOPE_RESEALED'], 'HARD', ['WHY'], true, 'DELIBERATION', 'DELIBERATION'),
  ]
  const derivations: readonly ScenarioGraphDerivation[] = [
    { derivationId: 's02-d-authority-comparison', type: 'AUTHORIZATION_COMPARISON', sourceUnitIds: ['s02-a-davide-repair', 's02-a-luca-absence'], sourceFactRefs: [ref('F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION'), ref('F09_SCAPEGOAT_ACTION_IS_NOT_SECRET'), ref('F10_ACCESS_IS_DISTINGUISHABLE')], supportedDimensions: ['WHO', 'WHAT'], claim: 'ACCESS_AUTHORITY_DISTINCTION' },
    { derivationId: 's02-d-luca-attribution', type: 'ACTOR_ATTRIBUTION', sourceUnitIds: ['s02-a-luca-absence', 's02-a-access-distinction'], sourceFactRefs: [ref('F03_LIAR_OPENS_EARLY'), ref('F10_ACCESS_IS_DISTINGUISHABLE')], supportedDimensions: ['WHO', 'WHAT'], claim: 'LIAR_IS_SECRET_ACTOR' },
    { derivationId: 's02-d-motive', type: 'ADVANTAGE_LINK', sourceUnitIds: ['s02-a-luca-absence', 's02-b-reseal'], sourceFactRefs: [ref('F03_LIAR_OPENS_EARLY'), ref('F05_ORGANIZER_MESSAGE_EXISTS'), ref('F07_ENVELOPE_RESEALED')], supportedDimensions: ['WHY'], claim: 'ADVANTAGE_SUPPORTS_CONCEALMENT' },
    { derivationId: 's02-d-message-link', type: 'ADVANTAGE_LINK', sourceUnitIds: ['s02-b-prior-knowledge', 's02-b-organizer-message'], sourceFactRefs: [ref('F05_ORGANIZER_MESSAGE_EXISTS'), ref('F06_LIAR_RECEIVES_INSTRUCTION')], supportedDimensions: ['WHO', 'WHY'], claim: 'LIAR_POSSESSED_ADVANTAGE' },
    { derivationId: 's02-d-concealment', type: 'RULE_APPLICATION', sourceUnitIds: ['s02-b-organizer-message', 's02-b-reseal'], sourceFactRefs: [ref('F06_LIAR_RECEIVES_INSTRUCTION'), ref('F07_ENVELOPE_RESEALED')], supportedDimensions: ['WHAT', 'WHY'], claim: 'ADVANTAGE_SUPPORTS_CONCEALMENT' },
  ]
  const paths: readonly ScenarioInvestigationPath[] = [
    { pathId: 's02-path-access', label: 'ACCESS_AUTHORIZATION', informationUnitIds: ['s02-a-window', 's02-a-davide-repair', 's02-a-luca-absence', 's02-a-access-distinction', 's02-a-window'], derivationIds: ['s02-d-authority-comparison', 's02-d-luca-attribution', 's02-d-motive'], supports: ['WHO', 'WHAT', 'WHY'], decisiveUnitIds: ['s02-a-luca-absence', 's02-a-access-distinction'], independenceGroup: 'ACCESS_AUTHORIZATION', completeReconstructionReachable: true },
    { pathId: 's02-path-information', label: 'INFORMATION_ADVANTAGE', informationUnitIds: ['s02-b-prior-knowledge', 's02-b-organizer-message', 's02-b-reseal'], derivationIds: ['s02-d-message-link', 's02-d-concealment'], supports: ['WHO', 'WHAT', 'WHY'], decisiveUnitIds: ['s02-b-organizer-message', 's02-b-reseal'], independenceGroup: 'INFORMATION_ADVANTAGE', completeReconstructionReachable: true },
  ]
  return createScenarioInvestigationGraph({ candidate, target: { targetKind: SCENARIO_SECRET_RECONSTRUCTION_TARGET, dimensions }, units, derivations, paths })
}

export function validateScenarioInvestigationGraph(graph: ScenarioInvestigationGraph): readonly ScenarioInvestigationGraphViolation[] {
  const candidateLike = { schemaVersion: 'scenario-authority-candidate-v0.66' as const, state: 'CANDIDATE_ONLY' as const, source: graph.source, gameId: graph.gameId, scenarioFingerprint: graph.candidateFingerprint, roleBindings: [], roleTruthRefs: { liar: { factIds: [], secret: true as const, motive: true as const }, accomplice: { factIds: [], secret: false }, scapegoat: { circumstance: '', innocent: true as const, factRefs: [] } }, immutable: true as const, truth: { facts: graph.factRefs.map((factRef) => ({ factId: factRef.factId, kind: 'WORLD_STATE' as const, semanticKey: factRef.factId, value: { type: 'ASSERTION' as const, value: true }, source: graph.source, visibility: 'INVESTIGATION' as const })), concealedActionFactId: '', actorPlayerId: '', secret: { type: 'UNAUTHORIZED_ACTION', action: '', target: '' }, gainedAdvantage: '', motive: { type: 'GAINED_UNFAIR_INFORMATION', concealedSecretType: 'UNAUTHORIZED_ACTION', reason: '' }, reconstruction: { type: SCENARIO_SECRET_RECONSTRUCTION_TARGET, who: { role: 'LIAR' as const, playerId: '' }, what: { fact: ref(graph.factRefs[0]?.factId ?? ''), event: '' }, why: { motiveType: 'GAINED_UNFAIR_INFORMATION' as const, explanation: '' } } } } as unknown as ScenarioAuthorityCandidate
  const input = { candidate: candidateLike, target: { targetKind: graph.target.targetKind, dimensions: graph.target.dimensions }, units: graph.units, derivations: graph.derivations, paths: graph.paths }
  const violations = validateGraphInput(input)
  const { fingerprint, ...withoutFingerprint } = graph
  if (!violations.length && scenarioInvestigationGraphFingerprint(withoutFingerprint) !== fingerprint) return ['FINGERPRINT_INVALID']
  return violations
}

export { S01_LA_BUSTA_APERTA }
