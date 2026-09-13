import type { PersonalizedPreGameResult, PersonalizationPipelineStage } from './brain.pre-game.integration'
import type { ScenarioIntegrityResult } from './brain.scenario-integrity'
import type { ControlledLieTransformationKind } from './brain.truth-seed.lie'

export type PersonalizationChainResult = Readonly<{
  gameId: string
  pipelineResult: PersonalizedPreGameResult
  integrityResult?: ScenarioIntegrityResult
  /** Optional because older pipeline results do not carry this aggregate fact. */
  submittedTruthSeed?: boolean
}>

export type PersonalizationCandidatePool = Readonly<{
  gameId: string
  totalCandidates: number
  readyCandidates: number
  submittedTruthSeeds: number
  safetyPassed: number
  controlledLieReady: number
  scenarioCompatible: number
  roleBound: number
  solvable: number
  rejectedByStage: Readonly<Record<PersonalizationPipelineStage | 'INVALID_INPUT', number>>
  rejectedByReason: Readonly<Record<string, number>>
  personalizationAvailable: boolean
  fallbackRequired: boolean
  candidateRefs: readonly Readonly<{
    pipelineCandidateId: string | null
    scenarioCandidateId: string | null
    slotId: string | null
    transformationKind: ControlledLieTransformationKind | null
    status: 'READY' | 'REJECTED'
    failedStage: PersonalizationPipelineStage | 'INVALID_INPUT' | null
  }>[]
  fingerprint: string
}>

export type PersonalizationPoolResult =
  | { valid: true; pool: PersonalizationCandidatePool }
  | { valid: false; reason: 'INVALID_INPUT' }

const stages: readonly PersonalizationPipelineStage[] = ['TRUTH_SEED', 'SAFETY', 'CONTROLLED_LIE', 'SCENARIO_COMPILATION', 'ROLE_BINDING', 'INTEGRITY']

function stable(value: unknown): string {
  return JSON.stringify(value)
}

function emptyStageCounts(): Record<PersonalizationPipelineStage | 'INVALID_INPUT', number> {
  return { TRUTH_SEED: 0, SAFETY: 0, CONTROLLED_LIE: 0, SCENARIO_COMPILATION: 0, ROLE_BINDING: 0, INTEGRITY: 0, INVALID_INPUT: 0 }
}

function increment(target: Record<string, number>, key: string): void {
  target[key] = (target[key] ?? 0) + 1
}

function pipelineGameId(chain: PersonalizationChainResult): string | null {
  if (chain.pipelineResult.status === 'PERSONALIZATION_READY') return chain.pipelineResult.gameId
  if (chain.pipelineResult.status === 'PERSONALIZATION_UNAVAILABLE') return chain.pipelineResult.fallbackScenario.baseScenario?.gameId ?? null
  return null
}

function passedThrough(pipeline: PersonalizedPreGameResult, stage: PersonalizationPipelineStage): boolean {
  if (pipeline.status === 'PERSONALIZATION_READY') return true
  if (pipeline.status === 'INVALID_INPUT') return false
  return stages.indexOf(pipeline.failedStage) > stages.indexOf(stage)
}

function sanitizedReasons(chain: PersonalizationChainResult): { stage: PersonalizationPipelineStage | 'INVALID_INPUT' | null; reasons: readonly string[] } {
  if (chain.pipelineResult.status === 'INVALID_INPUT') return { stage: 'INVALID_INPUT', reasons: ['INTEGRATION_INPUT_INVALID'] }
  if (chain.pipelineResult.status === 'PERSONALIZATION_UNAVAILABLE') return { stage: chain.pipelineResult.failedStage, reasons: chain.pipelineResult.reasons }
  if (!chain.integrityResult) return { stage: 'INTEGRITY', reasons: ['INTEGRITY_RESULT_REQUIRED'] }
  if (chain.integrityResult.status !== 'SOLVABLE') return { stage: 'INTEGRITY', reasons: chain.integrityResult.reasons }
  return { stage: null, reasons: [] }
}

function frozenPool(pool: PersonalizationCandidatePool): PersonalizationCandidatePool {
  return Object.freeze({
    ...pool,
    rejectedByStage: Object.freeze({ ...pool.rejectedByStage }),
    rejectedByReason: Object.freeze({ ...pool.rejectedByReason }),
    candidateRefs: Object.freeze(pool.candidateRefs.map((ref) => Object.freeze({ ...ref }))),
  })
}

/** Aggregates already-produced pipeline results; it never reruns a domain stage. */
export function buildPersonalizationCandidatePool(gameId: string, chains: readonly PersonalizationChainResult[]): PersonalizationPoolResult {
  if (!gameId.trim() || !Array.isArray(chains)) return { valid: false, reason: 'INVALID_INPUT' }
  if (chains.some((chain) => !chain || chain.gameId !== gameId || pipelineGameId(chain) !== gameId)) return { valid: false, reason: 'INVALID_INPUT' }

  const rejectedByStage = emptyStageCounts()
  const rejectedByReason: Record<string, number> = {}
  const candidateRefs: PersonalizationCandidatePool['candidateRefs'][number][] = []
  let submittedTruthSeeds = 0
  let safetyPassed = 0
  let controlledLieReady = 0
  let scenarioCompatible = 0
  let roleBound = 0
  let solvable = 0
  let readyCandidates = 0

  for (const chain of chains) {
    if (chain.submittedTruthSeed === true) submittedTruthSeeds += 1
    if (passedThrough(chain.pipelineResult, 'SAFETY')) safetyPassed += 1
    if (passedThrough(chain.pipelineResult, 'CONTROLLED_LIE')) controlledLieReady += 1
    if (passedThrough(chain.pipelineResult, 'SCENARIO_COMPILATION')) scenarioCompatible += 1
    if (passedThrough(chain.pipelineResult, 'ROLE_BINDING')) roleBound += 1

    const candidateId = chain.pipelineResult.status === 'PERSONALIZATION_READY' ? chain.pipelineResult.scenarioCandidate.controlledLieId : null
    const scenarioCandidateId = chain.pipelineResult.status === 'PERSONALIZATION_READY' ? chain.pipelineResult.scenarioCandidate.id : null
    const slotId = chain.integrityResult?.reconstruction?.lieSlotId ?? null
    const transformationKind = chain.pipelineResult.status === 'PERSONALIZATION_READY' ? chain.pipelineResult.scenarioCandidate.transformationKind : null
    const failure = sanitizedReasons(chain)
    const isReady = chain.pipelineResult.status === 'PERSONALIZATION_READY' && chain.integrityResult?.status === 'SOLVABLE'
    if (isReady) {
      solvable += 1
      readyCandidates += 1
    } else {
      rejectedByStage[failure.stage ?? 'INTEGRITY'] += 1
      for (const reason of failure.reasons) increment(rejectedByReason, reason)
    }
    candidateRefs.push({ pipelineCandidateId: candidateId, scenarioCandidateId, slotId: isReady ? slotId : null, transformationKind: isReady ? transformationKind ?? null : null, status: isReady ? 'READY' : 'REJECTED', failedStage: isReady ? null : failure.stage ?? 'INTEGRITY' })
  }

  candidateRefs.sort((first, second) => `${first.scenarioCandidateId ?? ''}:${first.failedStage ?? ''}`.localeCompare(`${second.scenarioCandidateId ?? ''}:${second.failedStage ?? ''}`))
  const fingerprint = `personalization-pool:${stable({ gameId, chains: candidateRefs, metrics: { submittedTruthSeeds, safetyPassed, controlledLieReady, scenarioCompatible, roleBound, solvable, readyCandidates }, rejectedByReason })}`
  return { valid: true, pool: frozenPool({ gameId, totalCandidates: chains.length, readyCandidates, submittedTruthSeeds, safetyPassed, controlledLieReady, scenarioCompatible, roleBound, solvable, rejectedByStage, rejectedByReason, personalizationAvailable: readyCandidates > 0, fallbackRequired: readyCandidates === 0, candidateRefs, fingerprint }) }
}
