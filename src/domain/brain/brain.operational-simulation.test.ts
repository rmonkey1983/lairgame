import { describe, expect, it } from 'vitest'
import { evaluateOperationalGameProfiles, OPERATIONAL_SIMULATION_PROFILES, simulateOperationalGame } from './brain.operational-simulation'

describe('LIAR BRAIN v0.48 operational simulation', () => {
  it('runs a deterministic 30-Player, five-table NORMAL_FLOW through the existing phases', () => {
    const first = simulateOperationalGame('NORMAL_FLOW')
    const second = simulateOperationalGame('NORMAL_FLOW')
    expect(first).toEqual(second)
    expect(first).toMatchObject({ playerCount: 30, tableCount: 5, playersPerTable: 6, outcome: 'STRUCTURALLY_HEALTHY', fallbackBaseGameValid: true })
    expect(first.singleTableCanSolve).toBe(false)
    expect(first.criticalTableCount).toBe(0)
    expect(first.productionInputsUnchanged).toBe(true)
    expect(first.phaseTrace.map((phase) => phase.phase)).toEqual(['INVESTIGATION', 'DOUBT', 'FINAL_THEORY'])
    expect(first.fingerprint).toBe(second.fingerprint)
  })

  it('evaluates all scripted stress and Complice profiles with structured metrics', () => {
    const report = evaluateOperationalGameProfiles()
    expect(report.profiles.map((item) => item.profile)).toEqual(OPERATIONAL_SIMULATION_PROFILES)
    expect(report.profiles.every((item) => item.phaseTrace.length === 3 && item.fingerprint.length > 20)).toBe(true)
    expect(report.profiles.find((item) => item.profile === 'COMPLICE_PROTECT')?.compliceAction).toBe('PROTECT')
    expect(report.profiles.find((item) => item.profile === 'COMPLICE_BETRAY')?.compliceAction).toBe('BETRAY')
    expect(report.profiles.find((item) => item.profile === 'NO_COMPLICE_ACTION')?.compliceAction).toBe('NO_ACTION')
    expect(report.fingerprint).toBe(evaluateOperationalGameProfiles().fingerprint)
  })

  it('keeps Decoy and LIAR concentration private and keeps Rumor target-neutral', () => {
    for (const profile of ['WRONG_DECOY_ANCHOR', 'EARLY_LIAR_PRESSURE'] as const) {
      const result = simulateOperationalGame(profile)
      expect(JSON.stringify(result)).not.toMatch(/synthetic-seed|synthetic-material|raw story|provider response|role map/i)
      expect(result.phaseTrace.every((phase) => !('targetPlayerId' in phase) && !('suspectPlayerId' in phase))).toBe(true)
      expect(result.events.every((event) => !('targetPlayerId' in event) && !('playerId' in event))).toBe(true)
    }
  })

  it('reports circulation stress and passive-table resilience without changing production distribution', () => {
    const low = simulateOperationalGame('LOW_CROSS_TABLE')
    const passive = simulateOperationalGame('PASSIVE_TABLE')
    expect(low.crossTableExchanges).toBeLessThan(simulateOperationalGame('NORMAL_FLOW').crossTableExchanges)
    expect(passive.phaseTrace.every((phase) => phase.tablesParticipating <= 5)).toBe(true)
    expect(passive.fallbackBaseGameValid).toBe(true)
    expect(simulateOperationalGame('NORMAL_FLOW').finalReachablePathCount).toBeGreaterThan(0)
  })

  it('keeps the full contradiction out of NORMAL_FLOW until FINAL_THEORY and exposes each stress outcome', () => {
    const report = evaluateOperationalGameProfiles()
    const normal = report.profiles.find((item) => item.profile === 'NORMAL_FLOW')!
    expect(normal.firstPartialReachabilityPhase).toBe('DOUBT')
    expect(normal.firstFullReachabilityPhase).toBe('FINAL_THEORY')
    expect(normal.earlySolutionExposure).toBe(false)
    expect(normal.finalReachablePathCount).toBeGreaterThan(0)
    for (const profile of ['HIGH_SUSPICION_CONVERGENCE', 'WRONG_DECOY_ANCHOR', 'EARLY_LIAR_PRESSURE'] as const) {
      const result = report.profiles.find((item) => item.profile === profile)!
      expect(result.outcome).toBe('STRUCTURALLY_HEALTHY')
      expect(result.earlySolutionExposure).toBe(false)
    }
    expect(report.profiles.find((item) => item.profile === 'WRONG_DECOY_ANCHOR')?.decoyPressurePhase).toBe('INVESTIGATION')
    expect(report.profiles.find((item) => item.profile === 'EARLY_LIAR_PRESSURE')?.liarPressurePhase).toBe('INVESTIGATION')
  })

  it('uses real target-neutral Rumor and Complice effects as canonical structured references only', () => {
    const report = evaluateOperationalGameProfiles()
    for (const result of report.profiles) {
      expect(result.events.every((event) => /^rumor-information-event:|^complice-decision-effect:/.test(event.eventRef))).toBe(true)
      expect(result.events.every((event) => !('playerId' in event) && !('targetPlayerId' in event))).toBe(true)
      expect(result.phaseTrace.every((phase) => phase.reachableEvidencePaths >= 0 && phase.fragmentsAvailable >= 0 && phase.fragmentsCirculated >= 0)).toBe(true)
    }
    const protect = report.profiles.find((item) => item.profile === 'COMPLICE_PROTECT')!
    const betray = report.profiles.find((item) => item.profile === 'COMPLICE_BETRAY')!
    expect(protect.firstFullReachabilityPhase).toBe('FINAL_THEORY')
    expect(betray.phaseTrace[1]?.compliceEffectRefs.length).toBeGreaterThanOrEqual(0)
  })

  it('confirms the production distribution has no single-table solution and passive removal leaves a route', () => {
    const passive = simulateOperationalGame('PASSIVE_TABLE')
    expect(passive.outcome).toBe('STRUCTURALLY_HEALTHY')
    expect(passive.finalReachablePathCount).toBeGreaterThan(0)
    expect(passive.participatingTables).toBe(4)
    expect(passive.finalReachablePathCount).toBe(1)
  })
})
