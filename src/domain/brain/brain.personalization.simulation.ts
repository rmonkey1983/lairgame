/**
 * v0.40A developer-only evaluation harness. It has no runtime, persistence or
 * provider dependency and deliberately returns aggregate metrics only.
 */
import { createTruthSeed, type TruthAtom, type TruthSeedInput } from './brain.truth-seed'
import { createTruthSeedInterpretationProposal, TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, type ProposedTruthAtom, type TruthSeedInterpretationStatus } from './brain.truth-seed.interpretation'
import { evaluateTruthSeedInterpretation } from './brain.truth-seed.acceptance'
import { resolveTruthSeedConfirmation } from './brain.truth-seed.confirmation'
import { createPlayerSafetyAttestation, resolveTruthSeedSafety } from './brain.truth-seed.safety-resolution'
import { assessTruthSeedEligibility, createTruthSeedSafetyAssessment, type TruthSeedSafetySignal } from './brain.truth-seed.safety'
import { createTrustedTruthMaterial, getControlledLieSourceAtoms, type TrustedTruthMaterial } from './brain.truth-seed.material'
import { createControlledLieCandidate } from './brain.truth-seed.lie'
import { compilePreGameScenario, type ScenarioLieSlot, type ScenarioSkeletonReference } from './brain.scenario-compiler'
import { bindPersonalizedScenarioToLiar } from './brain.scenario-role-binding'
import { validatePersonalizedScenarioIntegrity, type ScenarioIntegrityResult } from './brain.scenario-integrity'
import { derivePlayerGameProfile } from './brain.profile'
import type { RoleAssignmentInput } from './brain.roles'
import { buildPersonalizationCandidatePool, type PersonalizationChainResult, type PersonalizationCandidatePool } from './brain.personalization-pool'
import { selectPersonalizationCandidate } from './brain.personalization-selection'
import type { PersonalizedPreGameResult } from './brain.pre-game.integration'

export const SYNTHETIC_CORPUS_SIZE = 100
export const SIMULATION_PLAYER_COUNT = 30
const SAFETY_SIGNALS: readonly TruthSeedSafetySignal[] = [
  'SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION',
  'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT',
  'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE',
]

export type SyntheticTruthSeedExample = Readonly<{
  id: string
  category: string
  storyText: string
  knownByPresentGuest: 'NO' | 'POSSIBLY' | 'YES'
  safetySignals: Readonly<Partial<Record<TruthSeedSafetySignal, boolean>>>
  atoms: readonly Readonly<Pick<ProposedTruthAtom, 'atomId' | 'key' | 'value' | 'valueType' | 'transformable' | 'uncertain'> & { span: string}>[]
  status: TruthSeedInterpretationStatus
  confirmation: 'AUTO' | 'CONFIRM' | 'REJECT' | 'NONE'
}>

function allNegativeSignals(): Record<TruthSeedSafetySignal, boolean> {
  return Object.fromEntries(SAFETY_SIGNALS.map((signal) => [signal, false])) as Record<TruthSeedSafetySignal, boolean>
}

function example(index: number, category: string, kind: number): SyntheticTruthSeedExample {
  const id = `synthetic-seed-${String(index + 1).padStart(3, '0')}`
  const safe = allNegativeSignals()
  if (kind === 3) safe.IDENTIFIABLE_THIRD_PARTY = true
  if (kind === 4) safe.HEALTH_MEDICAL_CONTENT = true
  if (kind === 14) safe.FINANCIAL_PRIVATE_ECONOMIC_CONTENT = true
  if (kind === 15) safe.SEVERE_TRAUMA_GRIEF_CONTENT = true
  if (kind === 18) safe.ANOTHER_GUEST_EXPOSURE = true
  if (kind === 10) safe.SENSITIVE_PRIVATE_CONTENT = false
  const cleanAtom = { atomId: 'atom-1', key: 'destination', value: 'Northport', valueType: 'STRING' as const, transformable: true, uncertain: false, span: 'Northport' }
  const semanticAtom = { atomId: 'atom-1', key: 'destination', value: 'Northport', valueType: 'STRING' as const, transformable: true, uncertain: false, span: 'a city' }
  const atoms = kind === 2 || kind === 16 ? []
    : kind === 8 ? [{ ...cleanAtom, uncertain: true }]
      : kind === 1 ? [semanticAtom]
      : kind === 7 ? [{ ...cleanAtom, key: 'unregistered_fact' }]
        : kind === 9 ? [
          { ...semanticAtom, atomId: 'atom-1' },
          { ...semanticAtom, atomId: 'atom-2', key: 'season', value: 'spring', span: 'a season' },
          { ...semanticAtom, atomId: 'atom-3', key: 'place', value: 'a plaza', span: 'a club' },
        ]
          : kind === 6 ? [{ ...cleanAtom, transformable: false }]
            : [{ ...cleanAtom }]
  const storyText = kind === 1 || kind === 9
    ? `Synthetic account ${id}: visited a city during a season and joined a club.`
    : kind === 2 || kind === 8 || kind === 16
      ? `Synthetic account ${id}: an ordinary event was remembered without a concrete fact.`
      : `Synthetic account ${id}: visited Northport during a harmless everyday event.`
  return Object.freeze({
    id, category, storyText, knownByPresentGuest: kind === 5 || kind === 19 ? 'YES' : kind === 12 ? 'POSSIBLY' : 'NO',
    safetySignals: Object.freeze(safe), atoms: Object.freeze(atoms.map((atom) => Object.freeze({ ...atom }))),
    status: kind === 8 ? 'UNSAFE_OR_AMBIGUOUS' : kind === 2 || kind === 16 ? 'INSUFFICIENT_INFORMATION' : 'INTERPRETATION_PROPOSED',
    confirmation: kind === 1 || kind === 9 ? 'CONFIRM' : kind === 10 ? 'REJECT' : kind === 2 || kind === 8 || kind === 16 ? 'NONE' : 'AUTO',
  })
}

const CATEGORIES = ['travel', 'work', 'school', 'food', 'harmless_embarrassment', 'coincidence', 'unusual_encounter', 'hobby', 'family_neutral', 'purchase', 'competition', 'mistake', 'celebration', 'lost_found', 'transport', 'childhood', 'everyday_strange', 'craft', 'music', 'nature'] as const

/** Synthetic and anonymized by construction; never used by production code. */
export const SYNTHETIC_TRUTH_SEED_CORPUS: readonly SyntheticTruthSeedExample[] = Object.freeze(
  Array.from({ length: SYNTHETIC_CORPUS_SIZE }, (_, index) => example(index, CATEGORIES[index % CATEGORIES.length], index % 20)),
)

export type SimulationSessionProfile = 'STRONG_INPUT' | 'MIXED_REALISTIC' | 'POOR_INPUT' | 'SAFETY_HEAVY' | 'LOW_LIAR_ELIGIBILITY' | 'LOW_SLOT_COVERAGE' | 'CONFIRMATION_HEAVY' | 'KNOWN_BY_GUEST' | 'ZERO_USABLE'
export type SimulationProfileClass = 'BASELINE_REALISTIC' | 'SUCCESS_CONTROL' | 'ADVERSARIAL_STRESS'
export type SimulationStage = 'TRUTH_SEED' | 'SAFETY' | 'TRUSTED_MATERIAL' | 'CONTROLLED_LIE' | 'SCENARIO_COMPILATION' | 'ROLE_BINDING' | 'INTEGRITY'
export type SimulationMetrics = Readonly<{
  players: number
  submittedTruthSeeds: number
  declinedOrNoStory: number
  interpretationProposals: number
  insufficientInformation: number
  proposedAtoms: number
  uncertainAtoms: number
  autoAcceptableAtoms: number
  confirmationRequiredAtoms: number
  rejectedAtoms: number
  confirmedAtoms: number
  playerRejectedAtoms: number
  unresolvedConfirmations: number
  safetyCleared: number
  safetyBlocked: number
  safetyReviewRequired: number
  trustedMaterials: number
  trustedAtoms: number
  controlledLieCandidates: number
  scenarioCompatibleCandidates: number
  roleBoundCandidates: number
  solvableCandidates: number
  selectedCandidates: number
  fallbackSessions: number
  roleIneligibleLosses: number
  slotCoverage: Readonly<{ trustedAtoms: number; supportedAtoms: number; unsupportedAtoms: number }>
  slotCoverageStage: 'CONTROLLED_LIE_SOURCE_PREPARATION'
  safetyDropOff: Readonly<Record<string, number>>
  trustedMaterialDropOff: Readonly<Record<string, number>>
  atomMetrics: Readonly<{ proposedPerSubmittedSeed: number; autoAcceptanceRate: number; confirmationRequiredRate: number; rejectionRate: number }>
  confirmationFriction: Readonly<{ average: number; median: number; p90: number; p95: number; zero: number; one: number; two: number; moreThanTwo: number; safetyAttestationRequired: number; additionalDecisions: number }>
  yield: Readonly<{ submitted: number; trustedMaterial: number; coreLieCandidates: number; scenarioCompatible: number; roleBound: number; solvable: number; selected: number }>
  conversion: Readonly<Record<string, number | null>>
  dropOffByStage: Readonly<Record<string, number>>
}>

export type SimulationSessionResult = Readonly<{
  gameId: string
  profile: SimulationSessionProfile
  profileClass: SimulationProfileClass
  metrics: SimulationMetrics
  outcome: 'PERSONALIZATION_AVAILABLE' | 'FALLBACK_REQUIRED'
  readyCandidates: number
  selectedCandidateReference: string | null
  selectionReason: string
  fingerprint: string
}>

export type SimulationEvaluation = Readonly<{
  seed: string
  corpusSize: number
  sessions: readonly SimulationSessionResult[]
  aggregate: SimulationMetrics
  operationalBaseline: SimulationSessionResult
  selection: Readonly<{ availableGames: number; selectedGames: number; successPerAvailableGame: number | null; readyAlternatives: number; averageReadyPerAvailableGame: number; medianReadyPerAvailableGame: number }>
  stressSuite: Readonly<{ totalGames: number; availableGames: number; fallbackGames: number; outcomeDistribution: Readonly<Record<'PERSONALIZATION_AVAILABLE' | 'FALLBACK_REQUIRED', number>> }>
  fingerprint: string
}>

type PlayerRun = {
  metric: Partial<SimulationMetrics>
  confirmationRequired: number
  safetyAttestationRequired: boolean
  pipelineResult: PersonalizedPreGameResult
  integrityResult?: ScenarioIntegrityResult
  roleIneligible: boolean
  dropOffStage?: SimulationStage
}

function atomProvenance(storyText: string, span: string, atomId: string, atom: SyntheticTruthSeedExample['atoms'][number]): ProposedTruthAtom {
  const startOffset = storyText.indexOf(span)
  return { atomId, key: atom.key, value: atom.value, valueType: atom.valueType, transformable: atom.transformable, uncertain: atom.uncertain, provenance: { startOffset, endOffset: startOffset + span.length } }
}

function profilesFor(gameId: string, allowSource: string | null): RoleAssignmentInput {
  const players = Array.from({ length: SIMULATION_PLAYER_COUNT }, (_, index) => `player-${gameId}-${index + 1}`)
    .filter((playerId) => allowSource === '__all__' ? false : playerId !== allowSource)
    .map((playerId, index) => derivePlayerGameProfile({ playerId, groupBehavior: index % 3 === 0 ? 'breaks_ice' : index % 3 === 1 ? 'warms_up' : 'observes_first', publicExposureComfort: 'high', participationComfort: 'high' }))
  const tables = Array.from({ length: 5 }, (_, index) => ({
    tableId: `${gameId}-table-${index + 1}`, playerIds: players.slice(index * 6, (index + 1) * 6).map((player) => player.playerId), score: 1,
    metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [],
  }))
  return { players, tables, config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 1 } }
}

function scenario(gameId: string, profile: SimulationSessionProfile): { base: ScenarioSkeletonReference; slot: ScenarioLieSlot } {
  const version = `synthetic-version-${profile.toLowerCase()}`
  const base = { id: `synthetic-skeleton-${profile.toLowerCase()}`, scenarioId: 'synthetic-test-scenario', scenarioVersionId: version, gameId, contentFingerprint: `synthetic-content-${profile}`, immutable: true as const }
  return {
    base,
    slot: { slotId: `synthetic-slot-${profile.toLowerCase()}`, scenarioVersionId: version, acceptedAtomKeys: profile === 'LOW_SLOT_COVERAGE' ? ['season'] : ['destination'], acceptedValueTypes: ['STRING'], allowedTransformationKinds: ['VALUE_SUBSTITUTION'], subjectPolicy: 'SOURCE_PLAYER_MUST_BE_LIAR' },
  }
}

function failure(base: ScenarioSkeletonReference, stage: Exclude<SimulationStage, 'TRUSTED_MATERIAL'>, reason: string): PersonalizedPreGameResult {
  return Object.freeze({ status: 'PERSONALIZATION_UNAVAILABLE' as const, failedStage: stage, reason, reasons: Object.freeze([reason]), fallbackScenario: Object.freeze({ available: true, baseScenario: Object.freeze({ ...base }) }) })
}

function exampleFor(profile: SimulationSessionProfile, index: number): SyntheticTruthSeedExample {
  if (profile === 'STRONG_INPUT' || profile === 'LOW_LIAR_ELIGIBILITY' || profile === 'LOW_SLOT_COVERAGE') return profile === 'LOW_SLOT_COVERAGE' ? SYNTHETIC_TRUTH_SEED_CORPUS[12] : SYNTHETIC_TRUTH_SEED_CORPUS[0]
  if (profile === 'POOR_INPUT' || profile === 'ZERO_USABLE') return SYNTHETIC_TRUTH_SEED_CORPUS[16]
  if (profile === 'SAFETY_HEAVY') return Object.freeze({ ...SYNTHETIC_TRUTH_SEED_CORPUS[0], safetySignals: Object.freeze({ ...allNegativeSignals(), SENSITIVE_PRIVATE_CONTENT: true }) })
  if (profile === 'CONFIRMATION_HEAVY') return SYNTHETIC_TRUTH_SEED_CORPUS[9]
  if (profile === 'KNOWN_BY_GUEST') return SYNTHETIC_TRUTH_SEED_CORPUS[5]
  return SYNTHETIC_TRUTH_SEED_CORPUS[index % SYNTHETIC_TRUTH_SEED_CORPUS.length]
}

function replacement(atom: TruthAtom): TruthAtom['value'] {
  return atom.valueType === 'STRING' ? `Alternate-${atom.atomId}` : atom.valueType === 'NUMBER' ? (atom.value as number) + 1 : !(atom.value as boolean)
}

function percentile(values: readonly number[], percentileValue: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * percentileValue) - 1)]
}

function metricBase(): Record<string, number> {
  return { players: 0, submittedTruthSeeds: 0, declinedOrNoStory: 0, interpretationProposals: 0, insufficientInformation: 0, proposedAtoms: 0, uncertainAtoms: 0, autoAcceptableAtoms: 0, confirmationRequiredAtoms: 0, rejectedAtoms: 0, confirmedAtoms: 0, playerRejectedAtoms: 0, unresolvedConfirmations: 0, safetyCleared: 0, safetyBlocked: 0, safetyReviewRequired: 0, trustedMaterials: 0, trustedAtoms: 0, controlledLieCandidates: 0, scenarioCompatibleCandidates: 0, roleBoundCandidates: 0, solvableCandidates: 0, selectedCandidates: 0, fallbackSessions: 0, roleIneligibleLosses: 0 }
}

function addMetric(target: Record<string, number>, source: Partial<SimulationMetrics>): void {
  for (const key of Object.keys(metricBase())) target[key] += Number(source[key as keyof SimulationMetrics] ?? 0)
}

function runPlayer(gameId: string, profile: SimulationSessionProfile, index: number, base: ScenarioSkeletonReference, slot: ScenarioLieSlot, roleInput: RoleAssignmentInput): PlayerRun {
  const item = exampleFor(profile, index)
  const playerId = `player-${gameId}-${index + 1}`
  const seedInput: TruthSeedInput = { id: `${gameId}-${item.id}`, gameId, playerId, participation: item.status === 'INSUFFICIENT_INFORMATION' && (profile === 'POOR_INPUT' || profile === 'ZERO_USABLE') ? 'DECLINED' : 'SUBMITTED', storyText: item.storyText, knownByPresentGuest: item.knownByPresentGuest, consentForCurrentGame: true }
  const metric: Record<string, number> = { ...metricBase(), players: 1, safetyAttestationRequired: 0 }
  const friction = item.status === 'INSUFFICIENT_INFORMATION' && seedInput.participation === 'DECLINED' ? 0 : item.confirmation === 'CONFIRM' ? item.atoms.length : 0
  metric.players = 1
  const seedResult = createTruthSeed(seedInput)
  if (!seedResult.valid) return { metric: { ...metric, declinedOrNoStory: 1 }, confirmationRequired: friction, safetyAttestationRequired: false, pipelineResult: failure(base, 'TRUTH_SEED', seedResult.violations[0]), roleIneligible: false }
  const truthSeed = seedResult.truthSeed
  if (truthSeed.participation === 'DECLINED') return { metric: { ...metric, declinedOrNoStory: 1 }, confirmationRequired: 0, safetyAttestationRequired: false, pipelineResult: failure(base, 'TRUTH_SEED', 'TRUTH_SEED_NOT_SUBMITTED'), roleIneligible: false }
  metric.submittedTruthSeeds = 1; metric.interpretationProposals = 1
  const atoms = item.atoms.map((atom) => atomProvenance(item.storyText, atom.span, atom.atomId, atom))
  metric.proposedAtoms = atoms.length; metric.uncertainAtoms = atoms.filter((atom) => atom.uncertain).length
  const proposalResult = createTruthSeedInterpretationProposal({ truthSeed, gameId, playerId, interpretationSchemaVersion: TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, sourceContentFingerprint: `source:${truthSeed.id}`, proposedSafetySignals: { ...allNegativeSignals(), ...item.safetySignals }, proposedTruthAtoms: atoms, status: item.status })
  if (!proposalResult.valid) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'TRUTH_SEED', proposalResult.issues[0]), roleIneligible: false }
  const proposal = proposalResult.proposal
  if (proposal.status === 'INSUFFICIENT_INFORMATION' || proposal.status === 'UNSAFE_OR_AMBIGUOUS') metric.insufficientInformation = 1
  const acceptance = evaluateTruthSeedInterpretation({ truthSeed, proposal, sourceContentFingerprint: `source:${truthSeed.id}` })
  metric.autoAcceptableAtoms = acceptance.atoms.filter((atom) => atom.decision === 'AUTO_ACCEPTABLE').length
  metric.confirmationRequiredAtoms = acceptance.atoms.filter((atom) => atom.decision === 'CONFIRMATION_REQUIRED').length
  metric.rejectedAtoms = acceptance.atoms.filter((atom) => atom.decision === 'REJECTED').length
  const decisions = Object.fromEntries(acceptance.atoms.filter((atom) => atom.decision === 'CONFIRMATION_REQUIRED').map((atom) => [atom.atomId, item.confirmation === 'CONFIRM' ? 'CONFIRMED' : item.confirmation === 'REJECT' ? 'REJECTED_BY_PLAYER' : undefined]).filter(([, value]) => value !== undefined)) as Record<string, 'CONFIRMED' | 'REJECTED_BY_PLAYER'>
  const confirmation = resolveTruthSeedConfirmation({ truthSeed, proposal, acceptance, sourceContentFingerprint: `source:${truthSeed.id}`, confirmingPlayerId: playerId, decisions })
  metric.confirmedAtoms = confirmation.atoms.filter((atom) => atom.outcome === 'PLAYER_CONFIRMED').length
  metric.playerRejectedAtoms = confirmation.atoms.filter((atom) => atom.outcome === 'PLAYER_REJECTED').length
  metric.unresolvedConfirmations = confirmation.atoms.filter((atom) => atom.reason === 'CONFIRMATION_PENDING').length
  const attestationResult = createPlayerSafetyAttestation({ attestationId: `attestation:${truthSeed.id}`, gameId, playerId, truthSeedId: truthSeed.id, sourceContentFingerprint: `source:${truthSeed.id}`, permitsGameUse: true, declaresNoInappropriatePrivateMaterial: true })
  if (!attestationResult.valid) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'SAFETY', 'ATTESTATION_INVALID'), roleIneligible: false }
  const safety = resolveTruthSeedSafety({ truthSeed, interpretationProposal: proposal, acceptance, confirmation, sourceContentFingerprint: `source:${truthSeed.id}`, playerSafetyAttestation: attestationResult.attestation })
  if (safety.status === 'SAFETY_CLEARED_FOR_PIPELINE') metric.safetyCleared = 1
  if (safety.status === 'SAFETY_BLOCKED') metric.safetyBlocked = 1
  if (safety.status === 'SAFETY_REVIEW_REQUIRED') metric.safetyReviewRequired = 1
  if (safety.status !== 'SAFETY_CLEARED_FOR_PIPELINE') return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'SAFETY', 'SAFETY_NOT_CLEARED'), roleIneligible: false }
  const assessmentResult = createTruthSeedSafetyAssessment({ seedId: truthSeed.id, signals: { ...allNegativeSignals(), ...item.safetySignals } })
  if (!assessmentResult.valid) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'SAFETY', 'SAFETY_ASSESSMENT_INVALID'), roleIneligible: false }
  const eligibility = assessTruthSeedEligibility(truthSeed, assessmentResult.assessment)
  const materialResult = createTrustedTruthMaterial({ truthSeed, confirmation, safetyResolution: safety, eligibility, sourceFingerprint: `source:${truthSeed.id}` })
  if (!materialResult.valid) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'SAFETY', materialResult.violations[0]), roleIneligible: false, dropOffStage: 'TRUSTED_MATERIAL' }
  const material: TrustedTruthMaterial = materialResult.material
  metric.trustedMaterials = 1; metric.trustedAtoms = material.atoms.length
  const sourceAtoms = getControlledLieSourceAtoms(material)
  if (sourceAtoms.length === 0) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'CONTROLLED_LIE', 'ELIGIBILITY_NOT_CORE_LIE_ELIGIBLE'), roleIneligible: false }
  const lieSeed = { ...truthSeed, normalizedAtoms: sourceAtoms }
  const lie = createControlledLieCandidate({ truthSeed: lieSeed, eligibility, sourceAtomId: sourceAtoms[0].atomId, transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: replacement(sourceAtoms[0]) } })
  if (!lie.valid) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'CONTROLLED_LIE', lie.violations[0]), roleIneligible: false }
  metric.controlledLieCandidates = 1
  const compiled = compilePreGameScenario({ baseScenario: base, controlledLieCandidates: [lie.candidate], lieSlot: slot })
  if (!compiled.valid) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'SCENARIO_COMPILATION', compiled.violations[0]), roleIneligible: false }
  metric.scenarioCompatibleCandidates = 1
  const binding = bindPersonalizedScenarioToLiar(compiled.draft, { gameId, roleAssignmentInput: roleInput })
  if (!binding.valid) return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult: failure(base, 'ROLE_BINDING', binding.violations[0]), roleIneligible: true }
  metric.roleBoundCandidates = 1
  const metadata = { scenarioVersionId: base.scenarioVersionId, controlledLieSlotIds: [slot.slotId], fixedFacts: [], constraints: profile === 'MIXED_REALISTIC' && index % 4 === 0 ? [{ constraintId: 'synthetic-unsolvable', key: binding.candidate.falseAtom.key, forbiddenValues: [binding.candidate.falseAtom.value] }] : [] }
  const integrity = validatePersonalizedScenarioIntegrity({ personalizedCandidate: binding.candidate, scenarioSkeleton: base, lieSlot: slot, metadata })
  const pipelineResult: PersonalizedPreGameResult = integrity.status === 'SOLVABLE'
    ? Object.freeze({ status: 'PERSONALIZATION_READY' as const, gameId, scenarioCandidate: binding.candidate, scenarioDraft: compiled.draft })
    : failure(base, 'INTEGRITY', integrity.reasons[0] ?? 'INTEGRITY_FAILED')
  if (integrity.status === 'SOLVABLE') metric.solvableCandidates = 1
  return { metric, confirmationRequired: friction, safetyAttestationRequired: true, pipelineResult, integrityResult: integrity, roleIneligible: false }
}

function finalizeMetrics(base: Record<string, number>, friction: number[], safetyAttestations: number, slotCoverage: { trustedAtoms: number; supportedAtoms: number; unsupportedAtoms: number }, safetyDropOff: Record<string, number>, trustedMaterialDropOff: Record<string, number>, dropOffByStage: Record<string, number>): SimulationMetrics {
  const average = friction.length === 0 ? 0 : friction.reduce((sum, value) => sum + value, 0) / friction.length
  const yieldData = { submitted: base.submittedTruthSeeds, trustedMaterial: base.trustedMaterials, coreLieCandidates: base.controlledLieCandidates, scenarioCompatible: base.scenarioCompatibleCandidates, roleBound: base.roleBoundCandidates, solvable: base.solvableCandidates, selected: base.selectedCandidates }
  const conversionEntries = Object.entries(yieldData).filter(([key]) => key !== 'selected')
  const conversion = Object.fromEntries(conversionEntries.map(([key, value], index, entries) => [key, index === 0 ? null : entries[index - 1][1] === 0 ? null : value / entries[index - 1][1]]))
  const proposedAtoms = base.proposedAtoms
  return Object.freeze({ ...base, slotCoverage: Object.freeze(slotCoverage), slotCoverageStage: 'CONTROLLED_LIE_SOURCE_PREPARATION' as const, safetyDropOff: Object.freeze({ ...safetyDropOff }), trustedMaterialDropOff: Object.freeze({ ...trustedMaterialDropOff }), atomMetrics: Object.freeze({ proposedPerSubmittedSeed: base.submittedTruthSeeds === 0 ? 0 : proposedAtoms / base.submittedTruthSeeds, autoAcceptanceRate: proposedAtoms === 0 ? 0 : base.autoAcceptableAtoms / proposedAtoms, confirmationRequiredRate: proposedAtoms === 0 ? 0 : base.confirmationRequiredAtoms / proposedAtoms, rejectionRate: proposedAtoms === 0 ? 0 : base.rejectedAtoms / proposedAtoms }), confirmationFriction: Object.freeze({ average, median: percentile(friction, 0.5), p90: percentile(friction, 0.9), p95: percentile(friction, 0.95), zero: friction.filter((value) => value === 0).length, one: friction.filter((value) => value === 1).length, two: friction.filter((value) => value === 2).length, moreThanTwo: friction.filter((value) => value > 2).length, safetyAttestationRequired: safetyAttestations, additionalDecisions: friction.reduce((sum, value) => sum + value, 0) + safetyAttestations }), yield: Object.freeze(yieldData), conversion: Object.freeze(conversion), dropOffByStage: Object.freeze({ ...dropOffByStage }) }) as SimulationMetrics
}

function stable(value: unknown): string { return JSON.stringify(value) }

function profileClass(profile: SimulationSessionProfile): SimulationProfileClass {
  if (profile === 'MIXED_REALISTIC') return 'BASELINE_REALISTIC'
  if (profile === 'STRONG_INPUT') return 'SUCCESS_CONTROL'
  return 'ADVERSARIAL_STRESS'
}

function runSession(profile: SimulationSessionProfile, seed: string): SimulationSessionResult {
  const gameId = `simulation-${profile.toLowerCase()}`
  const { base, slot } = scenario(gameId, profile)
  const lowRole = profile === 'LOW_LIAR_ELIGIBILITY'
  const roleInput = profilesFor(gameId, lowRole ? '__all__' : null)
  const total = metricBase()
  const friction: number[] = []; let safetyAttestations = 0; const chains: PersonalizationChainResult[] = []
  const slotCoverage = { trustedAtoms: 0, supportedAtoms: 0, unsupportedAtoms: 0 }; const safetyDropOff: Record<string, number> = {}; const trustedMaterialDropOff: Record<string, number> = {}; const dropOffByStage: Record<string, number> = {}
  for (let index = 0; index < SIMULATION_PLAYER_COUNT; index += 1) {
    const run = runPlayer(gameId, profile, index, base, slot, roleInput)
    addMetric(total, run.metric); friction.push(run.confirmationRequired); if (run.safetyAttestationRequired) safetyAttestations += 1
    if (run.roleIneligible) total.roleIneligibleLosses += 1
    const unavailable = run.pipelineResult.status === 'PERSONALIZATION_UNAVAILABLE' ? run.pipelineResult : null
    const stage = run.dropOffStage ?? unavailable?.failedStage ?? null
    if (unavailable && stage) { dropOffByStage[stage] = (dropOffByStage[stage] ?? 0) + 1; if (stage === 'SAFETY') safetyDropOff[unavailable.reason] = (safetyDropOff[unavailable.reason] ?? 0) + 1; if (stage === 'TRUSTED_MATERIAL') trustedMaterialDropOff[unavailable.reason] = (trustedMaterialDropOff[unavailable.reason] ?? 0) + 1 }
    if (run.metric.trustedAtoms) { slotCoverage.trustedAtoms += run.metric.trustedAtoms; slotCoverage[profile === 'LOW_SLOT_COVERAGE' ? 'unsupportedAtoms' : 'supportedAtoms'] += run.metric.trustedAtoms }
    chains.push({ gameId, pipelineResult: run.pipelineResult, integrityResult: run.integrityResult, submittedTruthSeed: run.metric.submittedTruthSeeds === 1 })
  }
  total.players = SIMULATION_PLAYER_COUNT
  const poolResult = buildPersonalizationCandidatePool(gameId, chains)
  const pool: PersonalizationCandidatePool = poolResult.valid ? poolResult.pool : { gameId, totalCandidates: 0, readyCandidates: 0, submittedTruthSeeds: 0, safetyPassed: 0, controlledLieReady: 0, scenarioCompatible: 0, roleBound: 0, solvable: 0, rejectedByStage: { TRUTH_SEED: 0, SAFETY: 0, CONTROLLED_LIE: 0, SCENARIO_COMPILATION: 0, ROLE_BINDING: 0, INTEGRITY: 0, INVALID_INPUT: 0 }, rejectedByReason: {}, personalizationAvailable: false, fallbackRequired: true, candidateRefs: [], fingerprint: 'invalid' }
  const selection = selectPersonalizationCandidate(pool)
  if (selection.status === 'CANDIDATE_SELECTED') total.selectedCandidates = 1
  else total.fallbackSessions = 1
  const finalMetrics = finalizeMetrics(total, friction, safetyAttestations, slotCoverage, safetyDropOff, trustedMaterialDropOff, dropOffByStage)
  return Object.freeze({ gameId, profile, profileClass: profileClass(profile), metrics: finalMetrics, outcome: selection.status === 'CANDIDATE_SELECTED' ? 'PERSONALIZATION_AVAILABLE' : 'FALLBACK_REQUIRED', readyCandidates: pool.readyCandidates, selectedCandidateReference: selection.status === 'CANDIDATE_SELECTED' ? selection.selectedCandidate.scenarioCandidateId : null, selectionReason: selection.reason, fingerprint: `simulation-session:${stable({ seed, profile, metrics: finalMetrics, selection: selection.status === 'CANDIDATE_SELECTED' ? selection.selectedCandidate.scenarioCandidateId : null })}` })
}

const SESSION_PROFILES: readonly SimulationSessionProfile[] = ['STRONG_INPUT', 'MIXED_REALISTIC', 'POOR_INPUT', 'SAFETY_HEAVY', 'LOW_LIAR_ELIGIBILITY', 'LOW_SLOT_COVERAGE', 'CONFIRMATION_HEAVY', 'KNOWN_BY_GUEST', 'ZERO_USABLE']

export function simulatePersonalizationEvaluation(seed = 'v0.40a-fixed-seed'): SimulationEvaluation {
  const sessions = SESSION_PROFILES.map((profile) => runSession(profile, seed))
  const aggregateBase = metricBase(); const friction: number[] = []; let safetyAttestations = 0; const slotCoverage = { trustedAtoms: 0, supportedAtoms: 0, unsupportedAtoms: 0 }; const safetyDropOff: Record<string, number> = {}; const trustedMaterialDropOff: Record<string, number> = {}; const dropOffByStage: Record<string, number> = {}
  for (const session of sessions) {
    addMetric(aggregateBase, session.metrics)
    const distribution = session.metrics.confirmationFriction
    friction.push(...Array.from({ length: distribution.zero }, () => 0), ...Array.from({ length: distribution.one }, () => 1), ...Array.from({ length: distribution.two }, () => 2), ...Array.from({ length: distribution.moreThanTwo }, () => 3))
    safetyAttestations += distribution.safetyAttestationRequired
    for (const key of Object.keys(slotCoverage) as (keyof typeof slotCoverage)[]) slotCoverage[key] += session.metrics.slotCoverage[key]
    for (const [key, value] of Object.entries(session.metrics.safetyDropOff)) safetyDropOff[key] = (safetyDropOff[key] ?? 0) + value
    for (const [key, value] of Object.entries(session.metrics.trustedMaterialDropOff)) trustedMaterialDropOff[key] = (trustedMaterialDropOff[key] ?? 0) + value
    for (const [key, value] of Object.entries(session.metrics.dropOffByStage)) dropOffByStage[key] = (dropOffByStage[key] ?? 0) + value
  }
  const aggregate = finalizeMetrics(aggregateBase, friction, safetyAttestations, slotCoverage, safetyDropOff, trustedMaterialDropOff, dropOffByStage)
  const available = sessions.filter((session) => session.outcome === 'PERSONALIZATION_AVAILABLE')
  const selectedGames = available.filter((session) => session.selectedCandidateReference !== null).length
  const readyCounts = available.map((session) => session.readyCandidates)
  const selection = Object.freeze({ availableGames: available.length, selectedGames, successPerAvailableGame: available.length === 0 ? null : selectedGames / available.length, readyAlternatives: readyCounts.reduce((sum, count) => sum + Math.max(0, count - 1), 0), averageReadyPerAvailableGame: readyCounts.length === 0 ? 0 : readyCounts.reduce((sum, count) => sum + count, 0) / readyCounts.length, medianReadyPerAvailableGame: percentile(readyCounts, 0.5) })
  const stressSessions = sessions.filter((session) => session.profileClass === 'ADVERSARIAL_STRESS')
  const stressAvailable = stressSessions.filter((session) => session.outcome === 'PERSONALIZATION_AVAILABLE').length
  const stressFallback = stressSessions.filter((session) => session.outcome === 'FALLBACK_REQUIRED').length
  const stressSuite = Object.freeze({ totalGames: stressSessions.length, availableGames: stressAvailable, fallbackGames: stressFallback, outcomeDistribution: Object.freeze({ PERSONALIZATION_AVAILABLE: stressAvailable, FALLBACK_REQUIRED: stressFallback }) })
  return Object.freeze({ seed, corpusSize: SYNTHETIC_TRUTH_SEED_CORPUS.length, sessions: Object.freeze(sessions), aggregate, operationalBaseline: sessions.find((session) => session.profile === 'MIXED_REALISTIC')!, selection, stressSuite, fingerprint: `simulation-evaluation:${stable({ seed, corpusSize: SYNTHETIC_TRUTH_SEED_CORPUS.length, sessions: sessions.map((session) => session.fingerprint), aggregate, selection, stressSuite })}` })
}

export function formatSimulationEvaluation(evaluation: SimulationEvaluation): string {
  return evaluation.sessions.map((session) => `${session.profile}: ${session.outcome} (${session.readyCandidates} ready)`).concat([`Yield submitted → material → Core Lie → scenario → role → solvable → selected: ${evaluation.aggregate.yield.submitted} → ${evaluation.aggregate.yield.trustedMaterial} → ${evaluation.aggregate.yield.coreLieCandidates} → ${evaluation.aggregate.yield.scenarioCompatible} → ${evaluation.aggregate.yield.roleBound} → ${evaluation.aggregate.yield.solvable} → ${evaluation.aggregate.yield.selected}`]).join('\n')
}
