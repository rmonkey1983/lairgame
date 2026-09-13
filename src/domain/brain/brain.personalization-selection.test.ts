import { describe, expect, it } from 'vitest'
import type { PersonalizationCandidatePool } from './brain.personalization-pool'
import { selectPersonalizationCandidate } from './brain.personalization-selection'

const ref = (id: string, slotId = 'slot-1', transformationKind = 'VALUE_SUBSTITUTION' as const) => ({ pipelineCandidateId: `pipeline-${id}`, scenarioCandidateId: id, slotId, transformationKind, status: 'READY' as const, failedStage: null })
const pool = (refs: ReturnType<typeof ref>[]): PersonalizationCandidatePool => Object.freeze({ gameId: 'game-1', totalCandidates: refs.length, readyCandidates: refs.length, submittedTruthSeeds: refs.length, safetyPassed: refs.length, controlledLieReady: refs.length, scenarioCompatible: refs.length, roleBound: refs.length, solvable: refs.length, rejectedByStage: { TRUTH_SEED: 0, SAFETY: 0, CONTROLLED_LIE: 0, SCENARIO_COMPILATION: 0, ROLE_BINDING: 0, INTEGRITY: 0, INVALID_INPUT: 0 }, rejectedByReason: {}, personalizationAvailable: refs.length > 0, fallbackRequired: refs.length === 0, candidateRefs: refs, fingerprint: 'pool' })

describe('Personalization Candidate Selection v0.34', () => {
  it('selects one ready candidate and preserves alternates', () => {
    const result = selectPersonalizationCandidate(pool([ref('b'), ref('a')]))
    expect(result.status).toBe('CANDIDATE_SELECTED')
    if (result.status !== 'CANDIDATE_SELECTED') return
    expect(result.selectedCandidate.scenarioCandidateId).toBe('a')
    expect(result.alternateReadyCandidates).toHaveLength(1)
    expect(result.reason).toBe('DETERMINISTIC_TIE_BREAK')
  })
  it('respects explicit slot policy independent of input order', () => {
    const result = selectPersonalizationCandidate(pool([ref('a', 'slot-a'), ref('b', 'slot-preferred')]), { preferredSlotIds: ['slot-preferred'] })
    expect(result.status).toBe('CANDIDATE_SELECTED')
    if (result.status === 'CANDIDATE_SELECTED') expect(result.selectedCandidate.scenarioCandidateId).toBe('b')
  })
  it('falls back without ready candidates and rejects an inconsistent pool', () => {
    const empty = selectPersonalizationCandidate(pool([]))
    expect(empty).toMatchObject({ status: 'FALLBACK_REQUIRED', baseGameRemainsValid: true })
    const invalid = { ...pool([ref('a')]), readyCandidates: 0 }
    expect(selectPersonalizationCandidate(invalid)).toEqual({ status: 'INVALID_POOL', reason: 'POOL_INVALID' })
  })
  it('does not expose story content or mutate the pool', () => {
    const original = pool([ref('a'), ref('b')])
    const before = JSON.stringify(original)
    const result = selectPersonalizationCandidate(original)
    expect(JSON.stringify(original)).toBe(before)
    expect(JSON.stringify(result)).not.toContain('storyText')
    expect(JSON.stringify(result)).not.toContain('raw')
    expect(Object.isFrozen(result)).toBe(true)
  })
})
