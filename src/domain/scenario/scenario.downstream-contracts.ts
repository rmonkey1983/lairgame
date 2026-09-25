import type { ScenarioFactRef } from './scenario.types'

export const SCENARIO_INVESTIGATION_PHASES = Object.freeze([
  'DISCOVERY', 'COMPARISON', 'PRESSURE', 'DELIBERATION',
] as const)
export type ScenarioInvestigationPhase = typeof SCENARIO_INVESTIGATION_PHASES[number]
export type ReconstructionDimension = 'WHO' | 'WHAT' | 'WHY'
export type InvestigationInformationStrength = 'HARD' | 'SOFT' | 'NOISE'

/** Source-neutral provenance envelope. Legacy fragment identity is wrapped, not reinterpreted. */
export type InvestigationInformationSourceRef = Readonly<
  | { sourceKind: 'BBL_SCENARIO'; factRef: ScenarioFactRef; valueSelector?: string }
  | { sourceKind: 'LEGACY_PERSONALIZED'; sourceFingerprint: string; referenceId: string }
>

export type InvestigationReleaseConstraint = Readonly<{
  earliest: ScenarioInvestigationPhase
  latest?: ScenarioInvestigationPhase
  requiredBy?: ScenarioInvestigationPhase
}>

/** Copy-free package-facing unit; strength and coverage are structural only. */
export type InvestigationInformationUnit = Readonly<{
  unitId: string
  sourceRefs: readonly InvestigationInformationSourceRef[]
  strength: InvestigationInformationStrength
  reasoningContribution: readonly ReconstructionDimension[]
  decisive: boolean
  release: InvestigationReleaseConstraint
}>

export type ScenarioInvestigationInformationUnit = Readonly<Omit<InvestigationInformationUnit, 'sourceRefs'> & {
  sourceRefs: readonly Readonly<{ sourceKind: 'BBL_SCENARIO'; factRef: ScenarioFactRef; valueSelector?: string }>[]
}>

/** Opaque target keeps the common contract free of either pipeline's solve semantics. */
export type InvestigationTargetRef = Readonly<{
  targetKind: string
  targetFingerprint: string
  dimensions: readonly string[]
}>

export type InvestigationRuntimePath = Readonly<{
  pathId: string
  informationUnitIds: readonly string[]
  decisive: boolean
}>

/**
 * Future common adapter envelope. It has no CORE/DECOY or lie-side fields;
 * source-specific authority remains in the pipeline that produced each ref.
 */
export type InvestigationRuntimePlan = Readonly<{
  gameId: string
  sourceKind: 'LEGACY_PERSONALIZED' | 'BBL_SCENARIO'
  sourceFingerprint: string
  target: InvestigationTargetRef
  informationUnits: readonly InvestigationInformationUnit[]
  decisivePaths: readonly InvestigationRuntimePath[]
  distributionPlanRef: string
  releasePlanRef: string
  fingerprint: string
  immutable: true
}>

export type ScenarioResiliencePath = Readonly<{
  pathId: string
  informationUnitIds: readonly string[]
  supports: readonly ReconstructionDimension[]
  decisive: true
  independenceGroup: string
}>

export type ScenarioResilienceStatus = 'RESILIENT' | 'INSUFFICIENT_REDUNDANCY' | 'SINGLE_POINT_OF_FAILURE' | 'INCOMPLETE_RECONSTRUCTION'

export type ScenarioResiliencePlan = Readonly<{
  gameId: string
  graphFingerprint: string
  paths: readonly ScenarioResiliencePath[]
  independentPathSets: readonly (readonly string[])[]
  coveredDimensions: readonly ReconstructionDimension[]
  singlePointOfFailureUnitIds: readonly string[]
  finalReconstructionReachable: boolean
  status: ScenarioResilienceStatus
  fingerprint: string
  immutable: true
}>

export type ScenarioDistributionAudience = Readonly<{ type: 'TABLE' | 'PLAYER'; audienceRef: string }>
export type ScenarioInformationAssignment = Readonly<{ informationUnitId: string; audience: ScenarioDistributionAudience }>
export type ScenarioDistributionCoverage = Readonly<{
  audience: ScenarioDistributionAudience
  informationUnitIds: readonly string[]
  coveredDimensions: readonly ReconstructionDimension[]
  decisiveInformationUnitIds: readonly string[]
  scapegoatAmbiguityFactRefs: readonly ScenarioFactRef[]
  ownsCompleteReconstruction: boolean
}>

export type ScenarioDistributionPlan = Readonly<{
  gameId: string
  resiliencePlanFingerprint: string
  assignments: readonly ScenarioInformationAssignment[]
  audienceCoverage: readonly ScenarioDistributionCoverage[]
  completeSolutionOwnedBySingleAudience: false
  requiresCrossAudienceInteraction: true
  decisiveInformationDistributed: true
  scapegoatAmbiguityFactRefs: readonly ScenarioFactRef[]
  fingerprint: string
  immutable: true
}>

export type ScenarioReleaseUnitConstraint = Readonly<{
  informationUnitId: string
  earliest: ScenarioInvestigationPhase
  latest?: ScenarioInvestigationPhase
  requiredBy?: ScenarioInvestigationPhase
  decisive: boolean
}>
export type ScenarioCumulativeExposureConstraint = Readonly<{
  throughPhase: ScenarioInvestigationPhase
  exposedUnitIds: readonly string[]
  exposedDimensions: readonly ReconstructionDimension[]
  completeReconstructionAvailable: boolean
}>

export type ScenarioReleasePlan = Readonly<{
  gameId: string
  graphFingerprint: string
  resiliencePlanFingerprint: string
  distributionPlanFingerprint: string
  unitConstraints: readonly ScenarioReleaseUnitConstraint[]
  cumulativeExposure: readonly ScenarioCumulativeExposureConstraint[]
  earliestCompleteReconstructionPhase: 'DELIBERATION'
  completeReconstructionBeforeDeliberation: false
  fingerprint: string
  immutable: true
}>
