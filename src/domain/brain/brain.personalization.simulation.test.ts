import { describe, expect, it } from 'vitest'
import { formatSimulationEvaluation, SIMULATION_PLAYER_COUNT, simulatePersonalizationEvaluation, SYNTHETIC_CORPUS_SIZE } from './brain.personalization.simulation'

describe('Personalization Operational Simulation Harness v0.40A', () => {
  it('uses the required synthetic corpus and supports 30-player sessions', () => {
    const evaluation = simulatePersonalizationEvaluation()
    expect(evaluation.corpusSize).toBeGreaterThanOrEqual(100)
    expect(evaluation.sessions).toHaveLength(9)
    expect(evaluation.sessions.every((session) => session.metrics.players === SIMULATION_PLAYER_COUNT)).toBe(true)
    expect(SYNTHETIC_CORPUS_SIZE).toBe(100)
  })

  it('produces both a successful and a complete fallback session', () => {
    const { sessions } = simulatePersonalizationEvaluation()
    expect(sessions.find((session) => session.profile === 'STRONG_INPUT')).toMatchObject({ outcome: 'PERSONALIZATION_AVAILABLE', readyCandidates: 30 })
    expect(sessions.find((session) => session.profile === 'ZERO_USABLE')).toMatchObject({ outcome: 'FALLBACK_REQUIRED', readyCandidates: 0 })
  })

  it('covers safety, role, slot, known-guest and confirmation drop-off profiles', () => {
    const { sessions } = simulatePersonalizationEvaluation()
    expect(sessions.find((session) => session.profile === 'SAFETY_HEAVY')?.metrics.safetyBlocked).toBe(30)
    expect(sessions.find((session) => session.profile === 'LOW_LIAR_ELIGIBILITY')?.metrics.roleIneligibleLosses).toBe(30)
    expect(sessions.find((session) => session.profile === 'LOW_SLOT_COVERAGE')?.metrics.scenarioCompatibleCandidates).toBe(0)
    expect(sessions.find((session) => session.profile === 'KNOWN_BY_GUEST')?.metrics.trustedMaterials).toBe(30)
    expect(sessions.find((session) => session.profile === 'CONFIRMATION_HEAVY')?.metrics.confirmationRequiredAtoms).toBeGreaterThan(0)
  })

  it('reconciles yield stages and keeps fallback valid', () => {
    const evaluation = simulatePersonalizationEvaluation()
    for (const session of evaluation.sessions) {
      const { metrics } = session
      expect(metrics.trustedMaterials).toBeLessThanOrEqual(metrics.submittedTruthSeeds)
      expect(metrics.controlledLieCandidates).toBeLessThanOrEqual(metrics.trustedMaterials)
      expect(metrics.scenarioCompatibleCandidates).toBeLessThanOrEqual(metrics.controlledLieCandidates)
      expect(metrics.roleBoundCandidates).toBeLessThanOrEqual(metrics.scenarioCompatibleCandidates)
      expect(metrics.solvableCandidates).toBeLessThanOrEqual(metrics.roleBoundCandidates)
      expect(session.outcome === 'FALLBACK_REQUIRED').toBe(metrics.selectedCandidates === 0)
    }
    expect(evaluation.sessions.every((session) => session.metrics.players === 30)).toBe(true)
  })

  it('does not admit later-stage candidates without the previous stage', () => {
    const { aggregate } = simulatePersonalizationEvaluation()
    expect(aggregate.trustedMaterials).toBeLessThanOrEqual(aggregate.safetyCleared)
    expect(aggregate.controlledLieCandidates).toBeLessThanOrEqual(aggregate.trustedMaterials)
    expect(aggregate.scenarioCompatibleCandidates).toBeLessThanOrEqual(aggregate.controlledLieCandidates)
    expect(aggregate.roleBoundCandidates).toBeLessThanOrEqual(aggregate.scenarioCompatibleCandidates)
    expect(aggregate.solvableCandidates).toBeLessThanOrEqual(aggregate.roleBoundCandidates)
    expect(aggregate.selectedCandidates).toBeLessThanOrEqual(aggregate.solvableCandidates)
  })

  it('measures friction and role/slot coverage without story leakage', () => {
    const evaluation = simulatePersonalizationEvaluation()
    expect(evaluation.aggregate.confirmationFriction.additionalDecisions).toBeGreaterThan(0)
    expect(evaluation.aggregate.confirmationFriction.moreThanTwo).toBeGreaterThan(0)
    expect(evaluation.aggregate.roleIneligibleLosses).toBeGreaterThan(0)
    expect(evaluation.aggregate.slotCoverage.unsupportedAtoms).toBeGreaterThan(0)
    expect(JSON.stringify(evaluation)).not.toContain('Northport')
    expect(JSON.stringify(evaluation)).not.toContain('storyText')
  })

  it('is deterministic and preserves the base-game fallback', () => {
    const first = simulatePersonalizationEvaluation('fixed-test-seed')
    const second = simulatePersonalizationEvaluation('fixed-test-seed')
    expect(first).toEqual(second)
    expect(first.sessions.every((session) => session.outcome === 'PERSONALIZATION_AVAILABLE' || session.outcome === 'FALLBACK_REQUIRED')).toBe(true)
    expect(formatSimulationEvaluation(first)).toContain('Yield submitted')
  })

  it('keeps selection outside candidate conversion and preserves ready alternatives', () => {
    const evaluation = simulatePersonalizationEvaluation()
    expect(evaluation.aggregate.conversion).not.toHaveProperty('selected')
    expect(evaluation.selection).toMatchObject({ availableGames: 3, selectedGames: 3, readyAlternatives: 65, averageReadyPerAvailableGame: 22.666666666666668, medianReadyPerAvailableGame: 30 })
    expect(evaluation.selection.successPerAvailableGame).toBe(1)
  })

  it('separates safety resolution from trusted-material formation', () => {
    const evaluation = simulatePersonalizationEvaluation()
    expect(evaluation.aggregate.safetyDropOff).toEqual({ SAFETY_NOT_CLEARED: 40 })
    expect(evaluation.aggregate.trustedMaterialDropOff).toEqual({ TRUSTED_ATOMS_REQUIRED: 2 })
    expect(evaluation.aggregate.dropOffByStage.SAFETY).toBe(40)
    expect(evaluation.aggregate.dropOffByStage.TRUSTED_MATERIAL).toBe(2)
  })

  it('uses atom counts as the denominator for atom acceptance metrics', () => {
    const evaluation = simulatePersonalizationEvaluation()
    expect(evaluation.aggregate.atomMetrics.proposedPerSubmittedSeed).toBe(271 / 210)
    expect(evaluation.aggregate.atomMetrics.autoAcceptanceRate).toBe(169 / 271)
    expect(evaluation.aggregate.atomMetrics.confirmationRequiredRate).toBe(98 / 271)
    expect(evaluation.aggregate.atomMetrics.rejectionRate).toBe(2 / 271)
  })

  it('exposes the realistic baseline independently from the stress suite', () => {
    const evaluation = simulatePersonalizationEvaluation()
    expect(evaluation.operationalBaseline.profile).toBe('MIXED_REALISTIC')
    expect(evaluation.operationalBaseline.profileClass).toBe('BASELINE_REALISTIC')
    expect(evaluation.operationalBaseline.readyCandidates).toBe(8)
    expect(evaluation.stressSuite).toEqual({
      totalGames: 7,
      availableGames: 1,
      fallbackGames: 6,
      outcomeDistribution: { PERSONALIZATION_AVAILABLE: 1, FALLBACK_REQUIRED: 6 },
    })
  })

  it('attributes low slot coverage to controlled-lie source preparation', () => {
    const evaluation = simulatePersonalizationEvaluation()
    const session = evaluation.sessions.find((item) => item.profile === 'LOW_SLOT_COVERAGE')
    expect(session?.profileClass).toBe('ADVERSARIAL_STRESS')
    expect(session?.metrics.dropOffByStage).toEqual({ CONTROLLED_LIE: 30 })
    expect(session?.metrics.slotCoverageStage).toBe('CONTROLLED_LIE_SOURCE_PREPARATION')
    expect(session?.metrics.slotCoverage).toEqual({ trustedAtoms: 30, supportedAtoms: 0, unsupportedAtoms: 30 })
  })

  it('keeps confirmation burden separate for baseline and stress profiles', () => {
    const evaluation = simulatePersonalizationEvaluation()
    expect(evaluation.operationalBaseline.metrics.confirmationFriction).toMatchObject({ average: 0.26666666666666666, median: 0, p90: 1, p95: 3, zero: 26, one: 2, two: 0, moreThanTwo: 2 })
    expect(evaluation.sessions.find((item) => item.profile === 'CONFIRMATION_HEAVY')?.metrics.confirmationFriction).toMatchObject({ average: 3, median: 3, p90: 3, p95: 3, zero: 0, one: 0, two: 0, moreThanTwo: 30 })
  })
})
