import type { ScenarioAuthorityCandidate } from '../scenario/scenario.authority-candidate'
import { validateScenarioInvestigationGraph, type ScenarioInvestigationGraphOutputs } from '../scenario/scenario.investigation-graph'
import { validateScenarioMissionBlueprint, type ScenarioMissionBlueprint } from '../scenario/scenario.mission-blueprint'
import { canonicalPlayerEvidenceCatalogV2SemanticFingerprint, validateCanonicalPlayerEvidenceCatalogV2, type CanonicalPlayerEvidenceCatalogV2 } from './brain.canonical-player-evidence-catalog-v2'
import {
  AUTHORITATIVE_PACKAGE_CONTRACT_V2,
  authoritativePackageV2Fingerprint,
  validateAuthoritativeGamePackageV2,
  type AuthoritativeGamePackageV2,
  type AuthorityRoleBinding,
  type BblScenarioPackagePayloadV2,
  type PlayerSafeCatalogRef,
  type ScenarioMissionBlueprintRef,
  type ScenarioAuthorityCandidateRef,
} from './brain.authoritative-contract-v2'
import { createS01FinalTheoryBlueprintV2, type FinalTheoryBlueprintV2 } from './brain.final-theory-v2'

export type AuthoritativeGamePackageV2BuilderInput = Readonly<{
  candidate: ScenarioAuthorityCandidate
  investigation: ScenarioInvestigationGraphOutputs
  catalog: CanonicalPlayerEvidenceCatalogV2
  missionBlueprint: ScenarioMissionBlueprint
  finalTheoryBlueprint?: FinalTheoryBlueprintV2
}>

export type AuthoritativeGamePackageV2BuilderViolation =
  | 'CANDIDATE_INVALID'
  | 'GRAPH_INVALID'
  | 'RUNTIME_PLAN_INVALID'
  | 'RESILIENCE_PLAN_INVALID'
  | 'DISTRIBUTION_PLAN_INVALID'
  | 'RELEASE_PLAN_INVALID'
  | 'CATALOG_INVALID'
  | 'MISSION_BLUEPRINT_INVALID'
  | 'GAME_LINEAGE_MISMATCH'
  | 'SCENARIO_LINEAGE_MISMATCH'
  | 'FACT_SET_MISMATCH'
  | 'ROLE_BINDING_INVALID'
  | 'CATALOG_LINEAGE_MISMATCH'
  | 'MISSION_LINEAGE_MISMATCH'
  | 'EVIDENCE_MISSION_CROSS_CONTAMINATION'
  | 'EVIDENCE_COUNT_INVALID'
  | 'MISSION_COUNT_INVALID'
  | 'CANDIDATE_LINEAGE_MISMATCH'
  | 'PACKAGE_INVALID'

export type AuthoritativeGamePackageV2BuilderResult = Readonly<
  | { valid: true; package: AuthoritativeGamePackageV2 }
  | { valid: false; violations: readonly AuthoritativeGamePackageV2BuilderViolation[] }
>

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

const factSetFingerprint = (candidate: ScenarioAuthorityCandidate): string => `scenario-fact-set:${digest(candidate.truth.facts.map((fact) => fact.factId).sort())}`
const freeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach((nested) => freeze(nested))
    Object.freeze(value)
  }
  return value
}

function roleBindings(candidate: ScenarioAuthorityCandidate): readonly AuthorityRoleBinding[] {
  return Object.freeze(candidate.roleBindings.map((binding) => Object.freeze({ playerId: binding.playerId, role: binding.role })))
}

function catalogRef(catalog: CanonicalPlayerEvidenceCatalogV2): PlayerSafeCatalogRef {
  return Object.freeze({ gameId: catalog.gameId, catalogFingerprint: catalog.catalogFingerprint, semanticFingerprint: canonicalPlayerEvidenceCatalogV2SemanticFingerprint(catalog), entryCount: catalog.entries.length, contentVersion: catalog.contractVersion, contractVersion: catalog.contractVersion, sourceKind: catalog.sourceKind, sourceFingerprint: catalog.sourceLineage.sourceFingerprint })
}

function missionRef(blueprint: ScenarioMissionBlueprint): ScenarioMissionBlueprintRef {
  return Object.freeze({ gameId: blueprint.gameId, blueprintFingerprint: blueprint.fingerprint, schemaVersion: blueprint.schemaVersion, scenarioCandidateFingerprint: blueprint.scenarioCandidateFingerprint, graphFingerprint: blueprint.graphFingerprint, semanticMissionIds: Object.freeze(blueprint.entries.map((entry) => entry.semanticMissionId).sort()), missionSemantics: Object.freeze(blueprint.entries.map((entry) => Object.freeze({ semanticMissionId: entry.semanticMissionId, allowedPhase: entry.allowedPhase, eligibleRoles: Object.freeze([...entry.eligibleRoles]), targetType: entry.targetType, targetConstraint: entry.targetConstraint })).sort((left, right) => left.semanticMissionId.localeCompare(right.semanticMissionId))) })
}

function candidateRef(candidate: ScenarioAuthorityCandidate): ScenarioAuthorityCandidateRef {
  return Object.freeze({ gameId: candidate.gameId, candidateFingerprint: candidate.scenarioFingerprint, sourceKind: 'BBL_SCENARIO', scenarioTemplateId: candidate.source.templateId, scenarioTemplateVersion: candidate.source.templateVersion })
}

function validateDependencies(input: AuthoritativeGamePackageV2BuilderInput): AuthoritativeGamePackageV2BuilderViolation[] {
  const violations: AuthoritativeGamePackageV2BuilderViolation[] = []
  const { candidate, investigation, catalog, missionBlueprint } = input
  if (candidate.state !== 'CANDIDATE_ONLY' || candidate.source.type !== 'BBL_SCENARIO' || candidate.immutable !== true) violations.push('CANDIDATE_INVALID')
  if (validateScenarioInvestigationGraph(investigation.graph).length || investigation.graph.gameId !== candidate.gameId || investigation.graph.candidateFingerprint !== candidate.scenarioFingerprint || investigation.graph.source.type !== candidate.source.type || investigation.graph.source.templateId !== candidate.source.templateId || investigation.graph.source.templateVersion !== candidate.source.templateVersion) violations.push('GRAPH_INVALID', 'CANDIDATE_LINEAGE_MISMATCH')
  if (investigation.runtimePlan.immutable !== true || investigation.runtimePlan.gameId !== candidate.gameId || investigation.runtimePlan.sourceKind !== 'BBL_SCENARIO' || investigation.runtimePlan.sourceFingerprint !== investigation.graph.fingerprint || investigation.runtimePlan.distributionPlanRef !== investigation.distributionPlan.fingerprint || investigation.runtimePlan.releasePlanRef !== investigation.releasePlan.fingerprint) violations.push('RUNTIME_PLAN_INVALID')
  if (investigation.resiliencePlan.immutable !== true || investigation.resiliencePlan.gameId !== candidate.gameId || investigation.resiliencePlan.graphFingerprint !== investigation.graph.fingerprint || investigation.resiliencePlan.status !== 'RESILIENT') violations.push('RESILIENCE_PLAN_INVALID')
  if (investigation.distributionPlan.immutable !== true || investigation.distributionPlan.gameId !== candidate.gameId || investigation.distributionPlan.resiliencePlanFingerprint !== investigation.resiliencePlan.fingerprint || !investigation.distributionPlan.requiresCrossAudienceInteraction || investigation.distributionPlan.completeSolutionOwnedBySingleAudience) violations.push('DISTRIBUTION_PLAN_INVALID')
  if (investigation.releasePlan.immutable !== true || investigation.releasePlan.gameId !== candidate.gameId || investigation.releasePlan.graphFingerprint !== investigation.graph.fingerprint || investigation.releasePlan.resiliencePlanFingerprint !== investigation.resiliencePlan.fingerprint || investigation.releasePlan.distributionPlanFingerprint !== investigation.distributionPlan.fingerprint || investigation.releasePlan.completeReconstructionBeforeDeliberation || investigation.releasePlan.earliestCompleteReconstructionPhase !== 'DELIBERATION') violations.push('RELEASE_PLAN_INVALID')
  if (validateCanonicalPlayerEvidenceCatalogV2(catalog).length || catalog.sourceKind !== 'BBL_SCENARIO' || catalog.gameId !== candidate.gameId) violations.push('CATALOG_INVALID')
  const expectedEvidenceCount = candidate.source.templateId === 'S02' ? 8 : 10
  if (catalog.entries.length !== expectedEvidenceCount) violations.push('EVIDENCE_COUNT_INVALID')
  if (validateScenarioMissionBlueprint(missionBlueprint).length || missionBlueprint.gameId !== candidate.gameId || missionBlueprint.scenarioCandidateFingerprint !== candidate.scenarioFingerprint || missionBlueprint.graphFingerprint !== investigation.graph.fingerprint) violations.push('MISSION_BLUEPRINT_INVALID')
  if (missionBlueprint.entries.length !== 15) violations.push('MISSION_COUNT_INVALID')
  if (catalog.entries.length === 0 || catalog.sourceLineage.sourceFingerprint !== missionBlueprint.evidenceBlueprintFingerprint
    || catalog.entries.some((entry) => entry.sourceLineage.sourceKind !== 'BBL_SCENARIO' || entry.sourceLineage.scenarioBlueprintFingerprint !== missionBlueprint.evidenceBlueprintFingerprint || entry.sourceLineage.graphFingerprint !== investigation.graph.fingerprint)
  ) violations.push('CATALOG_LINEAGE_MISMATCH')
  if (missionBlueprint.entries.some((mission) => mission.relatedEvidenceContentKeys.some((key) => mission.playerSafeContent.text.includes(key)))) violations.push('EVIDENCE_MISSION_CROSS_CONTAMINATION')
  const graphFactIds = investigation.graph.factRefs.map((fact) => fact.factId).sort()
  const candidateFactIds = candidate.truth.facts.map((fact) => fact.factId).sort()
  if (stable(graphFactIds) !== stable(candidateFactIds)) violations.push('FACT_SET_MISMATCH')
  if (candidate.roleBindings.filter((binding) => binding.role === 'LIAR').length !== 1 || candidate.roleBindings.filter((binding) => binding.role === 'ACCOMPLICE').length !== 1 || candidate.roleBindings.filter((binding) => binding.role === 'SCAPEGOAT').length !== 1 || !candidate.roleBindings.some((binding) => binding.role === 'INVESTIGATOR') || candidate.roleBindings.find((binding) => binding.role === 'LIAR')?.playerId !== candidate.truth.actorPlayerId || candidate.truth.reconstruction.who.playerId !== candidate.truth.actorPlayerId) violations.push('ROLE_BINDING_INVALID')
  return [...new Set(violations)]
}

export function buildAuthoritativeGamePackageV2(input: AuthoritativeGamePackageV2BuilderInput): AuthoritativeGamePackageV2BuilderResult {
  const dependencyViolations = validateDependencies(input)
  if (dependencyViolations.length) return Object.freeze({ valid: false, violations: Object.freeze(dependencyViolations) })
  const { candidate, investigation, catalog, missionBlueprint } = input
  const catalogReference = catalogRef(catalog)
  const missionReference = missionRef(missionBlueprint)
  const payload: BblScenarioPackagePayloadV2 = Object.freeze({
    sourceKind: 'BBL_SCENARIO', scenarioTemplateId: candidate.source.templateId, scenarioTemplateVersion: candidate.source.templateVersion,
    scenarioAuthorityCandidateRef: candidateRef(candidate),
    scenarioCandidateFingerprint: candidate.scenarioFingerprint, scenarioFactSetFingerprint: factSetFingerprint(candidate), scenarioFacts: Object.freeze(candidate.truth.facts), scenarioFactRefs: Object.freeze(candidate.truth.facts.map((fact) => Object.freeze({ type: 'SCENARIO_FACT' as const, factId: fact.factId }))),
    roleBoundFactRefs: { liar: Object.freeze(candidate.roleTruthRefs.liar.factIds.map((factId) => Object.freeze({ type: 'SCENARIO_FACT' as const, factId }))), accomplice: Object.freeze(candidate.roleTruthRefs.accomplice.factIds.map((factId) => Object.freeze({ type: 'SCENARIO_FACT' as const, factId }))), scapegoat: candidate.roleTruthRefs.scapegoat.factRefs },
    secret: candidate.truth.secret, motive: { type: candidate.truth.motive.type, explanation: candidate.truth.motive.reason }, reconstruction: candidate.truth.reconstruction,
    scenarioInvestigationGraphRef: investigation.graph.fingerprint, scenarioResiliencePlan: investigation.resiliencePlan, scenarioDistributionPlan: investigation.distributionPlan, scenarioReleasePlan: investigation.releasePlan,
    canonicalPlayerEvidenceCatalogRef: catalogReference, scenarioMissionBlueprintRef: missionReference,
    finalTheoryBlueprint: input.finalTheoryBlueprint ?? createS01FinalTheoryBlueprintV2(),
  })
  const base: Omit<AuthoritativeGamePackageV2, 'fingerprint'> = {
    contractVersion: AUTHORITATIVE_PACKAGE_CONTRACT_V2, gameId: candidate.gameId, sourceKind: 'BBL_SCENARIO',
    sourceLineage: { sourceKind: 'BBL_SCENARIO', sourceId: candidate.source.templateId, sourceVersion: candidate.source.templateVersion, sourceFingerprint: candidate.scenarioFingerprint },
    roleBindings: roleBindings(candidate), investigationRuntimePlan: investigation.runtimePlan, distributionPlanRef: investigation.distributionPlan.fingerprint, releasePlanRef: investigation.releasePlan.fingerprint,
    playerSafeCatalog: catalogReference, sourcePayload: payload, status: 'READY_FOR_PUBLICATION', immutable: true,
  }
  const packageValue = freeze({ ...base, fingerprint: authoritativePackageV2Fingerprint(base) })
  const contractResult = validateAuthoritativeGamePackageV2(packageValue)
  if (!contractResult.valid) return Object.freeze({ valid: false, violations: Object.freeze(['PACKAGE_INVALID' as const]) })
  return Object.freeze({ valid: true, package: packageValue })
}
