import type { InvestigationPair } from './brain.investigation-line'
import { createInvestigationPair } from './brain.investigation-line'
import type { FragmentGraph } from './brain.fragment-graph'
import { createFragmentGraph } from './brain.fragment-graph'
import type { ResilientEvidencePlan } from './brain.resilient-evidence'
import { createResilientEvidencePlan } from './brain.resilient-evidence'
import type { TableEvidenceDistribution, TableTopology } from './brain.table-evidence-distribution'
import type { EvidenceReleasePlan } from './brain.evidence-release'
import { createEvidenceReleasePlan } from './brain.evidence-release'
import type { RoleAssignment, RoleAssignmentInput, RoleAssignmentResult } from './brain.roles'
import { validateRoleAssignment } from './brain.roles'
import type { PersonalizationCandidatePool } from './brain.personalization-pool'
import type { ControlledLieCandidate } from './brain.truth-seed.lie'
import { createCanonicalPlayerEvidenceCatalog, type CanonicalPlayerEvidenceCatalog } from './brain.canonical-player-evidence-catalog'

export const AUTHORITATIVE_GAME_PACKAGE_POLICY_VERSION = 'authoritative-game-package-v0.50'
type SelectedCandidate = PersonalizationCandidatePool['candidateRefs'][number] | ControlledLieCandidate | Readonly<Record<string, unknown>>
export type AuthoritativeGamePackage = Readonly<{
  gameId: string
  selectedCandidateRef: string
  roleAssignmentRef: string
  investigationPairRef: string
  fragmentGraphRef: string
  resilientEvidencePlanRef: string
  tableDistributionRef: string
  releasePlanRef: string
  decisiveDimension: string
  evidenceCatalog: CanonicalPlayerEvidenceCatalog
  policyVersions: Readonly<Record<string, string>>
  fingerprint: string
  immutable: true
}>
export type PackageGateStage = 'INPUT' | 'ROLE_ASSIGNMENT' | 'INVESTIGATION_PAIR' | 'FRAGMENT_GRAPH' | 'PLAYER_EVIDENCE_CATALOG' | 'RESILIENT_EVIDENCE' | 'TABLE_DISTRIBUTION' | 'EVIDENCE_RELEASE' | 'PUBLICATION'
export type PackageGateReason = 'INCOMPLETE_CHAIN' | 'GAME_MISMATCH' | 'SELECTED_CANDIDATE_MISMATCH' | 'LIAR_AUTHORITY_MISMATCH' | 'ROLE_ASSIGNMENT_INVALID' | 'CONTROLLED_LIE_INVALID' | 'DECISIVE_DIMENSION_MISMATCH' | 'INVESTIGATION_PAIR_INVALID' | 'FRAGMENT_GRAPH_INVALID' | 'PLAYER_EVIDENCE_CATALOG_INVALID' | 'RESILIENT_PLAN_INVALID' | 'DISTRIBUTION_INVALID' | 'RELEASE_PLAN_INVALID' | 'EARLY_DECISIVE_EXPOSURE' | 'NO_FINAL_DECISIVE_ROUTE' | 'OWNERSHIP_MISMATCH' | 'UPSTREAM_MUTATED'
export type AuthoritativeGamePackageResult = Readonly<
  | { status: 'READY_FOR_PUBLICATION'; package: AuthoritativeGamePackage }
  | { status: 'FALLBACK_REQUIRED'; stage: PackageGateStage; reasons: readonly PackageGateReason[]; baseGameRemainsValid: true }
  | { status: 'INVALID_INPUT'; stage: PackageGateStage; reasons: readonly PackageGateReason[] }
>
export type AuthoritativeGamePackageInput = Readonly<{
  gameId: string
  selectedCandidate: SelectedCandidate
  roleAssignment: RoleAssignmentResult | Readonly<{ assignments: readonly RoleAssignment[]; status?: 'VALID' | 'WARNING' }>
  roleAssignmentInput: RoleAssignmentInput
  controlledLie: ControlledLieCandidate
  pair: InvestigationPair
  graph: FragmentGraph
  resilientEvidencePlan: ResilientEvidencePlan
  tableDistribution: TableEvidenceDistribution
  releasePlan: EvidenceReleasePlan
  topology?: TableTopology
}>
const stable = (v: unknown) => JSON.stringify(v)
function digest(value: unknown): string { const source = stable(value); let hash = 14695981039346656037n; for (let i = 0; i < source.length; i += 1) { hash ^= BigInt(source.charCodeAt(i)); hash = BigInt.asUintN(64, hash * 1099511628211n) }; return hash.toString(16).padStart(16, '0') }
const ref = (prefix: string, value: unknown) => `${prefix}:${digest(value)}`
const fail = (status: 'FALLBACK_REQUIRED' | 'INVALID_INPUT', stage: PackageGateStage, reasons: readonly PackageGateReason[]) => Object.freeze({ status, stage, reasons: Object.freeze([...new Set(reasons)]), ...(status === 'FALLBACK_REQUIRED' ? { baseGameRemainsValid: true as const } : {}) }) as AuthoritativeGamePackageResult
function candidateRef(candidate: SelectedCandidate): string { const c = candidate as Record<string, unknown>; return ref('selected-candidate', String(c.fingerprint ?? c.scenarioCandidateId ?? c.id ?? '')) }
function candidatePlayer(candidate: SelectedCandidate): string { const c = candidate as Record<string, unknown>; return String(c.sourcePlayerId ?? '') }
function candidateLieRef(candidate: SelectedCandidate): string { const c = candidate as Record<string, unknown>; return String(c.controlledLieId ?? c.id ?? '') }
function roleRef(assignments: readonly RoleAssignment[]): string { return ref('role-assignment', assignments.map(a => ({ playerId: a.playerId, role: a.role, compatibilityScore: a.compatibilityScore }))) }
function validCanonicalRelease(input: AuthoritativeGamePackageInput): boolean {
  const result = createEvidenceReleasePlan({ pair: input.pair, graph: input.graph, plan: input.resilientEvidencePlan, distribution: input.tableDistribution,
    policy: { releases: input.releasePlan.releases, policyVersion: input.releasePlan.policyVersion } })
  return result.valid && result.plan.fingerprint === input.releasePlan.fingerprint
}
export function createAuthoritativeGamePackage(input: AuthoritativeGamePackageInput): AuthoritativeGamePackageResult {
  if (!input || typeof input.gameId !== 'string' || input.gameId.trim() === '') return fail('INVALID_INPUT', 'INPUT', ['INCOMPLETE_CHAIN'])
  const reasons: PackageGateReason[] = []
  const gameId = input.gameId
  const candidate = input.selectedCandidate
  const assignments = input.roleAssignment?.assignments ?? []
  const roleValidation = validateRoleAssignment([...assignments], input.roleAssignmentInput)
  if (!['VALID', 'WARNING'].includes(input.roleAssignment?.status ?? 'VALID') || !roleValidation.valid) reasons.push('ROLE_ASSIGNMENT_INVALID')
  if ([input.controlledLie, input.pair, input.graph, input.resilientEvidencePlan, input.tableDistribution, input.releasePlan].some(value => !value)) reasons.push('INCOMPLETE_CHAIN')
  if (input.pair?.gameId !== gameId || input.graph?.gameId !== gameId || input.resilientEvidencePlan?.gameId !== gameId || input.tableDistribution?.gameId !== gameId || input.releasePlan?.gameId !== gameId || input.controlledLie?.gameId !== gameId) reasons.push('GAME_MISMATCH')
  const liar = assignments.filter(a => a.role === 'LIAR')
  if (liar.length !== 1 || candidatePlayer(candidate) !== liar[0]?.playerId || input.pair?.coreLine?.sourcePlayerId !== liar[0]?.playerId) reasons.push('LIAR_AUTHORITY_MISMATCH')
  const candidateObject = candidate as Record<string, unknown>
  if ((typeof candidateObject.gameId === 'string' && candidateObject.gameId !== gameId)
    || candidateLieRef(candidate) !== input.controlledLie?.id
    || input.pair?.coreLine?.controlledLie?.id !== input.controlledLie?.id
    || (candidateObject.sourceAtomId !== undefined && candidateObject.sourceAtomId !== input.controlledLie?.sourceAtomId)
    || (candidateObject.truthAtom !== undefined && stable(candidateObject.truthAtom) !== stable(input.controlledLie?.truthAtom))
    || (candidateObject.falseAtom !== undefined && stable(candidateObject.falseAtom) !== stable(input.controlledLie?.falseAtom))) reasons.push('SELECTED_CANDIDATE_MISMATCH')
  if (input.controlledLie?.status !== 'DRAFT' || input.controlledLie?.truthAtom?.key !== input.pair?.decisiveDimension) reasons.push('CONTROLLED_LIE_INVALID')
  if (input.pair?.decisiveDimension !== input.graph?.decisiveDimension || input.pair?.decisiveDimension !== input.resilientEvidencePlan?.decisiveDimension) reasons.push('DECISIVE_DIMENSION_MISMATCH')
  if (reasons.length) return fail('FALLBACK_REQUIRED', 'ROLE_ASSIGNMENT', reasons)
  const pairCheck = createInvestigationPair({ coreLine: input.pair.coreLine, decoyLine: input.pair.decoyLine, decisiveDimension: input.pair.decisiveDimension })
  if (!pairCheck.valid || pairCheck.pair.fingerprint !== input.pair.fingerprint) return fail('FALLBACK_REQUIRED', 'INVESTIGATION_PAIR', ['INVESTIGATION_PAIR_INVALID'])
  const graphCheck = createFragmentGraph(input.pair, { noiseAtomRefs: input.graph.fragments.filter(f => f.strength === 'NOISE').flatMap(f => f.sourceAtomRefs.filter(r => r.kind === 'TRUSTED_ATOM').map(r => ({ line: r.line as 'CORE' | 'DECOY', atomId: r.atomId as string }))) })
  if (!graphCheck.valid || graphCheck.graph.fingerprint !== input.graph.fingerprint) return fail('FALLBACK_REQUIRED', 'FRAGMENT_GRAPH', ['FRAGMENT_GRAPH_INVALID'])
  const catalogCheck = createCanonicalPlayerEvidenceCatalog({ gameId, pair: input.pair, graph: input.graph })
  if (!catalogCheck.valid) return fail('FALLBACK_REQUIRED', 'PLAYER_EVIDENCE_CATALOG', ['PLAYER_EVIDENCE_CATALOG_INVALID'])
  const planCheck = createResilientEvidencePlan(input.pair, input.graph, { evidencePaths: input.resilientEvidencePlan.evidencePaths.map(p => ({ gameId: p.gameId, fragmentIds: p.fragmentIds, decisiveDimension: p.decisiveDimension })) })
  if (!planCheck.valid || planCheck.plan.fingerprint !== input.resilientEvidencePlan.fingerprint) return fail('FALLBACK_REQUIRED', 'RESILIENT_EVIDENCE', ['RESILIENT_PLAN_INVALID'])
  if (input.tableDistribution.status !== 'PLAYABLE_DISTRIBUTION' || input.tableDistribution.resilientEvidencePlanRef !== input.resilientEvidencePlan.fingerprint) return fail('FALLBACK_REQUIRED', 'TABLE_DISTRIBUTION', ['DISTRIBUTION_INVALID'])
  if (!validCanonicalRelease(input)) return fail('FALLBACK_REQUIRED', 'EVIDENCE_RELEASE', ['RELEASE_PLAN_INVALID'])
  const finalCoverage = input.releasePlan.phaseCoverage.find(c => c.phase === 'FINAL_THEORY')
  if (input.releasePlan.phaseCoverage.some(c => c.phase !== 'FINAL_THEORY' && c.completedDecisivePathIds.length > 0)) return fail('FALLBACK_REQUIRED', 'EVIDENCE_RELEASE', ['EARLY_DECISIVE_EXPOSURE'])
  if (!finalCoverage || finalCoverage.completedDecisivePathIds.length === 0) return fail('FALLBACK_REQUIRED', 'EVIDENCE_RELEASE', ['NO_FINAL_DECISIVE_ROUTE'])
  const policyVersions = Object.freeze({ package: AUTHORITATIVE_GAME_PACKAGE_POLICY_VERSION, fragmentGraph: input.graph.policyVersion, resilientEvidence: input.resilientEvidencePlan.policyVersion, tableDistribution: input.tableDistribution.policyVersion, evidenceRelease: input.releasePlan.policyVersion, evidenceCatalog: catalogCheck.catalog.contentVersion })
  const identity = { gameId, selectedCandidateRef: candidateRef(candidate), roleAssignmentRef: roleRef(assignments), investigationPairRef: ref('investigation-pair', input.pair.fingerprint), fragmentGraphRef: ref('fragment-graph', input.graph.fingerprint), resilientEvidencePlanRef: ref('resilient-evidence-plan', input.resilientEvidencePlan.fingerprint), tableDistributionRef: ref('table-distribution', input.tableDistribution.fingerprint), releasePlanRef: ref('evidence-release-plan', input.releasePlan.fingerprint), evidenceCatalogFingerprint: catalogCheck.catalog.catalogFingerprint, evidenceCatalog: catalogCheck.catalog, decisiveDimension: input.pair.decisiveDimension, policyVersions }
  const packageValue = Object.freeze({ ...identity, fingerprint: ref('authoritative-game-package', identity), immutable: true as const })
  return Object.freeze({ status: 'READY_FOR_PUBLICATION' as const, package: packageValue })
}
