import { describe, expect, it } from 'vitest'
import { createCoreInvestigationLine, createDecoyInvestigationLine, createInvestigationPair } from './brain.investigation-line'
import { createFragmentGraph } from './brain.fragment-graph'
import { createResilientEvidencePlan } from './brain.resilient-evidence'
import { createTableEvidenceDistribution, createTableTopology } from './brain.table-evidence-distribution'
import { recordPrivateSuspicion } from './brain.suspicion-diary'
import { createRumorInformation, type RumorInformationInput } from './brain.rumor-information'
import type { ControlledLieCandidate } from './brain.truth-seed.lie'
import type { TrustedTruthMaterial } from './brain.truth-seed.material'

const truth = { atomId: 'city-atom', key: 'city', value: 'Rome', valueType: 'STRING' as const, transformable: true }
function material(playerId: string, atom: typeof truth, extra?: typeof truth): TrustedTruthMaterial {
  const seed = `seed-${playerId}`
  return { materialId: `material-${playerId}`, gameId: 'game-rumor', playerId, truthSeedId: seed, sourceFingerprint: 'source-fingerprint',
    atoms: [atom, ...(extra ? [extra] : [])].map((fact, index) => ({ ...fact, sourceTruthSeedId: seed, trustOrigin: 'PLAYER_CONFIRMED' as const,
      provenance: { startOffset: index * 5, endOffset: index * 5 + 4 } })),
    safetyResolutionReference: 'safety-ref', eligibilityOutcome: 'ELIGIBLE', coreLieEligible: true, policyVersion: 'v1', fingerprint: `material-${playerId}` }
}

function fixture(): Omit<RumorInformationInput, 'diaries'> {
  const lieId = 'controlled-lie:seed-liar:city-atom:VALUE_SUBSTITUTION:string:Paris'
  const lie: ControlledLieCandidate = { id: lieId, gameId: 'game-rumor', sourceTruthSeedId: 'seed-liar', sourcePlayerId: 'liar',
    sourceAtomId: truth.atomId, truthAtom: truth, falseAtom: { ...truth, value: 'Paris' }, transformationKind: 'VALUE_SUBSTITUTION',
    fingerprint: lieId, status: 'DRAFT' }
  const candidate = { id: 'selected', gameId: 'game-rumor', scenarioDraftId: 'draft', controlledLieId: lie.id, sourceTruthSeedId: 'seed-liar',
    sourcePlayerId: 'liar', requiredRole: 'LIAR' as const, roleBindingStatus: 'BOUND' as const,
    roleAssignmentReference: { playerId: 'liar', role: 'LIAR' as const, compatibilityScore: 1 }, sourceAtomId: truth.atomId,
    transformationKind: 'VALUE_SUBSTITUTION' as const, truthAtom: truth, falseAtom: lie.falseAtom, fingerprint: 'selected' }
  const coreExtra = { atomId: 'core-job', key: 'occupation', value: 'baker', valueType: 'STRING' as const, transformable: false }
  const core = createCoreInvestigationLine({ gameId: 'game-rumor', selectedCandidate: candidate, trustedMaterial: material('liar', truth, coreExtra), controlledLie: lie })
  const decoyFact = { atomId: 'city-decoy', key: 'city', value: 'Milan', valueType: 'STRING' as const, transformable: false }
  const decoyExtra = { atomId: 'decoy-hobby', key: 'hobby', value: 'chess', valueType: 'STRING' as const, transformable: false }
  const decoy = createDecoyInvestigationLine({ gameId: 'game-rumor', liarPlayerId: 'liar', potentialScapegoatPlayerId: 'innocent',
    trustedMaterial: material('innocent', decoyFact, decoyExtra) })
  if (!core.valid || !decoy.valid) throw Error(`line fixture invalid: ${JSON.stringify([core, decoy])}`)
  const paired = createInvestigationPair({ coreLine: core.line, decoyLine: decoy.line, decisiveDimension: 'city' })
  if (!paired.valid) throw Error('pair fixture invalid')
  const graph = createFragmentGraph(paired.pair)
  if (!graph.valid) throw Error('graph fixture invalid')
  const plan = createResilientEvidencePlan(paired.pair, graph.graph)
  if (!plan.valid) throw Error('resilient plan fixture invalid')
  const topology = createTableTopology({ gameId: 'game-rumor', tableIds: ['a', 'b', 'c', 'd', 'e'] })
  if (!topology.valid) throw Error('topology fixture invalid')
  const distribution = createTableEvidenceDistribution(paired.pair, graph.graph, plan.plan, topology.topology)
  if (!distribution.valid) throw Error('distribution fixture invalid')
  return { gameId: 'game-rumor', phase: 'INVESTIGATION', pair: paired.pair, graph: graph.graph, plan: plan.plan, distribution: distribution.distribution }
}

function diaries(targets: readonly string[], phase: 'INVESTIGATION' | 'DOUBT' | 'FINAL_THEORY' = 'INVESTIGATION') {
  return targets.map((suspectPlayerId, index) => {
    const result = recordPrivateSuspicion({ gameId: 'game-rumor', phase,
      players: [{ gameId: 'game-rumor', playerId: `actor-${index}`, active: true }, { gameId: 'game-rumor', playerId: suspectPlayerId, active: true }],
      playerId: `actor-${index}`, suspectPlayerId })
    if (!result.valid) throw Error(result.violations.join(','))
    return result.diary
  })
}

function evaluate(targets: readonly string[], additions: Partial<RumorInformationInput> = {}) {
  return createRumorInformation({ ...fixture(), diaries: diaries(targets), policy: {
    version: 'test-policy-v1', allowedPhases: ['INVESTIGATION', 'DOUBT'], minimumEligibleEntries: 4,
    minimumTargetCount: 3, minimumConcentration: 0.75,
  }, ...additions })
}

describe('Rumor Information Engine v0.46', () => {
  it('aggregates valid active suspicions and stays below threshold without triggering', () => {
    const result = evaluate(['x', 'x', 'y'])
    expect(result).toMatchObject({ valid: true, aggregate: { eligibleEntryCount: 3 }, assessment: { status: 'NOT_TRIGGERED', triggerReason: 'INSUFFICIENT_PARTICIPATION' } })
  })

  it('does not trigger when participation is sufficient but concentration is below threshold', () => {
    expect(evaluate(['x', 'x', 'y', 'y'])).toMatchObject({ valid: true, aggregate: { eligibleEntryCount: 4 },
      assessment: { status: 'NOT_TRIGGERED', triggerReason: 'NO_CONCENTRATION' } })
  })

  it('counts only each diary current active suspicion, excluding historical entries from prior phases', () => {
    const historical = ['x', 'x'].map((target, index) => {
      const players = [{ gameId: 'game-rumor', playerId: `history-actor-${index}`, active: true },
        { gameId: 'game-rumor', playerId: target, active: true }, { gameId: 'game-rumor', playerId: 'later-target', active: true }]
      const initial = recordPrivateSuspicion({ gameId: 'game-rumor', phase: 'INVESTIGATION', players,
        playerId: `history-actor-${index}`, suspectPlayerId: target })
      if (!initial.valid) throw Error('diary fixture invalid')
      const updated = recordPrivateSuspicion({ gameId: 'game-rumor', phase: 'DOUBT', players,
        playerId: `history-actor-${index}`, suspectPlayerId: 'later-target', existingDiary: initial.diary })
      if (!updated.valid) throw Error('diary update fixture invalid')
      return updated.diary
    })
    const result = createRumorInformation({ ...fixture(), diaries: [...historical, ...diaries(['x', 'y'])] })
    expect(result).toMatchObject({ valid: true, aggregate: { eligibleEntryCount: 2,
      targetCounts: [{ targetPlayerId: 'x', count: 1 }, { targetPlayerId: 'y', count: 1 }] },
      assessment: { status: 'NOT_TRIGGERED', triggerReason: 'INSUFFICIENT_PARTICIPATION' } })
  })

  it('triggers at configured suspicion concentration and selects a neutral cross-table evidence event', () => {
    const result = evaluate(['x', 'x', 'x', 'y'])
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.assessment).toMatchObject({ status: 'TRIGGERED', triggerReason: 'SUSPICION_THRESHOLD' })
    expect(result.event).toMatchObject({ eventType: 'CROSS_TABLE_COMPARE', gameId: 'game-rumor', phase: 'INVESTIGATION' })
    expect(result.event?.tableRefs.length).toBeGreaterThan(1)
    expect(JSON.stringify(result.event)).not.toContain('x')
    expect(JSON.stringify(result.event)).not.toMatch(/count|rank|percent|majority|suspectPlayerId|targetPlayerId/i)
  })

  it('rejects wrong-game, tampered, and duplicate private diary inputs', () => {
    const validDiary = diaries(['x'])[0]
    expect(createRumorInformation({ ...fixture(), diaries: [{ ...validDiary, gameId: 'elsewhere' }] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DIARY_GAME_MISMATCH']) })
    expect(createRumorInformation({ ...fixture(), diaries: [validDiary, validDiary] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DIARY_PLAYER_DUPLICATE']) })
    expect(createRumorInformation({ ...fixture(), diaries: [{ ...validDiary, fingerprint: 'tampered' }] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DIARY_INVALID']) })
  })

  it('rejects invalid phases and unconfigured phases without a rumor trigger', () => {
    expect(createRumorInformation({ ...fixture(), phase: 'VOTING', diaries: diaries(['x', 'x', 'x', 'x']) })).toMatchObject({ valid: false, violations: ['INVALID_PHASE'] })
    const finalTheory = createRumorInformation({ ...fixture(), phase: 'FINAL_THEORY', diaries: diaries(['x', 'x', 'x', 'x'], 'FINAL_THEORY') })
    expect(finalTheory).toMatchObject({ valid: true, assessment: { status: 'NOT_TRIGGERED', triggerReason: 'PHASE_NOT_CONFIGURED' } })
  })

  it('keeps internal counts/target references out of public event output', () => {
    const result = evaluate(['private-player', 'private-player', 'private-player', 'other'])
    expect(result.valid).toBe(true)
    if (!result.valid || !result.event) return
    expect(result.aggregate.targetCounts).toContainEqual({ targetPlayerId: 'private-player', count: 3 })
    expect(result.assessment.internalTargetRef).toBeTruthy()
    expect(JSON.stringify(result.event)).not.toContain('private-player')
    expect(result.event).not.toHaveProperty('targetCounts')
    expect(result.event).not.toHaveProperty('internalTargetRef')
    expect(result.event).not.toHaveProperty('percentage')
    expect(result.event).not.toHaveProperty('ranking')
    expect(result.event).not.toHaveProperty('triggerReason')
  })

  it('uses a stable lexical internal tie-break without allowing tied identities into the event', () => {
    const policy = { version: 'tie-test', allowedPhases: ['INVESTIGATION'] as const,
      minimumEligibleEntries: 4, minimumTargetCount: 2, minimumConcentration: 0.5 }
    const first = createRumorInformation({ ...fixture(), diaries: diaries(['zeta', 'alpha', 'zeta', 'alpha']), policy })
    const reordered = createRumorInformation({ ...fixture(), diaries: diaries(['alpha', 'zeta', 'alpha', 'zeta']), policy })
    expect(first).toMatchObject({ valid: true, aggregate: { targetCounts: [{ targetPlayerId: 'alpha', count: 2 }, { targetPlayerId: 'zeta', count: 2 }] } })
    expect(reordered).toMatchObject({ valid: true, assessment: { status: 'TRIGGERED' } })
    if (first.valid && reordered.valid) {
      expect(first.assessment.internalTargetRef).toBe(reordered.assessment.internalTargetRef)
      expect(first.event).toEqual(reordered.event)
      expect(JSON.stringify(first.event)).not.toMatch(/alpha|zeta|rank|percent/i)
    }
  })

  it('does not depend on hidden-role correctness and blocks a second trigger in the same phase', () => {
    const trigger = evaluate(['actual-liar', 'actual-liar', 'actual-liar', 'other'])
    const otherTrigger = evaluate(['innocent', 'innocent', 'innocent', 'other'])
    expect(trigger).toMatchObject({ valid: true, assessment: { status: 'TRIGGERED' } })
    expect(otherTrigger).toMatchObject({ valid: true, assessment: { status: 'TRIGGERED' } })
    if (trigger.valid && otherTrigger.valid) {
      expect(trigger.event).toEqual(otherTrigger.event)
      expect(JSON.stringify(trigger.event)).not.toMatch(/actual-liar|correct|confirmation|innocent|denial/i)
      expect(JSON.stringify(otherTrigger.event)).not.toMatch(/innocent|wrong|denial|correct|confirmation/i)
    }
    expect(evaluate(['x', 'x', 'x', 'y'], { previouslyTriggeredPhases: ['INVESTIGATION'] }))
      .toMatchObject({ valid: true, assessment: { status: 'NOT_TRIGGERED', triggerReason: 'PHASE_COOLDOWN' } })
  })

  it('selects only existing fragments and preserves all upstream structures', () => {
    const upstream = fixture()
    const before = JSON.stringify([upstream.graph, upstream.plan, upstream.distribution])
    const result = createRumorInformation({ ...upstream, diaries: diaries(['x', 'x', 'x', 'y']), policy: {
      version: 'test-policy-v1', allowedPhases: ['INVESTIGATION'], minimumEligibleEntries: 4, minimumTargetCount: 3, minimumConcentration: 0.5,
    } })
    expect(result.valid).toBe(true)
    if (result.valid && result.event) {
      expect(result.event.fragmentRefs.every((id) => upstream.graph.fragments.some((fragment) => fragment.fragmentId === id))).toBe(true)
      expect(result.event.fragmentRefs.some((id) => upstream.plan.evidencePaths.some((path) => path.fragmentIds.includes(id)))).toBe(true)
      expect(result.event.evidencePathRefs.every((pathId) => upstream.plan.evidencePaths.some((path) => path.pathId === pathId))).toBe(true)
      expect(result.event.fragmentRefs.every((id) => upstream.distribution.assignments.some((assignment) => assignment.fragmentId === id))).toBe(true)
      expect(result.event.fragmentRefs).not.toContain('invented')
      const chosen = result.event.fragmentRefs.map((id) => upstream.graph.fragments.find((fragment) => fragment.fragmentId === id)!)
      const sourceKinds = chosen.flatMap((fragment) => fragment.sourceAtomRefs.map((source) => source.kind))
      expect(sourceKinds.includes('CONTROLLED_LIE_TRUTH') && sourceKinds.includes('CONTROLLED_LIE_FALSE')).toBe(false)
      expect(chosen.filter((fragment) => fragment.decisive).length).toBeLessThanOrEqual(1)
    }
    expect(JSON.stringify([upstream.graph, upstream.plan, upstream.distribution])).toBe(before)
  })

  it('rejects mismatched Game, graph, plan, and distribution references', () => {
    const upstream = fixture()
    expect(createRumorInformation({ ...upstream, gameId: 'wrong-game', diaries: [] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['EVIDENCE_GAME_MISMATCH']) })
    expect(createRumorInformation({ ...upstream, diaries: [], distribution: { ...upstream.distribution, resilientEvidencePlanRef: 'wrong' } }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['DISTRIBUTION_INVALID']) })
  })

  it('is deterministic, immutable, idempotent, stable-fingerprinted, and excludes story/provider data', () => {
    const input = { ...fixture(), diaries: diaries(['x', 'x', 'x', 'y']), policy: {
      version: 'test-policy-v1', allowedPhases: ['INVESTIGATION'] as const, minimumEligibleEntries: 4, minimumTargetCount: 3, minimumConcentration: 0.5,
    } }
    const first = createRumorInformation(input), second = createRumorInformation(input)
    expect(first).toEqual(second)
    if (!first.valid || !second.valid) return
    expect(first.aggregate.fingerprint).toBe(second.aggregate.fingerprint)
    expect(first.assessment.fingerprint).toBe(second.assessment.fingerprint)
    expect(first.event?.fingerprint).toBe(second.event?.fingerprint)
    expect(Object.isFrozen(first.aggregate.targetCounts)).toBe(true)
    expect(JSON.stringify(first)).not.toMatch(/raw story|TruthSeed|providerResponse|Rome|Paris|narrative/i)
    expect(JSON.stringify(first.event)).not.toContain('liar')
  })
})
