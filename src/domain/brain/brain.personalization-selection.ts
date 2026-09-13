import type { ControlledLieTransformationKind } from './brain.truth-seed.lie'
import type { PersonalizationCandidatePool } from './brain.personalization-pool'

export type PersonalizationSelectionPolicy = Readonly<{
  preferredSlotIds?: readonly string[]
  preferredTransformationKinds?: readonly ControlledLieTransformationKind[]
}>

export type PersonalizationSelectionReason =
  | 'ONLY_READY_CANDIDATE'
  | 'SCENARIO_SLOT_PRIORITY'
  | 'TRANSFORMATION_POLICY'
  | 'DETERMINISTIC_TIE_BREAK'
  | 'NO_READY_CANDIDATE'

export type PersonalizationSelectionResult =
  | Readonly<{
    status: 'CANDIDATE_SELECTED'
    gameId: string
    selectedCandidate: PersonalizationCandidatePool['candidateRefs'][number]
    selectionPolicy: PersonalizationSelectionPolicy
    reason: Exclude<PersonalizationSelectionReason, 'NO_READY_CANDIDATE'>
    fingerprint: string
    alternateReadyCandidates: readonly PersonalizationCandidatePool['candidateRefs'][number][]
  }>
  | Readonly<{
    status: 'FALLBACK_REQUIRED'
    gameId: string
    reason: 'NO_READY_CANDIDATE'
    baseGameRemainsValid: true
    fingerprint: string
  }>
  | Readonly<{ status: 'INVALID_POOL'; reason: 'POOL_INVALID' }>

function stable(value: unknown): string { return JSON.stringify(value) }

function freezePolicy(policy: PersonalizationSelectionPolicy): PersonalizationSelectionPolicy {
  return Object.freeze({
    ...(policy.preferredSlotIds ? { preferredSlotIds: Object.freeze([...policy.preferredSlotIds]) } : {}),
    ...(policy.preferredTransformationKinds ? { preferredTransformationKinds: Object.freeze([...policy.preferredTransformationKinds]) } : {}),
  })
}

function structurallyValid(pool: PersonalizationCandidatePool): boolean {
  if (!pool || typeof pool.gameId !== 'string' || pool.gameId.trim() === '' || !Array.isArray(pool.candidateRefs)) return false
  const readyCount = pool.candidateRefs.filter((ref) => ref.status === 'READY').length
  if (pool.totalCandidates !== pool.candidateRefs.length || pool.readyCandidates !== readyCount || pool.solvable !== readyCount) return false
  if (pool.personalizationAvailable !== (readyCount > 0) || pool.fallbackRequired !== (readyCount === 0)) return false
  const ids = pool.candidateRefs.map((ref) => ref.scenarioCandidateId).filter((id): id is string => id !== null)
  if (new Set(ids).size !== ids.length) return false
  return pool.candidateRefs.every((ref) => ref.status === 'READY'
    ? typeof ref.scenarioCandidateId === 'string' && ref.scenarioCandidateId.length > 0 && typeof ref.slotId === 'string' && ref.slotId.length > 0 && typeof ref.transformationKind === 'string' && ref.failedStage === null
    : ref.status === 'REJECTED' && ref.failedStage !== null)
}

function rank<T>(values: readonly T[] | undefined, value: T): number {
  const index = values?.indexOf(value) ?? -1
  return index < 0 ? Number.MAX_SAFE_INTEGER : index
}

/** Selects one already-ready game candidate; it never reruns upstream validation. */
export function selectPersonalizationCandidate(
  pool: PersonalizationCandidatePool,
  policy: PersonalizationSelectionPolicy = {},
): PersonalizationSelectionResult {
  if (!structurallyValid(pool) || !policy || !Array.isArray(policy.preferredSlotIds ?? []) || !Array.isArray(policy.preferredTransformationKinds ?? [])) {
    return { status: 'INVALID_POOL', reason: 'POOL_INVALID' }
  }

  const selectionPolicy = freezePolicy(policy)
  const ready = pool.candidateRefs.filter((ref) => ref.status === 'READY')
  const fingerprint = `personalization-selection:${stable({ gameId: pool.gameId, policy: selectionPolicy, ready: ready.map((ref) => ({ id: ref.scenarioCandidateId, slotId: ref.slotId, transformationKind: ref.transformationKind })).sort((a, b) => String(a.id).localeCompare(String(b.id))) })}`
  if (ready.length === 0) return Object.freeze({ status: 'FALLBACK_REQUIRED' as const, gameId: pool.gameId, reason: 'NO_READY_CANDIDATE' as const, baseGameRemainsValid: true as const, fingerprint })

  const sorted = [...ready].sort((a, b) => {
    const slot = rank(selectionPolicy.preferredSlotIds, a.slotId) - rank(selectionPolicy.preferredSlotIds, b.slotId)
    if (slot !== 0) return slot
    const transformation = rank(selectionPolicy.preferredTransformationKinds, a.transformationKind) - rank(selectionPolicy.preferredTransformationKinds, b.transformationKind)
    if (transformation !== 0) return transformation
    return `${pool.gameId}:${a.scenarioCandidateId}`.localeCompare(`${pool.gameId}:${b.scenarioCandidateId}`)
  })
  const selected = sorted[0]
  const slotDifferentiated = selectionPolicy.preferredSlotIds?.some((slot) => ready.some((ref) => ref.slotId === slot)) === true
    && sorted.some((ref, index) => index > 0 && ref.slotId !== selected.slotId)
  const transformationDifferentiated = !slotDifferentiated && selectionPolicy.preferredTransformationKinds?.some((kind) => ready.some((ref) => ref.transformationKind === kind)) === true
    && sorted.some((ref, index) => index > 0 && ref.transformationKind !== selected.transformationKind)
  const reason = ready.length === 1 ? 'ONLY_READY_CANDIDATE' : slotDifferentiated ? 'SCENARIO_SLOT_PRIORITY' : transformationDifferentiated ? 'TRANSFORMATION_POLICY' : 'DETERMINISTIC_TIE_BREAK'
  return Object.freeze({ status: 'CANDIDATE_SELECTED' as const, gameId: pool.gameId, selectedCandidate: Object.freeze({ ...selected }), selectionPolicy, reason, fingerprint, alternateReadyCandidates: Object.freeze(sorted.slice(1).map((ref) => Object.freeze({ ...ref }))) })
}
