import { describe, expect, it } from 'vitest'
import { derivePlayerGameProfile } from './brain.profile'
import { assignRoles, type RoleAssignmentInput } from './brain.roles'
import { createCoreInvestigationLine, createDecoyInvestigationLine, createInvestigationPair } from './brain.investigation-line'
import { createFragmentGraph } from './brain.fragment-graph'
import { createResilientEvidencePlan } from './brain.resilient-evidence'
import type { ResilientEvidencePlan } from './brain.resilient-evidence'
import { createTableEvidenceDistribution, createTableTopology } from './brain.table-evidence-distribution'
import { createCompliceDecision, type CompliceDecisionInput } from './brain.complice-betrayal'
import type { ControlledLieCandidate } from './brain.truth-seed.lie'
import type { TrustedTruthMaterial } from './brain.truth-seed.material'

const city = { atomId: 'city-atom', key: 'city', value: 'Rome', valueType: 'STRING' as const, transformable: true }
function material(playerId: string, atoms: readonly { atomId: string; key: string; value: string; valueType: 'STRING'; transformable: boolean }[]): TrustedTruthMaterial {
  const seed = `seed-${playerId}`
  return { materialId: `material-${playerId}`, gameId: 'betray-game', playerId, truthSeedId: seed, sourceFingerprint: 'source-fingerprint',
    atoms: atoms.map((atom, index) => ({ ...atom, sourceTruthSeedId: seed, trustOrigin: 'PLAYER_CONFIRMED' as const,
      provenance: { startOffset: index * 5, endOffset: index * 5 + 4 } })),
    safetyResolutionReference: 'safety-ref', eligibilityOutcome: 'ELIGIBLE', coreLieEligible: true, policyVersion: 'v1', fingerprint: `material-${playerId}` }
}

function evidence(liarPlayerId: string) {
  const seedId = `seed-${liarPlayerId}`
  const lieId = `controlled-lie:${seedId}:city-atom:VALUE_SUBSTITUTION:string:Paris`
  const lie: ControlledLieCandidate = { id: lieId, gameId: 'betray-game', sourceTruthSeedId: seedId, sourcePlayerId: liarPlayerId,
    sourceAtomId: city.atomId, truthAtom: city, falseAtom: { ...city, value: 'Paris' }, transformationKind: 'VALUE_SUBSTITUTION',
    fingerprint: lieId, status: 'DRAFT' }
  const candidate = { id: 'selected', gameId: 'betray-game', scenarioDraftId: 'draft', controlledLieId: lie.id, sourceTruthSeedId: seedId,
    sourcePlayerId: liarPlayerId, requiredRole: 'LIAR' as const, roleBindingStatus: 'BOUND' as const,
    roleAssignmentReference: { playerId: liarPlayerId, role: 'LIAR' as const, compatibilityScore: 1 }, sourceAtomId: city.atomId,
    transformationKind: 'VALUE_SUBSTITUTION' as const, truthAtom: city, falseAtom: lie.falseAtom, fingerprint: 'selected' }
  const coreResult = createCoreInvestigationLine({ gameId: 'betray-game', selectedCandidate: candidate,
    trustedMaterial: material(liarPlayerId, [city, { atomId: 'core-job', key: 'occupation', value: 'baker', valueType: 'STRING', transformable: false }]), controlledLie: lie })
  const decoyResult = createDecoyInvestigationLine({ gameId: 'betray-game', liarPlayerId: 'liar', potentialScapegoatPlayerId: 'innocent',
    trustedMaterial: material('innocent', [
      { atomId: 'city-decoy', key: 'city', value: 'Milan', valueType: 'STRING', transformable: false },
      { atomId: 'decoy-hobby', key: 'hobby', value: 'chess', valueType: 'STRING', transformable: false },
    ]) })
  if (!coreResult.valid || !decoyResult.valid) throw Error('investigation-line fixture invalid')
  const pair = createInvestigationPair({ coreLine: coreResult.line, decoyLine: decoyResult.line, decisiveDimension: 'city' })
  if (!pair.valid) throw Error('pair fixture invalid')
  const graph = createFragmentGraph(pair.pair)
  if (!graph.valid) throw Error('graph fixture invalid')
  const plan = createResilientEvidencePlan(pair.pair, graph.graph)
  if (!plan.valid) throw Error('resilient-plan fixture invalid')
  const topology = createTableTopology({ gameId: 'betray-game', tableIds: ['a', 'b', 'c', 'd', 'e'] })
  if (!topology.valid) throw Error('topology fixture invalid')
  const distribution = createTableEvidenceDistribution(pair.pair, graph.graph, plan.plan, topology.topology)
  if (!distribution.valid) throw Error('table-distribution fixture invalid')
  return { pair: pair.pair, graph: graph.graph, plan: plan.plan, distribution: distribution.distribution }
}

function roleContext(prefix = 'p') {
  const p1 = `${prefix}1`, p2 = `${prefix}2`, p3 = `${prefix}3`, p4 = `${prefix}4`
  const profiles = [
    derivePlayerGameProfile({ playerId: p1, groupBehavior: 'warms_up', publicExposureComfort: 'high', participationComfort: 'high' }),
    derivePlayerGameProfile({ playerId: p2, groupBehavior: 'breaks_ice', publicExposureComfort: 'medium', participationComfort: 'high' }),
    derivePlayerGameProfile({ playerId: p3, groupBehavior: 'observes_first', publicExposureComfort: 'medium', participationComfort: 'medium' }),
    derivePlayerGameProfile({ playerId: p4, groupBehavior: 'warms_up', publicExposureComfort: 'medium', participationComfort: 'medium' }),
  ]
  const roleAssignmentInput: RoleAssignmentInput = { players: profiles,
    tables: [
      { tableId: 'table-1', playerIds: [p1, p3], score: 1, metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] },
      { tableId: 'table-2', playerIds: [p2, p4], score: 1, metrics: { socialBalance: 1, participationBalance: 1, existingGroupBalance: 1 }, warnings: [] },
    ], config: { liarCount: 1, accompliceCount: 1, scapegoatCount: 1 } }
  const authoritativeRoleAssignment = assignRoles(roleAssignmentInput)
  if (authoritativeRoleAssignment.status === 'INVALID') throw Error('Role Engine fixture invalid')
  const playerId = authoritativeRoleAssignment.assignments.find((assignment) => assignment.role === 'ACCOMPLICE')!.playerId
  const liarPlayerId = authoritativeRoleAssignment.assignments.find((assignment) => assignment.role === 'LIAR')!.playerId
  return { playerId, liarPlayerId, roleAssignmentInput, authoritativeRoleAssignment,
    gamePlayers: profiles.map((profile) => ({ gameId: 'betray-game', playerId: profile.playerId, active: true })) }
}

function input(choice: 'PROTECT' | 'BETRAY', additions: Partial<CompliceDecisionInput> = {}): CompliceDecisionInput {
  const context = roleContext()
  return { gameId: 'betray-game', phase: 'FINAL_THEORY', choice, ...evidence(context.liarPlayerId), ...context, ...additions }
}

describe('Complice Betrayal Contract v0.47', () => {
  it('allows the assigned active Complice to choose PROTECT with a frozen information-preserving effect', () => {
    const result = createCompliceDecision(input('PROTECT'))
    expect(result).toMatchObject({ valid: true, decision: { gameId: 'betray-game', choice: 'PROTECT', status: 'LOCKED', sequence: 1 },
      effect: { effectType: 'PRESERVE_CURRENT_INFORMATION_STATE', fragmentRefs: [], semanticDimensions: [] }, idempotent: false })
    if (result.valid) expect(Object.isFrozen(result.decision) && Object.isFrozen(result.effect)).toBe(true)
  })

  it('allows the assigned active Complice to choose BETRAY using a structured partial evidence connection', () => {
    const result = createCompliceDecision(input('BETRAY'))
    expect(result).toMatchObject({ valid: true, decision: { choice: 'BETRAY', status: 'LOCKED' },
      effect: { effectType: 'PRIORITIZE_PARTIAL_EVIDENCE_CONNECTION' } })
    if (!result.valid) return
    const base = input('BETRAY')
    expect(result.effect.fragmentRefs.every((id) => base.graph.fragments.some((fragment) => fragment.fragmentId === id))).toBe(true)
    expect(result.effect.fragmentRefs.every((id) => base.distribution.assignments.some((assignment) => assignment.fragmentId === id))).toBe(true)
    expect(result.effect.evidencePathRefs.every((id) => base.plan.evidencePaths.some((path) => path.pathId === id))).toBe(true)
    const selected = result.effect.fragmentRefs.map((id) => base.graph.fragments.find((fragment) => fragment.fragmentId === id)!)
    expect(new Set(result.effect.tableRefs).size).toBeGreaterThan(1)
    expect(selected.filter((fragment) => fragment.decisive).length).toBeLessThanOrEqual(1)
    const sides = selected.flatMap((fragment) => fragment.sourceAtomRefs.map((ref) => ref.kind))
    expect(sides.includes('CONTROLLED_LIE_TRUTH') && sides.includes('CONTROLLED_LIE_FALSE')).toBe(false)
  })

  it('accepts both configured late phases: DOUBT and FINAL_THEORY', () => {
    expect(createCompliceDecision({ ...input('PROTECT'), phase: 'DOUBT' }))
      .toMatchObject({ valid: true, decision: { phase: 'DOUBT', status: 'LOCKED' } })
    expect(createCompliceDecision({ ...input('BETRAY'), phase: 'FINAL_THEORY' }))
      .toMatchObject({ valid: true, decision: { phase: 'FINAL_THEORY', status: 'LOCKED' } })
  })

  it('rejects non-Complice, inactive, absent, and wrong-Game Players', () => {
    const base = input('PROTECT')
    const nonCompliceId = base.gamePlayers.find((player) => player.playerId !== base.playerId)!.playerId
    expect(createCompliceDecision({ ...base, playerId: nonCompliceId })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PLAYER_NOT_COMPLICE']) })
    expect(createCompliceDecision({ ...base, gamePlayers: base.gamePlayers.map((player) => player.playerId === base.playerId ? { ...player, active: false } : player) }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['PLAYER_INACTIVE']) })
    expect(createCompliceDecision({ ...base, playerId: 'absent' })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PLAYER_NOT_IN_GAME', 'ROLE_ASSIGNMENT_MISSING']) })
    expect(createCompliceDecision({ ...base, gamePlayers: base.gamePlayers.map((player) => player.playerId === base.playerId
      ? { ...player, gameId: 'other-game' } : player) }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['GAME_ROSTER_INVALID', 'PLAYER_NOT_IN_GAME']) })
  })

  it('rejects missing or forged authoritative role assignments', () => {
    const base = input('PROTECT')
    expect(createCompliceDecision({ ...base, authoritativeRoleAssignment: { ...base.authoritativeRoleAssignment, status: 'INVALID' } }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['ROLE_ASSIGNMENT_INVALID']) })
    const forged = { ...base.authoritativeRoleAssignment, assignments: base.authoritativeRoleAssignment.assignments.filter((assignment) => assignment.playerId !== base.playerId) }
    expect(createCompliceDecision({ ...base, authoritativeRoleAssignment: forged }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['ROLE_ASSIGNMENT_INVALID', 'ROLE_ASSIGNMENT_MISSING']) })
  })

  it('rejects evidence whose CORE Bugiardo does not match the authoritative LIAR assignment', () => {
    const base = input('BETRAY')
    const otherLiar = base.gamePlayers.find((player) => player.playerId !== base.pair.coreLine.sourcePlayerId)!.playerId
    const mismatched = evidence(otherLiar)
    expect(createCompliceDecision({ ...base, ...mismatched }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['CORE_LIAR_ASSIGNMENT_MISMATCH']) })
  })

  it.each(['TRUST', 'INVESTIGATION', 'ROLE_REVEAL', 'REVEAL', 'VOTING'] as const)('rejects phase %s outside the late decision window', (phase) => {
    expect(createCompliceDecision({ ...input('BETRAY'), phase })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PHASE_NOT_ALLOWED']) })
  })

  it('locks first choice, returns the same result for identical retries, and rejects both switch directions', () => {
    for (const [firstChoice, secondChoice] of [['PROTECT', 'BETRAY'], ['BETRAY', 'PROTECT']] as const) {
      const first = createCompliceDecision(input(firstChoice))
      if (!first.valid) throw Error('first decision fixture invalid')
      const retry = createCompliceDecision(input(firstChoice, { existingDecision: first.decision }))
      expect(retry).toMatchObject({ valid: true, decision: first.decision, effect: first.effect, idempotent: true })
      expect(createCompliceDecision(input(secondChoice, { existingDecision: first.decision })))
        .toMatchObject({ valid: false, violations: expect.arrayContaining(['DECISION_ALREADY_LOCKED']) })
    }
  })

  it('rejects malformed prior state and missing/non-resilient evidence', () => {
    const base = input('BETRAY')
    const first = createCompliceDecision(base)
    if (!first.valid) throw Error('decision fixture invalid')
    expect(createCompliceDecision({ ...base, existingDecision: { ...first.decision, playerId: 'forged' } }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['EXISTING_DECISION_INVALID']) })
    expect(createCompliceDecision({ ...base, graph: { ...base.graph, gameId: 'elsewhere' } }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['EVIDENCE_GAME_MISMATCH']) })
    const invalidPlan = { ...base.plan, resilienceAssessment: { ...base.plan.resilienceAssessment, status: 'INVALID_GRAPH' as const } } as ResilientEvidencePlan
    expect(createCompliceDecision({ ...base, plan: invalidPlan }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['INVALID_EVIDENCE_STATE']) })
  })

  it('PROTECT preserves solvability inputs and neither choice mutates role or evidence sources', () => {
    const base = input('PROTECT')
    const before = JSON.stringify([base.authoritativeRoleAssignment, base.pair, base.graph, base.plan, base.distribution])
    const controlledLie = base.pair.coreLine.controlledLie
    const result = createCompliceDecision(base)
    expect(result.valid).toBe(true)
    expect(JSON.stringify([base.authoritativeRoleAssignment, base.pair, base.graph, base.plan, base.distribution])).toBe(before)
    expect(base.pair.coreLine.controlledLie).toEqual(controlledLie)
    if (result.valid) {
      expect(result.effect.fragmentRefs).toEqual([])
      expect(result.effect).not.toHaveProperty('scenarioTruth')
      expect(result.effect).not.toHaveProperty('controlledLie')
    }
  })

  it('keeps public effects target-neutral and leaks no role map, liar ID, story, or provider data', () => {
    const base = input('BETRAY')
    const result = createCompliceDecision(base)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    const payload = JSON.stringify(result.effect)
    const liarId = base.pair.coreLine.sourcePlayerId
    expect(payload).not.toContain(liarId)
    expect(payload).not.toMatch(/ACCOMPLICE|LIAR|SCAPEGOAT|INVESTIGATOR|roleAssignment|ScenarioTruth|TruthSeed|providerResponse|raw story/i)
    expect(result.effect).not.toHaveProperty('playerId')
    expect(result.effect).not.toHaveProperty('assignments')
    expect(result.effect).not.toHaveProperty('choice')
  })

  it('is deterministic with stable decision/effect fingerprints and preserves same-structure public semantics', () => {
    const firstInput = input('BETRAY')
    const first = createCompliceDecision(firstInput)
    const second = createCompliceDecision(input('BETRAY'))
    expect(first).toEqual(second)
    if (!first.valid || !second.valid) return
    expect(first.decision.fingerprint).toBe(second.decision.fingerprint)
    expect(first.effect.fingerprint).toBe(second.effect.fingerprint)
    expect({ effectType: first.effect.effectType, fragmentRefs: first.effect.fragmentRefs, semanticDimensions: first.effect.semanticDimensions,
      tableRefs: first.effect.tableRefs }).toEqual({ effectType: second.effect.effectType, fragmentRefs: second.effect.fragmentRefs,
      semanticDimensions: second.effect.semanticDimensions, tableRefs: second.effect.tableRefs })
  })

  it('preserves BETRAY effect semantics when equivalent evidence and hidden-player identities are remapped', () => {
    const firstRoleState = roleContext('p')
    const secondRoleState = roleContext('q')
    expect(secondRoleState.liarPlayerId).not.toBe(firstRoleState.liarPlayerId)
    const first = createCompliceDecision({ gameId: 'betray-game', phase: 'FINAL_THEORY', choice: 'BETRAY',
      ...evidence(firstRoleState.liarPlayerId), ...firstRoleState })
    const second = createCompliceDecision({ gameId: 'betray-game', phase: 'FINAL_THEORY', choice: 'BETRAY',
      ...evidence(secondRoleState.liarPlayerId), ...secondRoleState })
    expect(first.valid && second.valid).toBe(true)
    if (!first.valid || !second.valid) return
    expect({ effectType: first.effect.effectType, semanticDimensions: first.effect.semanticDimensions,
      tableCount: first.effect.tableRefs.length, fragmentCount: first.effect.fragmentRefs.length })
      .toEqual({ effectType: second.effect.effectType, semanticDimensions: second.effect.semanticDimensions,
        tableCount: second.effect.tableRefs.length, fragmentCount: second.effect.fragmentRefs.length })
    expect(JSON.stringify(second.effect)).not.toContain(secondRoleState.liarPlayerId)
  })
})
