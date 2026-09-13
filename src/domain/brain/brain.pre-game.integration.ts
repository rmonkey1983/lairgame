import { createTruthSeed, type TruthAtom, type TruthSeedInput } from './brain.truth-seed'
import { assessTruthSeedEligibility, createTruthSeedSafetyAssessment, type TruthSeedEligibilityReason, type TruthSeedSafetyAssessmentInput } from './brain.truth-seed.safety'
import { createControlledLieCandidate, type ControlledLieCandidateInput, type ControlledLieViolation } from './brain.truth-seed.lie'
import { compilePreGameScenario, type PreGameScenarioCompileViolation, type PreGameScenarioDraft, type ScenarioLieSlot, type ScenarioSkeletonReference } from './brain.scenario-compiler'
import { bindPersonalizedScenarioToLiar, type PersonalizedScenarioCandidate, type ScenarioRoleBindingContext, type ScenarioRoleBindingViolation } from './brain.scenario-role-binding'
import { validatePersonalizedScenarioIntegrity, type ScenarioIntegrityMetadata } from './brain.scenario-integrity'

export type PersonalizationPipelineStage = 'TRUTH_SEED' | 'SAFETY' | 'CONTROLLED_LIE' | 'SCENARIO_COMPILATION' | 'ROLE_BINDING' | 'INTEGRITY'

export type PersonalizedPreGameInput = Readonly<{
  truthSeed: TruthSeedInput
  safetyAssessment?: TruthSeedSafetyAssessmentInput
  normalizedAtoms: readonly TruthAtom[]
  controlledLie: Omit<ControlledLieCandidateInput, 'truthSeed' | 'eligibility'>
  baseScenario: ScenarioSkeletonReference
  lieSlot: ScenarioLieSlot
  roleContext: ScenarioRoleBindingContext
  integrityMetadata?: ScenarioIntegrityMetadata
}>

export type PersonalizationReadyResult = Readonly<{
  status: 'PERSONALIZATION_READY'
  gameId: string
  scenarioCandidate: PersonalizedScenarioCandidate
  scenarioDraft: PreGameScenarioDraft
}>

export type PersonalizationUnavailableResult = Readonly<{
  status: 'PERSONALIZATION_UNAVAILABLE'
  failedStage: PersonalizationPipelineStage
  reason: string
  reasons: readonly string[]
  fallbackScenario: Readonly<{
    available: boolean
    baseScenario: ScenarioSkeletonReference | null
  }>
}>

export type InvalidPersonalizationInputResult = Readonly<{
  status: 'INVALID_INPUT'
  reason: 'INTEGRATION_INPUT_INVALID'
  fallbackScenario: Readonly<{
    available: boolean
    baseScenario: ScenarioSkeletonReference | null
  }>
}>

export type PersonalizedPreGameResult = PersonalizationReadyResult | PersonalizationUnavailableResult | InvalidPersonalizationInputResult

function frozenFallback(baseScenario: ScenarioSkeletonReference | null) {
  return Object.freeze({ available: baseScenario !== null, baseScenario: baseScenario ? Object.freeze({ ...baseScenario }) : null })
}

function unavailable(
  failedStage: PersonalizationPipelineStage,
  reasons: readonly string[],
  baseScenario: ScenarioSkeletonReference | null,
): PersonalizationUnavailableResult {
  const safeReasons = [...new Set(reasons)]
  return Object.freeze({ status: 'PERSONALIZATION_UNAVAILABLE' as const, failedStage, reason: safeReasons[0] ?? 'PERSONALIZATION_STAGE_FAILED', reasons: Object.freeze(safeReasons), fallbackScenario: frozenFallback(baseScenario) })
}

function invalidInput(baseScenario: ScenarioSkeletonReference | null): InvalidPersonalizationInputResult {
  return Object.freeze({ status: 'INVALID_INPUT' as const, reason: 'INTEGRATION_INPUT_INVALID' as const, fallbackScenario: frozenFallback(baseScenario) })
}

function structurallyValid(input: PersonalizedPreGameInput): boolean {
  return Boolean(input)
    && typeof input.truthSeed === 'object' && input.truthSeed !== null
    && Array.isArray(input.normalizedAtoms)
    && typeof input.controlledLie === 'object' && input.controlledLie !== null
    && typeof input.controlledLie.sourceAtomId === 'string'
    && typeof input.controlledLie.transformation === 'object' && input.controlledLie.transformation !== null
    && input.baseScenario !== undefined
    && input.lieSlot !== undefined
    && input.roleContext !== undefined
}

/** Orchestrates existing domain stages; it never publishes, persists, or executes a scenario. */
export function preparePersonalizedPreGame(input: PersonalizedPreGameInput): PersonalizedPreGameResult {
  const baseScenario = input?.baseScenario ?? null
  if (!structurallyValid(input)) return invalidInput(baseScenario)

  const seedResult = createTruthSeed(input.truthSeed)
  if (!seedResult.valid) return unavailable('TRUTH_SEED', seedResult.violations, baseScenario)
  const truthSeed = { ...seedResult.truthSeed, normalizedAtoms: input.normalizedAtoms.map((atom) => ({ ...atom })) }

  const assessment = input.safetyAssessment
    ? createTruthSeedSafetyAssessment(input.safetyAssessment)
    : undefined
  const eligibility = assessTruthSeedEligibility(truthSeed, assessment?.valid ? assessment.assessment : undefined)
  if (eligibility.outcome === 'REJECTED' || eligibility.outcome === 'LIMITED') {
    return unavailable('SAFETY', eligibility.reasons, baseScenario)
  }

  const lieResult = createControlledLieCandidate({ ...input.controlledLie, truthSeed, eligibility })
  if (!lieResult.valid) return unavailable('CONTROLLED_LIE', lieResult.violations, baseScenario)

  const compilation = compilePreGameScenario({ baseScenario: input.baseScenario, controlledLieCandidates: [lieResult.candidate], lieSlot: input.lieSlot })
  if (!compilation.valid) return unavailable('SCENARIO_COMPILATION', compilation.violations, baseScenario)

  const binding = bindPersonalizedScenarioToLiar(compilation.draft, input.roleContext)
  if (!binding.valid) return unavailable('ROLE_BINDING', binding.violations, baseScenario)
  if (input.integrityMetadata) {
    const integrity = validatePersonalizedScenarioIntegrity({ personalizedCandidate: binding.candidate, scenarioSkeleton: input.baseScenario, lieSlot: input.lieSlot, metadata: input.integrityMetadata })
    if (integrity.status !== 'SOLVABLE') return unavailable('INTEGRITY', integrity.reasons, baseScenario)
  }

  return Object.freeze({ status: 'PERSONALIZATION_READY' as const, gameId: binding.candidate.gameId, scenarioCandidate: binding.candidate, scenarioDraft: compilation.draft })
}

export type { ControlledLieViolation, PreGameScenarioCompileViolation, ScenarioRoleBindingViolation, TruthSeedEligibilityReason }
