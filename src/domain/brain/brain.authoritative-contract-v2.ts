import type { CanonicalPlayerEvidenceCatalog } from './brain.canonical-player-evidence-catalog'
import type { ControlledLieCandidate } from './brain.truth-seed.lie'
import type { TruthAtom } from './brain.truth-seed'
import type { ScenarioAuthorityCandidate } from '../scenario/scenario.authority-candidate'
import type { ScenarioFact, ScenarioFactRef, ScenarioSecretReconstruction, ScenarioRole } from '../scenario/scenario.types'
import type {
  InvestigationRuntimePlan,
  ScenarioDistributionPlan,
  ScenarioReleasePlan,
  ScenarioResiliencePlan,
} from '../scenario/scenario.downstream-contracts'
import type { FinalTheoryBlueprintV2 } from './brain.final-theory-v2'
import { validateFinalTheoryBlueprintV2 } from './brain.final-theory-v2'

export const AUTHORITATIVE_PACKAGE_CONTRACT_V2 = 'authoritative-game-package-v2'
export const GAME_SCENARIO_TRUTH_CONTRACT_V2 = 'game-scenario-truth-v2'

export type AuthoritativeSourceKind = 'PERSONALIZED' | 'BBL_SCENARIO'
export type AuthorityStatus = 'READY_FOR_PUBLICATION' | 'DRAFT' | 'LOCKED'
export type AuthorityRoleBinding = Readonly<{ playerId: string; role: ScenarioRole }>
export type AuthoritySourceLineage = Readonly<{
  sourceKind: AuthoritativeSourceKind
  sourceId: string
  sourceVersion: number
  sourceFingerprint: string
}>
export type PlayerSafeCatalogRef = Readonly<{
  gameId: string
  catalogFingerprint: string
  semanticFingerprint: string
  entryCount: number
  contentVersion: string
  contractVersion?: string
  sourceKind?: AuthoritativeSourceKind
  sourceFingerprint?: string
}>

export type ScenarioMissionBlueprintRef = Readonly<{
  gameId: string
  blueprintFingerprint: string
  schemaVersion: string
  scenarioCandidateFingerprint: string
  graphFingerprint: string
  semanticMissionIds: readonly string[]
  missionSemantics: readonly Readonly<{
    semanticMissionId: string
    allowedPhase: string
    eligibleRoles: readonly ScenarioRole[]
    targetType: string
    targetConstraint: string
  }>[]
}>

export type ScenarioAuthorityCandidateRef = Readonly<{
  gameId: string
  candidateFingerprint: string
  sourceKind: 'BBL_SCENARIO'
  scenarioTemplateId: string
  scenarioTemplateVersion: number
}>

export type PersonalizedPackagePayloadV2 = Readonly<{
  sourceKind: 'PERSONALIZED'
  controlledLieRef: string
  controlledLie: Readonly<{ id: string; truthAtom: TruthAtom; falseAtom: TruthAtom }>
  investigationPairRef: string
  legacyFragmentGraphRef: string
  decisiveDimension: string
  legacySourceFingerprint: string
}>

export type BblScenarioPackagePayloadV2 = Readonly<{
  sourceKind: 'BBL_SCENARIO'
  scenarioTemplateId: string
  scenarioTemplateVersion: number
  scenarioAuthorityCandidateRef: ScenarioAuthorityCandidateRef
  scenarioCandidateFingerprint: string
  scenarioFactSetFingerprint: string
  scenarioFacts: readonly ScenarioFact[]
  scenarioFactRefs: readonly ScenarioFactRef[]
  roleBoundFactRefs: Readonly<{ liar: readonly ScenarioFactRef[]; accomplice: readonly ScenarioFactRef[]; scapegoat: readonly ScenarioFactRef[] }>
  secret: Readonly<{ type: string; action: string; target: string }>
  motive: Readonly<{ type: string; explanation: string }>
  reconstruction: ScenarioSecretReconstruction
  scenarioInvestigationGraphRef: string
  scenarioResiliencePlan: ScenarioResiliencePlan
  scenarioDistributionPlan: ScenarioDistributionPlan
  scenarioReleasePlan: ScenarioReleasePlan
  canonicalPlayerEvidenceCatalogRef: PlayerSafeCatalogRef
  scenarioMissionBlueprintRef: ScenarioMissionBlueprintRef
  finalTheoryBlueprint?: FinalTheoryBlueprintV2
}>

export type AuthoritativePackageSourcePayloadV2 = PersonalizedPackagePayloadV2 | BblScenarioPackagePayloadV2

export type AuthoritativeGamePackageV2 = Readonly<{
  contractVersion: typeof AUTHORITATIVE_PACKAGE_CONTRACT_V2
  gameId: string
  sourceKind: AuthoritativeSourceKind
  sourceLineage: AuthoritySourceLineage
  roleBindings: readonly AuthorityRoleBinding[]
  investigationRuntimePlan: InvestigationRuntimePlan
  distributionPlanRef: string
  releasePlanRef: string
  playerSafeCatalog: PlayerSafeCatalogRef
  sourcePayload: AuthoritativePackageSourcePayloadV2
  status: 'READY_FOR_PUBLICATION'
  fingerprint: string
  immutable: true
}>

export type PersonalizedTruthPayloadV2 = Readonly<{
  sourceKind: 'PERSONALIZED'
  facts: readonly Readonly<{ id: string; statement: string }>[]
  lies: readonly Readonly<{ id: string; statement: string }>[]
  controlledLie: Readonly<{ id: string; truthAtom: TruthAtom; falseAtom: TruthAtom }>
  controlledLieRef: string
  decisiveDimension: string
  legacyInvestigationRefs: Readonly<{ investigationPairRef: string; fragmentGraphRef: string }>
}>

export type BblScenarioTruthPayloadV2 = Readonly<{
  sourceKind: 'BBL_SCENARIO'
  scenarioTemplateId: string
  scenarioTemplateVersion: number
  scenarioCandidateFingerprint: string
  facts: readonly ScenarioFact[]
  secret: Readonly<{ type: string; action: string; target: string }>
  motive: Readonly<{ type: string; explanation: string }>
  reconstruction: ScenarioSecretReconstruction
  roleBoundFactRefs: Readonly<{ liar: readonly ScenarioFactRef[]; accomplice: readonly ScenarioFactRef[]; scapegoat: readonly ScenarioFactRef[] }>
  investigationRuntimePlanRef: string
}>

export type GameScenarioTruthPayloadV2 = PersonalizedTruthPayloadV2 | BblScenarioTruthPayloadV2

export type GameScenarioTruthV2 = Readonly<{
  contractVersion: typeof GAME_SCENARIO_TRUTH_CONTRACT_V2
  gameId: string
  sourceKind: AuthoritativeSourceKind
  sourceLineage: AuthoritySourceLineage
  roleBindings: readonly AuthorityRoleBinding[]
  status: 'LOCKED'
  payload: GameScenarioTruthPayloadV2
  truthFingerprint: string
  immutable: true
}>

export type AuthorityContractViolation =
  | 'INVALID_CONTRACT_VERSION' | 'UNKNOWN_SOURCE_KIND' | 'GAME_ID_REQUIRED' | 'SOURCE_LINEAGE_REQUIRED'
  | 'ROLE_BINDING_INVALID' | 'SOURCE_PAYLOAD_MISMATCH' | 'MIXED_SOURCE_SEMANTICS'
  | 'PERSONALIZED_PAYLOAD_INVALID' | 'BBL_PAYLOAD_INVALID' | 'RUNTIME_PLAN_INVALID'
  | 'CATALOG_INVALID' | 'FINGERPRINT_INVALID' | 'TRUTH_STATUS_INVALID'

export type AuthorityContractResult<T> = Readonly<
  | { valid: true; value: T }
  | { valid: false; violations: readonly AuthorityContractViolation[] }
>

const stable = (value: unknown): string => JSON.stringify(value, (_key, nested) => {
  if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return nested
  return Object.fromEntries(Object.entries(nested as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)))
})
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
function digest(value: unknown): string {
  const source = stable(value)
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}
const reference = (prefix: string, value: unknown): string => `${prefix}:${digest(value)}`

function validLineage(lineage: AuthoritySourceLineage, sourceKind: AuthoritativeSourceKind): boolean {
  return lineage?.sourceKind === sourceKind && nonEmpty(lineage.sourceId) && Number.isInteger(lineage.sourceVersion) && lineage.sourceVersion > 0 && nonEmpty(lineage.sourceFingerprint)
}

function validRoles(bindings: readonly AuthorityRoleBinding[], gameId: string): boolean {
  return Array.isArray(bindings) && bindings.length > 0 && bindings.every((binding) => nonEmpty(binding.playerId) && ['LIAR', 'ACCOMPLICE', 'SCAPEGOAT', 'INVESTIGATOR'].includes(binding.role))
    && new Set(bindings.map((binding) => binding.playerId)).size === bindings.length
    && bindings.filter((binding) => binding.role === 'LIAR').length === 1
    && bindings.filter((binding) => binding.role === 'ACCOMPLICE').length === 1
    && bindings.filter((binding) => binding.role === 'SCAPEGOAT').length === 1
    && bindings.some((binding) => binding.role === 'INVESTIGATOR') && nonEmpty(gameId)
}

function validRuntimePlan(plan: InvestigationRuntimePlan, gameId: string, sourceKind: AuthoritativeSourceKind): boolean {
  const runtimeSourceKind = sourceKind === 'PERSONALIZED' ? 'LEGACY_PERSONALIZED' : 'BBL_SCENARIO'
  return !!plan && plan.immutable === true && plan.gameId === gameId && plan.sourceKind === runtimeSourceKind && nonEmpty(plan.sourceFingerprint)
    && nonEmpty(plan.target?.targetKind) && nonEmpty(plan.target?.targetFingerprint) && Array.isArray(plan.informationUnits)
    && Array.isArray(plan.decisivePaths) && nonEmpty(plan.distributionPlanRef) && nonEmpty(plan.releasePlanRef) && nonEmpty(plan.fingerprint)
}

function validCatalog(catalog: PlayerSafeCatalogRef): boolean {
  return nonEmpty(catalog?.gameId) && nonEmpty(catalog?.catalogFingerprint) && nonEmpty(catalog?.semanticFingerprint)
    && Number.isInteger(catalog?.entryCount) && catalog.entryCount > 0 && nonEmpty(catalog?.contentVersion)
}

function validScenarioCatalogRef(catalog: PlayerSafeCatalogRef, gameId: string): boolean {
  return validCatalog(catalog) && catalog.contractVersion === 'canonical-player-evidence-catalog-v2'
    && catalog.gameId === gameId && catalog.sourceKind === 'BBL_SCENARIO' && nonEmpty(catalog.sourceFingerprint) && nonEmpty(gameId)
}

function validMissionBlueprintRef(ref: ScenarioMissionBlueprintRef): boolean {
  return nonEmpty(ref?.gameId) && nonEmpty(ref?.blueprintFingerprint) && nonEmpty(ref?.schemaVersion) && nonEmpty(ref?.scenarioCandidateFingerprint)
    && nonEmpty(ref?.graphFingerprint) && Array.isArray(ref?.semanticMissionIds) && ref.semanticMissionIds.length > 0
    && Array.isArray(ref?.missionSemantics) && ref.missionSemantics.length === ref.semanticMissionIds.length
    && ref.missionSemantics.every((mission) => nonEmpty(mission.semanticMissionId) && nonEmpty(mission.allowedPhase)
      && Array.isArray(mission.eligibleRoles) && mission.eligibleRoles.length > 0 && nonEmpty(mission.targetType) && nonEmpty(mission.targetConstraint))
}

function validCandidateRef(ref: ScenarioAuthorityCandidateRef): boolean {
  return ref?.sourceKind === 'BBL_SCENARIO' && nonEmpty(ref.gameId) && nonEmpty(ref.candidateFingerprint)
    && nonEmpty(ref.scenarioTemplateId) && Number.isInteger(ref.scenarioTemplateVersion) && ref.scenarioTemplateVersion > 0
}

function validPersonalizedPayload(payload: PersonalizedPackagePayloadV2 | PersonalizedTruthPayloadV2): boolean {
  return payload.sourceKind === 'PERSONALIZED' && nonEmpty(payload.controlledLieRef)
    && ('decisiveDimension' in payload ? nonEmpty(payload.decisiveDimension) : true)
    && ('legacySourceFingerprint' in payload ? nonEmpty(payload.legacySourceFingerprint) : true)
    && !!payload.controlledLie && nonEmpty(payload.controlledLie.id)
    && nonEmpty(payload.controlledLie.truthAtom?.atomId) && nonEmpty(payload.controlledLie.falseAtom?.atomId)
    && ('facts' in payload ? Array.isArray(payload.facts) && Array.isArray(payload.lies) : true)
}

function validBblPayload(payload: BblScenarioPackagePayloadV2 | BblScenarioTruthPayloadV2): boolean {
  if (payload.sourceKind !== 'BBL_SCENARIO' || !nonEmpty(payload.scenarioTemplateId) || !Number.isInteger(payload.scenarioTemplateVersion) || payload.scenarioTemplateVersion <= 0 || !nonEmpty(payload.scenarioCandidateFingerprint) || !nonEmpty(payload.secret?.type) || !nonEmpty(payload.secret?.action) || !nonEmpty(payload.secret?.target) || !nonEmpty(payload.motive?.type) || !nonEmpty(payload.motive?.explanation) || payload.reconstruction?.type !== 'SCENARIO_SECRET_RECONSTRUCTION') return false
  if ('scenarioInvestigationGraphRef' in payload) {
    return validCandidateRef(payload.scenarioAuthorityCandidateRef) && nonEmpty(payload.scenarioFactSetFingerprint) && Array.isArray(payload.scenarioFacts) && payload.scenarioFacts.length > 0 && Array.isArray(payload.roleBoundFactRefs?.liar) && Array.isArray(payload.roleBoundFactRefs?.accomplice) && Array.isArray(payload.roleBoundFactRefs?.scapegoat) && nonEmpty(payload.scenarioInvestigationGraphRef) && payload.scenarioResiliencePlan?.immutable === true && payload.scenarioDistributionPlan?.immutable === true && payload.scenarioReleasePlan?.immutable === true && validCatalogRefForPayload(payload.canonicalPlayerEvidenceCatalogRef) && validMissionBlueprintRef(payload.scenarioMissionBlueprintRef) && (!payload.finalTheoryBlueprint || validateFinalTheoryBlueprintV2(payload.finalTheoryBlueprint).length === 0)
  }
  return Array.isArray(payload.facts) && payload.facts.length > 0 && Array.isArray(payload.roleBoundFactRefs?.liar) && Array.isArray(payload.roleBoundFactRefs?.accomplice) && Array.isArray(payload.roleBoundFactRefs?.scapegoat) && nonEmpty(payload.investigationRuntimePlanRef)
}

function validCatalogRefForPayload(catalog: PlayerSafeCatalogRef): boolean {
  return validScenarioCatalogRef(catalog, catalog?.gameId)
}

function canonicalPackage(value: Omit<AuthoritativeGamePackageV2, 'fingerprint'>): unknown {
  const semanticCatalog = (catalog: PlayerSafeCatalogRef) => ({ gameId: catalog.gameId, semanticFingerprint: catalog.semanticFingerprint, entryCount: catalog.entryCount, contentVersion: catalog.contentVersion, contractVersion: catalog.contractVersion, sourceKind: catalog.sourceKind, sourceFingerprint: catalog.sourceFingerprint })
  return { contractVersion: value.contractVersion, gameId: value.gameId, sourceKind: value.sourceKind, sourceLineage: value.sourceLineage,
    roleBindings: [...value.roleBindings].sort((a, b) => a.playerId.localeCompare(b.playerId) || a.role.localeCompare(b.role)), investigationRuntimePlan: value.investigationRuntimePlan,
    distributionPlanRef: value.distributionPlanRef, releasePlanRef: value.releasePlanRef, playerSafeCatalog: semanticCatalog(value.playerSafeCatalog),
    sourcePayload: value.sourcePayload && value.sourcePayload.sourceKind === 'BBL_SCENARIO'
      ? { ...value.sourcePayload, canonicalPlayerEvidenceCatalogRef: semanticCatalog(value.sourcePayload.canonicalPlayerEvidenceCatalogRef) }
      : value.sourcePayload }
}

function canonicalTruth(value: Omit<GameScenarioTruthV2, 'truthFingerprint'>): unknown {
  return { contractVersion: value.contractVersion, gameId: value.gameId, sourceKind: value.sourceKind, sourceLineage: value.sourceLineage,
    roleBindings: [...value.roleBindings].sort((a, b) => a.playerId.localeCompare(b.playerId) || a.role.localeCompare(b.role)), status: value.status, payload: value.payload }
}

export function authoritativePackageV2Fingerprint(value: Omit<AuthoritativeGamePackageV2, 'fingerprint'>): string { return reference('authoritative-game-package-v2', canonicalPackage(value)) }
export function gameScenarioTruthV2Fingerprint(value: Omit<GameScenarioTruthV2, 'truthFingerprint'>): string { return reference('game-scenario-truth-v2', canonicalTruth(value)) }

export function validateAuthoritativeGamePackageV2(value: AuthoritativeGamePackageV2): AuthorityContractResult<AuthoritativeGamePackageV2> {
  const violations: AuthorityContractViolation[] = []
  if (value?.contractVersion !== AUTHORITATIVE_PACKAGE_CONTRACT_V2) violations.push('INVALID_CONTRACT_VERSION')
  if (!['PERSONALIZED', 'BBL_SCENARIO'].includes(value?.sourceKind)) violations.push('UNKNOWN_SOURCE_KIND')
  if (!nonEmpty(value?.gameId)) violations.push('GAME_ID_REQUIRED')
  if (!validLineage(value?.sourceLineage, value?.sourceKind)) violations.push('SOURCE_LINEAGE_REQUIRED')
  if (!validRoles(value?.roleBindings, value?.gameId)) violations.push('ROLE_BINDING_INVALID')
  if (!validRuntimePlan(value?.investigationRuntimePlan, value?.gameId, value?.sourceKind)) violations.push('RUNTIME_PLAN_INVALID')
  if (!nonEmpty(value?.distributionPlanRef) || !nonEmpty(value?.releasePlanRef)) violations.push('RUNTIME_PLAN_INVALID')
  if (!validCatalog(value?.playerSafeCatalog)) violations.push('CATALOG_INVALID')
  if (value?.sourcePayload?.sourceKind !== value?.sourceKind) violations.push('SOURCE_PAYLOAD_MISMATCH')
  if (value?.sourceKind === 'PERSONALIZED' && (!validPersonalizedPayload(value.sourcePayload as PersonalizedPackagePayloadV2) || 'scenarioFactRefs' in value.sourcePayload)) violations.push('PERSONALIZED_PAYLOAD_INVALID', 'MIXED_SOURCE_SEMANTICS')
  if (value?.sourceKind === 'BBL_SCENARIO' && (!validBblPayload(value.sourcePayload as BblScenarioPackagePayloadV2) || 'controlledLie' in value.sourcePayload)) violations.push('BBL_PAYLOAD_INVALID', 'MIXED_SOURCE_SEMANTICS')
  if (value?.sourceKind === 'BBL_SCENARIO') {
    const payload = value.sourcePayload as BblScenarioPackagePayloadV2
    if (payload.scenarioAuthorityCandidateRef?.gameId !== value.gameId || payload.scenarioAuthorityCandidateRef?.candidateFingerprint !== value.sourceLineage.sourceFingerprint || payload.scenarioAuthorityCandidateRef?.scenarioTemplateId !== value.sourceLineage.sourceId || payload.scenarioAuthorityCandidateRef?.scenarioTemplateVersion !== value.sourceLineage.sourceVersion) violations.push('SOURCE_PAYLOAD_MISMATCH')
    if (payload.canonicalPlayerEvidenceCatalogRef?.gameId !== value.gameId || payload.scenarioMissionBlueprintRef?.gameId !== value.gameId) violations.push('SOURCE_PAYLOAD_MISMATCH')
  }
  if (value?.status !== 'READY_FOR_PUBLICATION') violations.push('SOURCE_PAYLOAD_MISMATCH')
  if (!nonEmpty(value?.fingerprint) || authoritativePackageV2Fingerprint(value) !== value?.fingerprint) violations.push('FINGERPRINT_INVALID')
  return violations.length ? Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) }) : Object.freeze({ valid: true, value })
}

export function validateGameScenarioTruthV2(value: GameScenarioTruthV2): AuthorityContractResult<GameScenarioTruthV2> {
  const violations: AuthorityContractViolation[] = []
  if (value?.contractVersion !== GAME_SCENARIO_TRUTH_CONTRACT_V2) violations.push('INVALID_CONTRACT_VERSION')
  if (!['PERSONALIZED', 'BBL_SCENARIO'].includes(value?.sourceKind)) violations.push('UNKNOWN_SOURCE_KIND')
  if (!nonEmpty(value?.gameId)) violations.push('GAME_ID_REQUIRED')
  if (!validLineage(value?.sourceLineage, value?.sourceKind)) violations.push('SOURCE_LINEAGE_REQUIRED')
  if (!validRoles(value?.roleBindings, value?.gameId)) violations.push('ROLE_BINDING_INVALID')
  if (value?.status !== 'LOCKED') violations.push('TRUTH_STATUS_INVALID')
  if (value?.payload?.sourceKind !== value?.sourceKind) violations.push('SOURCE_PAYLOAD_MISMATCH')
  if (value?.sourceKind === 'PERSONALIZED' && (!validPersonalizedPayload(value.payload as PersonalizedTruthPayloadV2) || 'scenarioFactRefs' in value.payload)) violations.push('PERSONALIZED_PAYLOAD_INVALID', 'MIXED_SOURCE_SEMANTICS')
  if (value?.sourceKind === 'BBL_SCENARIO' && (!validBblPayload(value.payload as BblScenarioTruthPayloadV2) || 'controlledLie' in value.payload)) violations.push('BBL_PAYLOAD_INVALID', 'MIXED_SOURCE_SEMANTICS')
  if (!nonEmpty(value?.truthFingerprint) || gameScenarioTruthV2Fingerprint(value) !== value?.truthFingerprint) violations.push('FINGERPRINT_INVALID')
  return violations.length ? Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) }) : Object.freeze({ valid: true, value })
}

/** Compile-time-only proof helpers for future adapters; no persistence or publication. */
export type ScenarioV2SourceProof = Readonly<{ candidate: ScenarioAuthorityCandidate; facts: readonly ScenarioFact[] }>
export type PersonalizedV2SourceProof = Readonly<{ candidate: ControlledLieCandidate; catalog: CanonicalPlayerEvidenceCatalog }>
