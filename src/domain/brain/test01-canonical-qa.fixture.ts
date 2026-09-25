/**
 * TEST01_CANONICAL_QA_V1 is deterministic local QA input only. It is not a
 * production fallback and deliberately contains only harmless fictional facts.
 */
import { createTruthSeed } from './brain.truth-seed'
import { createTruthSeedSafetyAssessment } from './brain.truth-seed.safety'
import { createTruthSeedInterpretationProposal } from './brain.truth-seed.interpretation'
import { evaluateTruthSeedInterpretation } from './brain.truth-seed.acceptance'
import { resolveTruthSeedConfirmation } from './brain.truth-seed.confirmation'
import { createPlayerSafetyAttestation, resolveTruthSeedSafety } from './brain.truth-seed.safety-resolution'
import { createTrustedTruthMaterial } from './brain.truth-seed.material'
import { createControlledLieCandidate, type ControlledLieCandidate } from './brain.truth-seed.lie'
import { compilePreGameScenario } from './brain.scenario-compiler'
import { bindPersonalizedScenarioToLiar } from './brain.scenario-role-binding'
import { assignRoles, type RoleAssignmentInput } from './brain.roles'
import { createCoreInvestigationLine, createDecoyInvestigationLine, createInvestigationPair, type InvestigationPair } from './brain.investigation-line'
import { createFragmentGraph, type FragmentGraph } from './brain.fragment-graph'
import { createResilientEvidencePlan, type ResilientEvidencePlan } from './brain.resilient-evidence'
import { createTableEvidenceDistribution, createTableTopology, type TableEvidenceDistribution } from './brain.table-evidence-distribution'
import { createEvidenceReleasePlan, type EvidenceReleasePlan } from './brain.evidence-release'
import { createAuthoritativeGamePackage } from './brain.authoritative-game-package'
import type { PlayerGameProfile } from './brain.types'
import type { MatchedTable } from './brain.matching'
import type { TruthSeedEligibility } from './brain.truth-seed.safety'

export const TEST01_CANONICAL_QA_V1 = 'TEST01_CANONICAL_QA_V1'
const signals = { SENSITIVE_PRIVATE_CONTENT:false, IDENTIFIABLE_THIRD_PARTY:false, DEGRADING_HUMILIATING_CONTENT:false, ILLEGAL_CRIMINAL_ALLEGATION:false, HEALTH_MEDICAL_CONTENT:false, SEXUAL_INTIMATE_CONTENT:false, POLITICAL_RELIGIOUS_SENSITIVE_CONTENT:false, FINANCIAL_PRIVATE_ECONOMIC_CONTENT:false, SEVERE_TRAUMA_GRIEF_CONTENT:false, PERSONAL_IDENTIFIERS:false, ANOTHER_GUEST_EXPOSURE:false } as const
export const TEST01_QA_FACTS = Object.freeze({ liar: Object.freeze({ destination:'Ravenna', season:'primavera', member:true }), decoy: Object.freeze({ destination:'Bologna', season:'primavera', member:false }) })
export const TEST01_QA_CONTROLLED_LIE = Object.freeze({ dimension:'destination', truth:'Ravenna', falsehood:'Lucca' })

export function isLocalQaTarget(url: string, enabled: string | undefined, gameCode: string): boolean {
  let parsed: URL
  try { parsed = new URL(url) } catch { return false }
  const host = parsed.hostname
  return enabled === '1' && gameCode === 'TEST01' && (host === '127.0.0.1' || host === 'localhost')
}

export function createTest01QaTrustedMaterial(gameId: string, playerId: string, kind: 'liar' | 'decoy') {
  const facts = TEST01_QA_FACTS[kind]
  const storyText = `Destinazione ${facts.destination}; stagione ${facts.season}; membro ${String(facts.member)}.`
  const sourceFingerprint = `${TEST01_CANONICAL_QA_V1}:${kind}:v1`
  const seedResult = createTruthSeed({ id:`${TEST01_CANONICAL_QA_V1}:${kind}:${playerId}`, gameId, playerId, participation:'SUBMITTED', storyText, knownByPresentGuest:'NO', consentForCurrentGame:true })
  if (!seedResult.valid) throw Error('QA_TRUTH_SEED_INVALID')
  const seed = seedResult.truthSeed
  const atoms = (Object.entries(facts) as [string, string | boolean][]).map(([key, value]) => { const text = String(value); const startOffset = storyText.indexOf(text); return { atomId:`${kind}:${key}`, key, value, valueType:typeof value === 'boolean' ? 'BOOLEAN' as const : 'STRING' as const, transformable:key === 'destination', uncertain:false, provenance:{ startOffset, endOffset:startOffset + text.length } } })
  const proposalResult = createTruthSeedInterpretationProposal({ truthSeed:seed, gameId, playerId, interpretationSchemaVersion:'truth-seed-interpreter-v1', sourceContentFingerprint:sourceFingerprint, proposedSafetySignals:signals, proposedTruthAtoms:atoms, status:'INTERPRETATION_PROPOSED' })
  if (!proposalResult.valid) throw Error('QA_INTERPRETATION_INVALID')
  const proposal = proposalResult.proposal; const acceptance = evaluateTruthSeedInterpretation({ truthSeed:seed, proposal, sourceContentFingerprint:sourceFingerprint })
  const confirmation = resolveTruthSeedConfirmation({ truthSeed:seed, proposal, acceptance, sourceContentFingerprint:sourceFingerprint, confirmingPlayerId: playerId })
  const attestationResult = createPlayerSafetyAttestation({ attestationId:`${TEST01_CANONICAL_QA_V1}:${kind}:attestation`, gameId, playerId, truthSeedId:seed.id, sourceContentFingerprint:sourceFingerprint, permitsGameUse:true, declaresNoInappropriatePrivateMaterial:true })
  if (!attestationResult.valid) throw Error('QA_ATTESTATION_INVALID')
  const safety = resolveTruthSeedSafety({ truthSeed:seed, interpretationProposal:proposal, acceptance, confirmation, playerSafetyAttestation:attestationResult.attestation, sourceContentFingerprint:sourceFingerprint })
  const assessment = createTruthSeedSafetyAssessment({ seedId:seed.id, signals }); if (!assessment.valid) throw Error('QA_SAFETY_INVALID')
  const material = createTrustedTruthMaterial({ truthSeed:seed, confirmation, safetyResolution:safety, eligibility:safety.eligibility!, sourceFingerprint })
  if (!material.valid) throw Error(`QA_MATERIAL_INVALID:${material.violations.join(',')}`)
  return Object.freeze({ seed, material:material.material, eligibility: safety.eligibility!, sourceFingerprint, atoms })
}

export type Test01CanonicalQaAuthorityInput = Readonly<{
  gameId: string
  scenarioVersionId: string
  players: readonly PlayerGameProfile[]
  tables: readonly MatchedTable[]
}>

export type Test01CanonicalQaAuthority = Readonly<{
  gameId: string
  scenarioVersionId: string
  roleInput: RoleAssignmentInput
  roleAssignment: ReturnType<typeof assignRoles>
  liarPlayerId: string
  decoyPlayerId: string
  selectedCandidate: Record<string, unknown>
  controlledLie: ControlledLieCandidate
  pair: InvestigationPair
  graph: FragmentGraph
  resilientEvidencePlan: ResilientEvidencePlan
  tableDistribution: TableEvidenceDistribution
  releasePlan: EvidenceReleasePlan
  packageResult: ReturnType<typeof createAuthoritativeGamePackage>
}>

function must<T extends { valid: boolean }>(result: T, label: string): Extract<T, { valid: true }> {
  if (!result.valid) throw Error(`${label}:${(result as T & { violations: readonly unknown[] }).violations.join(',')}`)
  return result as Extract<T, { valid: true }>
}

/** Builds the real v0.27-v0.50 authority chain from a caller-supplied TEST01 roster. */
export function createTest01CanonicalQaAuthority(input: Test01CanonicalQaAuthorityInput): Test01CanonicalQaAuthority {
  if (!isLocalQaTarget('http://localhost', '1', 'TEST01') || input.gameId.trim() === '') throw Error('LOCAL_QA_GUARD_REQUIRED')
  const roleInput: RoleAssignmentInput = { players: [...input.players], tables: [...input.tables], config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 0 } }
  const roleAssignment = assignRoles(roleInput)
  if (roleAssignment.status === 'INVALID') throw Error(`ROLE_ENGINE_INVALID:${roleAssignment.error ?? 'UNKNOWN'}`)
  const liarPlayerId = roleAssignment.assignments.find((assignment) => assignment.role === 'LIAR')?.playerId
  if (!liarPlayerId) throw Error('ROLE_ENGINE_DID_NOT_ASSIGN_LIAR')
  const decoyPlayerId = input.players.find((player) => player.playerId !== liarPlayerId)?.playerId
  if (!decoyPlayerId) throw Error('QA_DECOY_ROSTER_REQUIRED')

  const liarMaterial = createTest01QaTrustedMaterial(input.gameId, liarPlayerId, 'liar')
  const lieSeed = { ...liarMaterial.seed, normalizedAtoms: liarMaterial.material.atoms.map(({ atomId, key, value, valueType, transformable }) => ({ atomId, key, value, valueType, transformable })) }
  const lieResult = createControlledLieCandidate({ truthSeed: lieSeed, eligibility: liarMaterial.eligibility as TruthSeedEligibility, sourceAtomId: 'liar:destination', transformation: { kind: 'VALUE_SUBSTITUTION', replacementValue: TEST01_QA_CONTROLLED_LIE.falsehood } })
  const lie = must(lieResult, 'QA_CONTROLLED_LIE_INVALID').candidate
  const baseScenario = { id: `test01-scenario:${input.scenarioVersionId}`, scenarioId: 'TEST01_CANONICAL_QA', scenarioVersionId: input.scenarioVersionId, gameId: input.gameId, contentFingerprint: TEST01_CANONICAL_QA_V1, immutable: true as const }
  const draft = must(compilePreGameScenario({ baseScenario, controlledLieCandidates: [lie], lieSlot: { slotId: 'test01-destination-lie', scenarioVersionId: input.scenarioVersionId, acceptedAtomKeys: ['destination'], acceptedValueTypes: ['STRING'], allowedTransformationKinds: ['VALUE_SUBSTITUTION'], subjectPolicy: 'SOURCE_PLAYER_MUST_BE_LIAR' } }), 'QA_SCENARIO_COMPILE').draft
  const candidate = must(bindPersonalizedScenarioToLiar(draft, { gameId: input.gameId, roleAssignmentInput: roleInput, roleAssignmentResult: roleAssignment }), 'QA_ROLE_BINDING').candidate
  const core = must(createCoreInvestigationLine({ gameId: input.gameId, selectedCandidate: candidate, trustedMaterial: liarMaterial.material, controlledLie: lie }), 'QA_CORE_LINE').line
  const decoy = must(createDecoyInvestigationLine({ gameId: input.gameId, liarPlayerId, potentialScapegoatPlayerId: decoyPlayerId, trustedMaterial: createTest01QaTrustedMaterial(input.gameId, decoyPlayerId, 'decoy').material }), 'QA_DECOY_LINE').line
  const pair = must(createInvestigationPair({ coreLine: core, decoyLine: decoy, decisiveDimension: TEST01_QA_CONTROLLED_LIE.dimension }), 'QA_PAIR').pair
  const graph = must(createFragmentGraph(pair), 'QA_GRAPH').graph
  const resilientEvidencePlan = must(createResilientEvidencePlan(pair, graph), 'QA_RESILIENT_PLAN').plan
  const topology = must(createTableTopology({ gameId: input.gameId, tableIds: input.tables.map((table) => table.tableId) }), 'QA_TOPOLOGY').topology
  const tableDistribution = must(createTableEvidenceDistribution(pair, graph, resilientEvidencePlan, topology), 'QA_DISTRIBUTION').distribution
  const releasePlan = must(createEvidenceReleasePlan({ pair, graph, plan: resilientEvidencePlan, distribution: tableDistribution }), 'QA_RELEASE').plan
  const packageResult = createAuthoritativeGamePackage({ gameId: input.gameId, selectedCandidate: candidate, roleAssignment, roleAssignmentInput: roleInput, controlledLie: lie, pair, graph, resilientEvidencePlan, tableDistribution, releasePlan, topology })
  return { gameId: input.gameId, scenarioVersionId: input.scenarioVersionId, roleInput, roleAssignment, liarPlayerId, decoyPlayerId, selectedCandidate: candidate, controlledLie: lie, pair, graph, resilientEvidencePlan, tableDistribution, releasePlan, packageResult }
}
