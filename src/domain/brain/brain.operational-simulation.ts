/** Offline v0.48 composition harness. All participants and behavior are synthetic policies. */
import { createCoreInvestigationLine, createDecoyInvestigationLine, createInvestigationPair } from './brain.investigation-line'
import { createFragmentGraph, type FragmentGraph } from './brain.fragment-graph'
import { createResilientEvidencePlan, type ResilientEvidencePlan } from './brain.resilient-evidence'
import { createTableEvidenceDistribution, createTableTopology, type TableEvidenceDistribution } from './brain.table-evidence-distribution'
import { createEvidenceReleasePlan, type EvidenceReleasePlan } from './brain.evidence-release'
import { recordPrivateSuspicion, type SuspicionDiaryState } from './brain.suspicion-diary'
import { createRumorInformation } from './brain.rumor-information'
import { createCompliceDecision, type CompliceChoice, type CompliceDecisionEffect } from './brain.complice-betrayal'
import { assignRoles, type RoleAssignmentInput } from './brain.roles'
import { derivePlayerGameProfile } from './brain.profile'
import type { MatchedTable } from './brain.matching'
import type { ControlledLieCandidate } from './brain.truth-seed.lie'
import type { TrustedTruthMaterial } from './brain.truth-seed.material'
import type { InvestigationPair } from './brain.investigation-line'
import type { GamePhase, PlayerGameProfile } from './brain.types'

export const OPERATIONAL_SIMULATION_POLICY_VERSION = 'operational-game-simulation-v0.48'
export const OPERATIONAL_SIMULATION_PROFILES = Object.freeze([
  'NORMAL_FLOW', 'LOW_CROSS_TABLE', 'PASSIVE_TABLE', 'HIGH_SUSPICION_CONVERGENCE', 'WRONG_DECOY_ANCHOR',
  'EARLY_LIAR_PRESSURE', 'LOW_DIARY_PARTICIPATION', 'COMPLICE_PROTECT', 'COMPLICE_BETRAY', 'NO_COMPLICE_ACTION',
] as const)
export type OperationalSimulationProfile = typeof OPERATIONAL_SIMULATION_PROFILES[number]
export type ReachabilityState = 'NOT_REACHABLE' | 'PARTIALLY_REACHABLE' | 'FULLY_REACHABLE'
export type OperationalOutcome = 'STRUCTURALLY_HEALTHY' | 'STRUCTURAL_DEADLOCK' | 'EARLY_SOLUTION_EXPOSURE' | 'INSUFFICIENT_CIRCULATION' | 'FALLBACK_REQUIRED'
export type OperationalCompliceStatus = 'NO_ACTION' | 'PROTECT' | 'BETRAY'
export type OperationalPhaseMetric = Readonly<{
  phase: Extract<GamePhase, 'INVESTIGATION' | 'DOUBT' | 'FINAL_THEORY'>
  fragmentsReleased: number
  fragmentsCirculated: number
  fragmentsAvailable: number
  configuredCumulativeFragments: number
  configuredCompletedDecisivePathIds: readonly string[]
  tablesParticipating: number
  activeDiaryEntries: number
  uniqueSuspects: number
  leadingInternalConcentration: number
  rumorTriggered: boolean
  rumorEventRef?: string
  compliceStatus: OperationalCompliceStatus
  compliceEffectRefs: readonly string[]
  reachableEvidencePaths: number
  decisiveReachability: ReachabilityState
}>
export type OperationalSimulationResult = Readonly<{
  gameId: string
  profile: OperationalSimulationProfile
  playerCount: 30
  tableCount: 5
  playersPerTable: 6
  outcome: OperationalOutcome
  firstPartialReachabilityPhase: GamePhase | null
  firstFullReachabilityPhase: GamePhase | null
  decoyPressurePhase: GamePhase | null
  liarPressurePhase: GamePhase | null
  coreEvidenceUsefulPhase: GamePhase | null
  finalReachablePathCount: number
  crossTableExchanges: number
  participatingTables: number
  rumorCount: number
  compliceAction: OperationalCompliceStatus
  deadlock: boolean
  earlySolutionExposure: boolean
  fallbackBaseGameValid: true
  singleTableCanSolve: boolean
  criticalTableCount: number
  productionInputsUnchanged: true
  releasePlanStatus: 'DECISIVE_RELEASE_ALLOWED'
  firstCoreReleasePhase: GamePhase | null
  firstDecoyReleasePhase: GamePhase | null
  decisivePathsCompletedBeforeFinalTheory: number
  decisivePathsCompletedAtFinalTheory: number
  rumorDisclosuresDeferred: number
  betrayDisclosuresDeferred: number
  phaseTrace: readonly OperationalPhaseMetric[]
  events: readonly Readonly<{ phase: GamePhase; eventRef: string; kind: 'RUMOR' | 'COMPLICE' }>[]
  fingerprint: string
}>
export type OperationalSimulationReport = Readonly<{
  policyVersion: string
  profiles: readonly OperationalSimulationResult[]
  fingerprint: string
  developmentReport: string
}>

type Fixture = Readonly<{ gameId: string; liarId: string; accompliceId: string; decoyId: string; profiles: readonly PlayerGameProfile[];
  roleInput: RoleAssignmentInput; selectedCandidate: Readonly<Record<string, unknown>>; roleAssignment: ReturnType<typeof assignRoles>; pair: InvestigationPair;
  graph: FragmentGraph; plan: ResilientEvidencePlan; distribution: TableEvidenceDistribution; releasePlan: EvidenceReleasePlan; tables: readonly MatchedTable[] }>
const tableIds = Object.freeze(['table-1', 'table-2', 'table-3', 'table-4', 'table-5'])
const truth = Object.freeze({ atomId: 'synthetic-city', key: 'city', value: 'Rome', valueType: 'STRING' as const, transformable: true })
type SyntheticAtom = Readonly<{ atomId: string; key: string; value: string; valueType: 'STRING'; transformable: boolean }>
function syntheticMaterial(gameId: string, playerId: string, atoms: readonly SyntheticAtom[]): TrustedTruthMaterial {
  const seed = `synthetic-seed-${playerId}`
  return { materialId: `synthetic-material-${playerId}`, gameId, playerId, truthSeedId: seed, sourceFingerprint: 'synthetic-source',
    atoms: atoms.map((atom, index) => ({ ...atom, sourceTruthSeedId: seed, trustOrigin: 'PLAYER_CONFIRMED' as const,
      provenance: { startOffset: index * 4, endOffset: index * 4 + 3 } })), safetyResolutionReference: 'synthetic-safety',
    eligibilityOutcome: 'ELIGIBLE', coreLieEligible: true, policyVersion: 'synthetic-v1', fingerprint: `synthetic-material-${playerId}` }
}
function createFixture(): Fixture {
  const gameId = 'simulation-v048'
  const tables: MatchedTable[] = tableIds.map((tableId, tableIndex) => ({ tableId,
    playerIds: Array.from({ length: 6 }, (_, seat) => `sim-p${tableIndex * 6 + seat + 1}`), score: 1,
    metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] }))
  const profiles = tables.flatMap((table) => table.playerIds.map((playerId) => derivePlayerGameProfile({ playerId,
    groupBehavior: 'warms_up', preferredGameStyle: 'mixed', participationComfort: 'medium', publicExposureComfort: 'medium' })))
  const roleInput: RoleAssignmentInput = { players: profiles, tables, config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 0 } }
  const roles = assignRoles(roleInput)
  if (roles.status === 'INVALID') throw Error(`synthetic Role Engine fixture invalid: ${roles.error}`)
  const liarId = roles.assignments.find((assignment) => assignment.role === 'LIAR')!.playerId
  const accompliceId = roles.assignments.find((assignment) => assignment.role === 'ACCOMPLICE')!.playerId
  const decoyId = profiles.find((player) => player.playerId !== liarId && player.playerId !== accompliceId)!.playerId
  const lieId = `controlled-lie:synthetic-seed-${liarId}:synthetic-city:VALUE_SUBSTITUTION:string:Paris`
  const lie: ControlledLieCandidate = { id: lieId, gameId, sourceTruthSeedId: `synthetic-seed-${liarId}`, sourcePlayerId: liarId,
    sourceAtomId: truth.atomId, truthAtom: truth, falseAtom: { ...truth, value: 'Paris' }, transformationKind: 'VALUE_SUBSTITUTION', fingerprint: lieId, status: 'DRAFT' }
  const candidate = { id: 'synthetic-selected-liar', gameId, scenarioDraftId: 'synthetic-draft', controlledLieId: lieId,
    sourceTruthSeedId: lie.sourceTruthSeedId, sourcePlayerId: liarId, requiredRole: 'LIAR' as const, roleBindingStatus: 'BOUND' as const,
    roleAssignmentReference: { playerId: liarId, role: 'LIAR' as const, compatibilityScore: 1 }, sourceAtomId: truth.atomId,
    transformationKind: 'VALUE_SUBSTITUTION' as const, truthAtom: truth, falseAtom: lie.falseAtom, fingerprint: 'synthetic-selected-liar' }
  const core = createCoreInvestigationLine({ gameId, selectedCandidate: candidate, trustedMaterial: syntheticMaterial(gameId, liarId, [truth,
    { atomId: 'synthetic-core-job', key: 'occupation', value: 'baker', valueType: 'STRING', transformable: false },
    { atomId: 'synthetic-core-hobby', key: 'hobby', value: 'chess', valueType: 'STRING', transformable: false }]), controlledLie: lie })
  const decoy = createDecoyInvestigationLine({ gameId, liarPlayerId: liarId, potentialScapegoatPlayerId: decoyId,
    trustedMaterial: syntheticMaterial(gameId, decoyId, [
      { atomId: 'synthetic-decoy-city', key: 'city', value: 'Milan', valueType: 'STRING', transformable: false },
      { atomId: 'synthetic-decoy-trade', key: 'trade', value: 'carpenter', valueType: 'STRING', transformable: false },
      { atomId: 'synthetic-decoy-hobby', key: 'hobby', value: 'chess', valueType: 'STRING', transformable: false },
    ]) })
  if (!core.valid || !decoy.valid) throw Error('synthetic line fixture invalid')
  const pairResult = createInvestigationPair({ coreLine: core.line, decoyLine: decoy.line, decisiveDimension: 'city' })
  if (!pairResult.valid) throw Error('synthetic pair fixture invalid')
  const graphResult = createFragmentGraph(pairResult.pair)
  if (!graphResult.valid) throw Error('synthetic graph fixture invalid')
  const planResult = createResilientEvidencePlan(pairResult.pair, graphResult.graph)
  if (!planResult.valid) throw Error('synthetic resilience fixture invalid')
  const topology = createTableTopology({ gameId, tableIds })
  if (!topology.valid) throw Error('synthetic topology fixture invalid')
  const distribution = createTableEvidenceDistribution(pairResult.pair, graphResult.graph, planResult.plan, topology.topology)
  if (!distribution.valid) throw Error('synthetic distribution fixture invalid')
  const releasePlan = createEvidenceReleasePlan({ pair: pairResult.pair, graph: graphResult.graph, plan: planResult.plan, distribution: distribution.distribution })
  if (!releasePlan.valid) throw Error('synthetic release plan invalid')
  return { gameId, liarId, accompliceId, decoyId, profiles, roleInput, selectedCandidate: candidate, roleAssignment: roles, pair: pairResult.pair, graph: graphResult.graph,
    plan: planResult.plan, distribution: distribution.distribution, releasePlan: releasePlan.plan, tables }
}
/** Synthetic fixture helper for contract tests; never used by production authority. */
export function createOperationalSimulationFixture(): Fixture { return createFixture() }
const stable = (value: unknown): string => JSON.stringify(value)
function digest(value: unknown): string {
  const source = stable(value); let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) { hash ^= BigInt(source.charCodeAt(index)); hash = BigInt.asUintN(64, hash * 1099511628211n) }
  return hash.toString(16).padStart(16, '0')
}
function phaseReleased(profile: OperationalSimulationProfile, phaseIndex: number, tableId: string): boolean {
  if (profile === 'PASSIVE_TABLE' && tableId === tableIds[0]) return false
  if (phaseIndex === 0) return tableId === tableIds[0] || tableId === tableIds[1]
  if (phaseIndex === 1) return tableId !== tableIds[4]
  return true
}
function exchangePermitted(profile: OperationalSimulationProfile, phaseIndex: number): boolean {
  return profile !== 'LOW_CROSS_TABLE' || phaseIndex === 2
}
function suspicionTarget(profile: OperationalSimulationProfile, phaseIndex: number, index: number, fixture: Fixture): string {
  if (profile === 'WRONG_DECOY_ANCHOR' && phaseIndex < 2) return fixture.decoyId
  if (profile === 'EARLY_LIAR_PRESSURE' && phaseIndex === 0) return fixture.liarId
  if (profile === 'HIGH_SUSPICION_CONVERGENCE') return fixture.decoyId
  return fixture.profiles[(index * 7 + phaseIndex * 3) % fixture.profiles.length]!.playerId
}
function makeDiaries(fixture: Fixture, profile: OperationalSimulationProfile, phase: GamePhase, phaseIndex: number): SuspicionDiaryState[] {
  const count = profile === 'LOW_DIARY_PARTICIPATION' ? 3 : profile === 'HIGH_SUSPICION_CONVERGENCE' ? 18 : 12
  const diaries: SuspicionDiaryState[] = []
  const active = fixture.profiles.filter((player) => player.playerId !== fixture.liarId && player.playerId !== fixture.decoyId)
  for (let index = 0; index < count; index += 1) {
    const actor = active[index]!
    let target = suspicionTarget(profile, phaseIndex, index, fixture)
    if (target === actor.playerId) target = fixture.profiles.find((player) => player.playerId !== actor.playerId)!.playerId
    const result = recordPrivateSuspicion({ gameId: fixture.gameId, phase, players: fixture.profiles.map((player) => ({ gameId: fixture.gameId, playerId: player.playerId, active: true })), playerId: actor.playerId, suspectPlayerId: target })
    if (!result.valid) throw Error(`simulation Diary policy invalid: ${result.violations.join(',')}`)
    diaries.push(result.diary)
  }
  return diaries
}
function selectedRoleAssignment(fixture: Fixture) { return assignRoles(fixture.roleInput) }
function rumorEvent(fixture: Fixture, phase: GamePhase, diaries: readonly SuspicionDiaryState[], profile: OperationalSimulationProfile, currentAccessibleFragmentRefs: readonly string[]) {
  const result = createRumorInformation({ gameId: fixture.gameId, phase, diaries, pair: fixture.pair, graph: fixture.graph, plan: fixture.plan, distribution: fixture.distribution,
    currentAccessibleFragmentRefs,
    policy: { version: 'simulation-rumor-v1', allowedPhases: ['INVESTIGATION', 'DOUBT'], minimumEligibleEntries: profile === 'LOW_DIARY_PARTICIPATION' ? 4 : 4,
      minimumTargetCount: 3, minimumConcentration: profile === 'HIGH_SUSPICION_CONVERGENCE' || profile === 'WRONG_DECOY_ANCHOR' || profile === 'EARLY_LIAR_PRESSURE' ? 0.5 : 0.7 } })
  if (!result.valid) throw Error(`simulation Rumor failed: ${result.violations.join(',')}`)
  return result
}
function compliceAction(profile: OperationalSimulationProfile): CompliceChoice | undefined {
  return profile === 'COMPLICE_PROTECT' ? 'PROTECT' : profile === 'COMPLICE_BETRAY' ? 'BETRAY' : undefined
}
function canReach(pathIds: readonly string[], available: ReadonlySet<string>) { return pathIds.every((id) => available.has(id)) }

export function simulateOperationalGame(profile: OperationalSimulationProfile): OperationalSimulationResult {
  const fixture = createFixture()
  const upstreamSnapshot = stable([fixture.pair, fixture.graph, fixture.plan, fixture.distribution, fixture.roleInput])
  const singleTableCanSolve = fixture.distribution.pathCoverage.some((coverage) => coverage.tablesAbleToSolveAlone.length > 0)
  const criticalTableCount = fixture.distribution.criticalTableIds.length
  const phaseNames = ['INVESTIGATION', 'DOUBT', 'FINAL_THEORY'] as const
  const diaries: SuspicionDiaryState[] = []
  const evidenceAtTables = new Map(fixture.graph.fragments.map((fragment) => [fragment.fragmentId, new Set<string>()]))
  const events: { phase: GamePhase; eventRef: string; kind: 'RUMOR' | 'COMPLICE' }[] = []
  const participatingTableIds = new Set<string>()
  const trace: OperationalPhaseMetric[] = []
  let exchanges = 0, rumorCount = 0, firstPartial: GamePhase | null = null, firstFull: GamePhase | null = null
  let decoyPressure: GamePhase | null = null, liarPressure: GamePhase | null = null, coreEvidenceUseful: GamePhase | null = null
  let firstCoreReleasePhase: GamePhase | null = null, firstDecoyReleasePhase: GamePhase | null = null
  let rumorDisclosuresDeferred = 0, betrayDisclosuresDeferred = 0
  let compliceStatus: OperationalCompliceStatus = 'NO_ACTION'
  let compliceEffect: CompliceDecisionEffect | undefined
  const roleAssignment = selectedRoleAssignment(fixture)
  for (let phaseIndex = 0; phaseIndex < phaseNames.length; phaseIndex += 1) {
    const phase = phaseNames[phaseIndex]!
    const assignedTables = new Set<string>()
    const newlyReleased: string[] = []
    let circulatedThisPhase = 0
    for (const assignment of fixture.distribution.assignments) {
      const stagedForPhase = true
      const configuredForPhase = fixture.releasePlan.releases[phaseIndex]!.cumulativeFragmentRefs.includes(assignment.fragmentId)
      if (configuredForPhase && stagedForPhase && phaseReleased(profile, phaseIndex, assignment.tableId) && !evidenceAtTables.get(assignment.fragmentId)!.has(assignment.tableId)) {
        evidenceAtTables.get(assignment.fragmentId)!.add(assignment.tableId); newlyReleased.push(assignment.fragmentId); assignedTables.add(assignment.tableId)
      }
    }
    if (exchangePermitted(profile, phaseIndex)) {
      let exchangeBudget = profile === 'LOW_CROSS_TABLE' ? 1 : Number.POSITIVE_INFINITY
      for (const holders of evidenceAtTables.values()) if (holders.size > 0 && exchangeBudget > 0) {
        const targets = tableIds.filter((tableId) => phaseReleased(profile, phaseIndex, tableId))
        for (const tableId of targets) if (!holders.has(tableId) && exchangeBudget > 0) {
          holders.add(tableId); circulatedThisPhase += 1; exchanges += 1; exchangeBudget -= 1
        }
        targets.forEach((tableId) => assignedTables.add(tableId))
      }
    }
    diaries.push(...makeDiaries(fixture, profile, phase, phaseIndex))
    const phaseDiaries = diaries.filter((diary) => diary.activeSuspicion.phase === phase)
    if (decoyPressure === null && phaseDiaries.some((diary) => diary.activeSuspicion.suspectPlayerId === fixture.decoyId)) decoyPressure = phase
    if (liarPressure === null && phaseDiaries.some((diary) => diary.activeSuspicion.suspectPlayerId === fixture.liarId)) liarPressure = phase
    const currentlyAccessible = [...evidenceAtTables].filter(([, holders]) => holders.size > 0).map(([id]) => id)
    const rumor = rumorEvent(fixture, phase, phaseDiaries, profile, currentlyAccessible)
    if (rumor.assessment.status === 'TRIGGERED' && !rumor.event) rumorDisclosuresDeferred += 1
    if (rumor.event) {
      if (!rumor.event.fragmentRefs.every((id) => fixture.graph.fragments.some((fragment) => fragment.fragmentId === id))) throw Error('Rumor emitted non-canonical fragment reference')
      rumorCount += 1; events.push({ phase, eventRef: rumor.event.fingerprint, kind: 'RUMOR' })
      for (const fragmentId of rumor.event.fragmentRefs) for (const tableId of rumor.event.tableRefs) {
        const holders = evidenceAtTables.get(fragmentId)!
        if (!holders.has(tableId)) { holders.add(tableId); circulatedThisPhase += 1; exchanges += 1 }
      }
      rumor.event.tableRefs.forEach((id) => assignedTables.add(id))
    }
    if (phase === 'DOUBT' && compliceAction(profile)) {
      const action = compliceAction(profile)!
      const decision = createCompliceDecision({ gameId: fixture.gameId, playerId: fixture.accompliceId, phase, choice: action,
        gamePlayers: fixture.profiles.map((player) => ({ gameId: fixture.gameId, playerId: player.playerId, active: true })),
        roleAssignmentInput: fixture.roleInput, authoritativeRoleAssignment: roleAssignment, pair: fixture.pair, graph: fixture.graph, plan: fixture.plan, distribution: fixture.distribution,
        currentAccessibleFragmentRefs: currentlyAccessible })
      if (!decision.valid) throw Error(`simulation Complice policy invalid: ${decision.violations.join(',')}`)
      if (action === 'BETRAY' && decision.effect.fragmentRefs.length === 0) betrayDisclosuresDeferred += 1
      if (!decision.effect.fragmentRefs.every((id) => fixture.graph.fragments.some((fragment) => fragment.fragmentId === id))) throw Error('Complice emitted non-canonical fragment reference')
      compliceStatus = action; compliceEffect = decision.effect; events.push({ phase, eventRef: decision.effect.fingerprint, kind: 'COMPLICE' })
      for (const fragmentId of decision.effect.fragmentRefs) for (const tableId of decision.effect.tableRefs) {
        const holders = evidenceAtTables.get(fragmentId)!
        if (!holders.has(tableId)) { holders.add(tableId); circulatedThisPhase += 1; exchanges += 1 }
      }
      decision.effect.tableRefs.forEach((id) => assignedTables.add(id))
    }
    assignedTables.forEach((id) => participatingTableIds.add(id))
    const globalAvailable = new Set([...evidenceAtTables].filter(([, holders]) => holders.size > 0).map(([id]) => id))
    const paths = fixture.plan.evidencePaths.filter((path) => canReach(path.fragmentIds, globalAvailable))
    const decisiveFragments = fixture.graph.fragments.filter((fragment) => fragment.decisive).map((fragment) => fragment.fragmentId)
    const decisiveCount = decisiveFragments.filter((id) => globalAvailable.has(id)).length
    if (coreEvidenceUseful === null && fixture.graph.fragments.some((fragment) => fragment.line === 'CORE' && globalAvailable.has(fragment.fragmentId))) coreEvidenceUseful = phase
    const configuredCoverage = fixture.releasePlan.phaseCoverage[phaseIndex]!
    if (firstCoreReleasePhase === null && configuredCoverage.cumulativeFragmentRefs.some(id => fixture.graph.fragments.find(f => f.fragmentId === id)?.line === 'CORE')) firstCoreReleasePhase = phase
    if (firstDecoyReleasePhase === null && configuredCoverage.cumulativeFragmentRefs.some(id => fixture.graph.fragments.find(f => f.fragmentId === id)?.line === 'DECOY')) firstDecoyReleasePhase = phase
    const state: ReachabilityState = paths.length > 0 || decisiveCount > 0 ? (decisiveCount >= 2 ? 'FULLY_REACHABLE' : 'PARTIALLY_REACHABLE') : 'NOT_REACHABLE'
    if (state === 'PARTIALLY_REACHABLE' && firstPartial === null) firstPartial = phase
    if (state === 'FULLY_REACHABLE' && firstFull === null) firstFull = phase
    const counts = new Map<string, number>()
    for (const diary of phaseDiaries) counts.set(diary.activeSuspicion.suspectPlayerId, (counts.get(diary.activeSuspicion.suspectPlayerId) ?? 0) + 1)
    const leading = Math.max(0, ...counts.values())
    const leakedByEvent = (rumor.event?.fragmentRefs ?? []).length >= 2 && decisiveFragments.every((id) => (rumor.event?.fragmentRefs ?? []).includes(id))
      || (compliceEffect?.fragmentRefs.length ?? 0) >= 2 && decisiveFragments.every((id) => compliceEffect!.fragmentRefs.includes(id))
    trace.push(Object.freeze({ phase, fragmentsReleased: newlyReleased.length, fragmentsCirculated: circulatedThisPhase, fragmentsAvailable: globalAvailable.size,
      tablesParticipating: assignedTables.size, configuredCumulativeFragments: configuredCoverage.cumulativeFragmentRefs.length, configuredCompletedDecisivePathIds: configuredCoverage.completedDecisivePathIds, activeDiaryEntries: phaseDiaries.length, uniqueSuspects: counts.size, leadingInternalConcentration: phaseDiaries.length ? leading / phaseDiaries.length : 0,
      rumorTriggered: rumor.assessment.status === 'TRIGGERED', ...(rumor.event ? { rumorEventRef: rumor.event.fingerprint } : {}),
      compliceStatus: phase === 'DOUBT' ? compliceStatus : 'NO_ACTION', compliceEffectRefs: Object.freeze(compliceEffect?.fragmentRefs ?? []),
      reachableEvidencePaths: paths.length, decisiveReachability: leakedByEvent ? 'FULLY_REACHABLE' : state }))
  }
  const last = trace.at(-1)!
  const deadlock = firstFull === null && last.reachableEvidencePaths === 0
  const earlySolutionExposure = trace.slice(0, -1).some((phase) => phase.decisiveReachability === 'FULLY_REACHABLE')
  const available = new Set([...evidenceAtTables].filter(([, holders]) => holders.size > 0).map(([id]) => id))
  const distributedPath = fixture.plan.evidencePaths.some((path) => canReach(path.fragmentIds, available))
  const outcome: OperationalOutcome = earlySolutionExposure ? 'EARLY_SOLUTION_EXPOSURE' : deadlock ? 'STRUCTURAL_DEADLOCK'
    : profile === 'LOW_CROSS_TABLE' && !distributedPath ? 'INSUFFICIENT_CIRCULATION' : 'STRUCTURALLY_HEALTHY'
  if (stable([fixture.pair, fixture.graph, fixture.plan, fixture.distribution, fixture.roleInput]) !== upstreamSnapshot) throw Error('Simulation mutated production inputs')
  const identity = { gameId: fixture.gameId, profile, playerCount: 30 as const, tableCount: 5 as const, playersPerTable: 6 as const, outcome, firstPartialReachabilityPhase: firstPartial,
    decoyPressurePhase: decoyPressure, liarPressurePhase: liarPressure, coreEvidenceUsefulPhase: coreEvidenceUseful,
    firstFullReachabilityPhase: firstFull, finalReachablePathCount: last.reachableEvidencePaths, crossTableExchanges: exchanges,
    participatingTables: participatingTableIds.size,
    rumorCount, compliceAction: compliceStatus, deadlock, earlySolutionExposure, fallbackBaseGameValid: true as const, singleTableCanSolve,
    criticalTableCount, productionInputsUnchanged: true as const, releasePlanStatus: 'DECISIVE_RELEASE_ALLOWED' as const, firstCoreReleasePhase, firstDecoyReleasePhase,
    decisivePathsCompletedBeforeFinalTheory: trace.slice(0, -1).at(-1)?.reachableEvidencePaths ?? 0, decisivePathsCompletedAtFinalTheory: last.reachableEvidencePaths, rumorDisclosuresDeferred, betrayDisclosuresDeferred, phaseTrace: trace, events }
  const result = Object.freeze({ ...identity, phaseTrace: Object.freeze(trace), events: Object.freeze(events.map((event) => Object.freeze(event))), fingerprint: `operational-simulation:${digest({ policyVersion: OPERATIONAL_SIMULATION_POLICY_VERSION, ...identity })}` })
  return result
}

export function evaluateOperationalGameProfiles(): OperationalSimulationReport {
  const profiles = Object.freeze(OPERATIONAL_SIMULATION_PROFILES.map(simulateOperationalGame))
  const identity = { policyVersion: OPERATIONAL_SIMULATION_POLICY_VERSION, profiles: profiles.map((item) => ({ profile: item.profile, outcome: item.outcome,
    decoyPressurePhase: item.decoyPressurePhase, liarPressurePhase: item.liarPressurePhase, coreEvidenceUsefulPhase: item.coreEvidenceUsefulPhase,
    firstPartialReachabilityPhase: item.firstPartialReachabilityPhase, firstFullReachabilityPhase: item.firstFullReachabilityPhase,
    finalReachablePathCount: item.finalReachablePathCount, crossTableExchanges: item.crossTableExchanges, participatingTables: item.participatingTables,
    rumorCount: item.rumorCount, compliceAction: item.compliceAction, deadlock: item.deadlock, earlySolutionExposure: item.earlySolutionExposure,
    singleTableCanSolve: item.singleTableCanSolve, criticalTableCount: item.criticalTableCount, fingerprint: item.fingerprint })) }
  const report = profiles.map((item) => `${item.profile}: ${item.outcome}; decoy=${item.decoyPressurePhase ?? 'never'}; liar=${item.liarPressurePhase ?? 'never'}; core=${item.coreEvidenceUsefulPhase ?? 'never'}; partial=${item.firstPartialReachabilityPhase ?? 'never'}; full=${item.firstFullReachabilityPhase ?? 'never'}; paths=${item.finalReachablePathCount}; exchanges=${item.crossTableExchanges}; rumor=${item.rumorCount}; complice=${item.compliceAction}`).join('\n')
  return Object.freeze({ policyVersion: OPERATIONAL_SIMULATION_POLICY_VERSION, profiles, fingerprint: `operational-report:${digest(identity)}`,
    developmentReport: `NORMAL_FLOW\n${report}\nThis simulation validates composition of game mechanics, not real human behavior or fun.` })
}
