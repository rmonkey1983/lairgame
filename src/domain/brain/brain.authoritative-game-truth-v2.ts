import {
  GAME_SCENARIO_TRUTH_CONTRACT_V2,
  gameScenarioTruthV2Fingerprint,
  validateAuthoritativeGamePackageV2,
  validateGameScenarioTruthV2,
  type AuthoritativeGamePackageV2,
  type BblScenarioPackagePayloadV2,
  type GameScenarioTruthV2,
} from './brain.authoritative-contract-v2'

export type AuthoritativeGameTruthV2Result = Readonly<
  | { valid: true; truth: GameScenarioTruthV2 }
  | { valid: false; violations: readonly string[] }
>

/** Builds the immutable V2 truth snapshot without publishing or persisting it. */
export function buildGameScenarioTruthV2(gameId: string, packageValue: AuthoritativeGamePackageV2): AuthoritativeGameTruthV2Result {
  const packageResult = validateAuthoritativeGamePackageV2(packageValue)
  if (!packageResult.valid || packageValue.gameId !== gameId || packageValue.sourceKind !== 'BBL_SCENARIO') {
    return Object.freeze({ valid: false, violations: Object.freeze(['PACKAGE_INVALID']) })
  }
  const payload = packageValue.sourcePayload as BblScenarioPackagePayloadV2
  const base: Omit<GameScenarioTruthV2, 'truthFingerprint'> = {
    contractVersion: GAME_SCENARIO_TRUTH_CONTRACT_V2,
    gameId,
    sourceKind: 'BBL_SCENARIO',
    sourceLineage: packageValue.sourceLineage,
    roleBindings: packageValue.roleBindings,
    status: 'LOCKED',
    payload: {
      sourceKind: 'BBL_SCENARIO',
      scenarioTemplateId: payload.scenarioTemplateId,
      scenarioTemplateVersion: payload.scenarioTemplateVersion,
      scenarioCandidateFingerprint: payload.scenarioCandidateFingerprint,
      facts: payload.scenarioFacts,
      secret: payload.secret,
      motive: payload.motive,
      reconstruction: payload.reconstruction,
      roleBoundFactRefs: payload.roleBoundFactRefs,
      investigationRuntimePlanRef: packageValue.investigationRuntimePlan.fingerprint,
    },
    immutable: true,
  }
  const truth = Object.freeze({ ...base, truthFingerprint: gameScenarioTruthV2Fingerprint(base) })
  const validation = validateGameScenarioTruthV2(truth)
  return validation.valid ? Object.freeze({ valid: true, truth }) : Object.freeze({ valid: false, violations: Object.freeze(validation.violations) })
}
