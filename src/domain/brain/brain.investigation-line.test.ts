import { describe, expect, it } from 'vitest'
import { createCoreInvestigationLine, createDecoyInvestigationLine, createInvestigationPair, type InvestigationPairInput } from './brain.investigation-line'
import type { ControlledLieCandidate } from './brain.truth-seed.lie'
import type { TrustedTruthMaterial } from './brain.truth-seed.material'
import type { PersonalizedScenarioCandidate } from './brain.scenario-role-binding'
import { createFragmentGraph, validateFragmentGraph, type FragmentGraph } from './brain.fragment-graph'
import { createResilientEvidencePlan, type ResilientEvidencePathInput, type ResilientEvidencePlan } from './brain.resilient-evidence'
import {
  assessTableEvidenceCoverage,
  createTableEvidenceDistribution,
  createTableTopology,
  evaluatePhysicalResilienceStatus,
  type TableFragmentAssignment,
  type TableTopology,
} from './brain.table-evidence-distribution'

const atom = { atomId: 'atom-1', key: 'city', value: 'Rome', valueType: 'STRING' as const, transformable: true }
function material(playerId = 'liar-1', extraFacts: readonly { atomId: string; key: string; value: string | number | boolean; valueType: 'STRING' | 'NUMBER' | 'BOOLEAN'; transformable: boolean }[] = []): TrustedTruthMaterial {
  return { materialId: 'material-1', gameId: 'game-1', playerId, truthSeedId: `seed-${playerId}`, sourceFingerprint: 'sha256:source', atoms: [
    { ...atom, sourceTruthSeedId: `seed-${playerId}`, trustOrigin: 'PLAYER_CONFIRMED', provenance: { startOffset: 0, endOffset: 4 } },
    ...extraFacts.map((fact, index) => ({ ...fact, sourceTruthSeedId: `seed-${playerId}`, trustOrigin: 'PLAYER_CONFIRMED' as const, provenance: { startOffset: index + 1, endOffset: index + 2 } })),
  ], safetyResolutionReference: 'safety-1', eligibilityOutcome: 'ELIGIBLE', coreLieEligible: true, policyVersion: 'v1', fingerprint: 'material-1' }
}
const lie: ControlledLieCandidate = {
  id: 'controlled-lie:seed-liar-1:atom-1:VALUE_SUBSTITUTION:string:Paris', gameId: 'game-1', sourceTruthSeedId: 'seed-liar-1', sourcePlayerId: 'liar-1', sourceAtomId: 'atom-1',
  truthAtom: atom, falseAtom: { ...atom, value: 'Paris' }, transformationKind: 'VALUE_SUBSTITUTION', fingerprint: 'controlled-lie:seed-liar-1:atom-1:VALUE_SUBSTITUTION:string:Paris', status: 'DRAFT',
}
const selected: PersonalizedScenarioCandidate = {
  id: 'candidate-1', gameId: 'game-1', scenarioDraftId: 'draft-1', controlledLieId: 'controlled-lie:seed-liar-1:atom-1:VALUE_SUBSTITUTION:string:Paris', sourceTruthSeedId: 'seed-liar-1',
  sourcePlayerId: 'liar-1', requiredRole: 'LIAR', roleBindingStatus: 'BOUND', roleAssignmentReference: { playerId: 'liar-1', role: 'LIAR', compatibilityScore: 1 },
  sourceAtomId: 'atom-1', transformationKind: 'VALUE_SUBSTITUTION', truthAtom: atom, falseAtom: { ...atom, value: 'Paris' }, fingerprint: 'candidate-1',
}

describe('Investigation Lines v0.41', () => {
  it('creates a frozen CORE_LINE from selected liar, its trusted facts and exactly its existing lie', () => {
    const result = createCoreInvestigationLine({ gameId: 'game-1', selectedCandidate: selected, trustedMaterial: material(), controlledLie: lie })
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.line).toMatchObject({ type: 'CORE_LINE', sourcePlayerId: 'liar-1', selectedCandidateId: 'candidate-1', controlledLie: lie, immutable: true })
    expect(result.line.trustedFacts).toHaveLength(1)
    expect(Object.isFrozen(result.line)).toBe(true)
    expect(Object.isFrozen(result.line.trustedFacts[0].provenance)).toBe(true)
    expect(JSON.stringify(result.line)).not.toContain('storyText')
  })

  it('rejects a mismatched lie chain and a lie without its original trusted fact', () => {
    expect(createCoreInvestigationLine({ gameId: 'game-1', selectedCandidate: selected, trustedMaterial: material(), controlledLie: { ...lie, sourcePlayerId: 'other' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['CONTROLLED_LIE_CHAIN_MISMATCH']) })
    expect(createCoreInvestigationLine({ gameId: 'game-1', selectedCandidate: selected, trustedMaterial: { ...material(), atoms: [{ ...atom, atomId: 'different', sourceTruthSeedId: 'seed-liar-1', trustOrigin: 'PLAYER_CONFIRMED', provenance: { startOffset: 0, endOffset: 4 } }] }, controlledLie: lie })).toMatchObject({ valid: false, violations: expect.arrayContaining(['CONTROLLED_LIE_TRUTH_NOT_TRUSTED']) })
  })

  it('creates a DECOY_LINE from a different trusted source with no lie or role assignment', () => {
    const result = createDecoyInvestigationLine({ gameId: 'game-1', liarPlayerId: 'liar-1', potentialScapegoatPlayerId: 'innocent-1', trustedMaterial: material('innocent-1') })
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.line).toMatchObject({ type: 'DECOY_LINE', sourcePlayerId: 'innocent-1', potentialScapegoatSource: true, immutable: true })
    expect(result.line).not.toHaveProperty('controlledLie')
  })

  it('rejects a decoy sourced from the liar or another player\'s material', () => {
    expect(createDecoyInvestigationLine({ gameId: 'game-1', liarPlayerId: 'liar-1', potentialScapegoatPlayerId: 'liar-1', trustedMaterial: material() })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DECOY_SOURCE_MUST_DIFFER_FROM_LIAR']) })
    expect(createDecoyInvestigationLine({ gameId: 'game-1', liarPlayerId: 'liar-1', potentialScapegoatPlayerId: 'innocent-1', trustedMaterial: material('other') })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DECOY_SOURCE_INVALID']) })
  })

  function pairFixture(decoyFacts = [{ atomId: 'decoy-city', key: 'city', value: 'Milan', valueType: 'STRING' as const, transformable: false }]) {
    const extraCoreFacts = decoyFacts.filter((fact) => fact.key !== 'city').map((fact) => ({ ...fact, atomId: `core-${fact.key}` }))
    const coreResult = createCoreInvestigationLine({ gameId: 'game-1', selectedCandidate: selected, trustedMaterial: material('liar-1', extraCoreFacts), controlledLie: lie })
    const decoyMaterial = { ...material('innocent-1'), materialId: 'decoy-material', fingerprint: 'decoy-material', truthSeedId: 'seed-innocent-1',
      atoms: decoyFacts.map((fact, index) => ({ ...fact, sourceTruthSeedId: 'seed-innocent-1', trustOrigin: 'PLAYER_CONFIRMED' as const,
        provenance: { startOffset: index, endOffset: index + 1 } })) }
    const decoyResult = createDecoyInvestigationLine({ gameId: 'game-1', liarPlayerId: 'liar-1', potentialScapegoatPlayerId: 'innocent-1', trustedMaterial: decoyMaterial })
    if (!coreResult.valid || !decoyResult.valid) throw new Error('pair fixtures must construct valid lines')
    return { coreLine: coreResult.line, decoyLine: decoyResult.line, decisiveDimension: 'city' }
  }

  function pairViolations(input: InvestigationPairInput) {
    const result = createInvestigationPair(input)
    if (result.valid) throw new Error('expected invalid pair')
    return result.violations
  }

  function graphFixture(extraCore = ['occupation'], extraDecoy = ['hobby']) {
    const coreFacts = extraCore.map((key) => ({ atomId: `core-${key}`, key, value: `core-${key}-value`, valueType: 'STRING' as const, transformable: false }))
    const coreResult = createCoreInvestigationLine({ gameId: 'game-1', selectedCandidate: selected, trustedMaterial: material('liar-1', coreFacts), controlledLie: lie })
    const decoyFacts = [
      { atomId: 'decoy-city', key: 'city', value: 'Milan', valueType: 'STRING' as const, transformable: false },
      ...extraDecoy.map((key) => ({ atomId: `decoy-${key}`, key, value: `decoy-${key}-value`, valueType: 'STRING' as const, transformable: false })),
    ]
    const decoyMaterial = { ...material('innocent-1'), truthSeedId: 'seed-innocent-1', atoms: decoyFacts.map((fact, index) => ({ ...fact,
      sourceTruthSeedId: 'seed-innocent-1', trustOrigin: 'PLAYER_CONFIRMED' as const, provenance: { startOffset: index, endOffset: index + 1 } })) }
    const decoyResult = createDecoyInvestigationLine({ gameId: 'game-1', liarPlayerId: 'liar-1', potentialScapegoatPlayerId: 'innocent-1', trustedMaterial: decoyMaterial })
    if (!coreResult.valid || !decoyResult.valid) throw new Error('graph fixtures must construct valid lines')
    const pairResult = createInvestigationPair({ coreLine: coreResult.line, decoyLine: decoyResult.line, decisiveDimension: 'city' })
    if (!pairResult.valid) throw new Error('graph fixture pair must be valid')
    return pairResult.pair
  }

  function validGraph(extraCore = ['occupation'], extraDecoy = ['hobby']) {
    const pair = graphFixture(extraCore, extraDecoy)
    const result = createFragmentGraph(pair)
    return { pair, result }
  }

  it('pairs valid CORE and truthful DECOY lines without asserting solvability', () => {
    const result = createInvestigationPair(pairFixture())
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.pair).toMatchObject({ gameId: 'game-1', decisiveDimension: 'city', immutable: true })
    expect(result.pair).not.toHaveProperty('solvable')
  })

  it('preserves exactly one existing CORE lie and zero DECOY lies', () => {
    const { coreLine, decoyLine } = pairFixture()
    expect(coreLine.controlledLie).toEqual(lie)
    expect(coreLine.controlledLie.status).toBe('DRAFT')
    expect(Object.keys(coreLine).filter((key) => key === 'controlledLie')).toHaveLength(1)
    expect(decoyLine).not.toHaveProperty('controlledLie')
    expect(Object.keys(decoyLine).filter((key) => key === 'controlledLie')).toHaveLength(0)
  })

  it('rejects the same source Player and mismatched Games', () => {
    const fixture = pairFixture()
    expect(pairViolations({ ...fixture, decoyLine: { ...fixture.decoyLine, sourcePlayerId: fixture.coreLine.sourcePlayerId } })).toContain('PAIR_PLAYER_MISMATCH')
    expect(pairViolations({ ...fixture, decoyLine: { ...fixture.decoyLine, gameId: 'game-2' } })).toContain('PAIR_GAME_MISMATCH')
  })

  it('allows shared non-decisive and multiple harmless dimensions', () => {
    const fixture = pairFixture([
      { atomId: 'decoy-city', key: 'city', value: 'Milan', valueType: 'STRING', transformable: false },
      { atomId: 'decoy-color', key: 'color', value: 'blue', valueType: 'STRING', transformable: false },
      { atomId: 'decoy-hobby', key: 'hobby', value: 'chess', valueType: 'STRING', transformable: false },
    ])
    const result = createInvestigationPair(fixture)
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.pair.overlaps.map((overlap) => [overlap.dimension, overlap.classification])).toEqual([
      ['city', 'DECISIVE_DIMENSION_PRESERVED'], ['color', 'SHARED_NON_DECISIVE'], ['hobby', 'SHARED_NON_DECISIVE'],
    ])
  })

  it('explicitly preserves the decisive dimension and allows same key with a different trusted true value', () => {
    const result = createInvestigationPair(pairFixture([{ atomId: 'decoy-city', key: 'city', value: 'Milan', valueType: 'STRING', transformable: false }]))
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.pair.overlaps[0]).toMatchObject({ dimension: 'city', classification: 'DECISIVE_DIMENSION_PRESERVED', coreTrustedValues: ['Rome'], decoyTrustedValues: ['Milan'] })
  })

  it('rejects a decisive collision with the CORE false value or an incorrect decisive dimension', () => {
    const fixture = pairFixture([{ atomId: 'decoy-city', key: 'city', value: 'Paris', valueType: 'STRING', transformable: false }])
    expect(pairViolations(fixture)).toContain('FORBIDDEN_COLLISION')
    expect(pairViolations({ ...fixture, decisiveDimension: 'color' })).toContain('DECISIVE_DIMENSION_INVALID')
  })

  it('requires trusted, source-owned DECOY facts and never admits a false candidate', () => {
    const fixture = pairFixture()
    const fabricated = { ...fixture.decoyLine, controlledLie: { ...lie, sourcePlayerId: 'innocent-1' } }
    expect(pairViolations({ ...fixture, decoyLine: fabricated })).toContain('PAIR_LINES_INVALID')
    const untrusted = { ...material('innocent-1'), atoms: [{ ...atom, sourceTruthSeedId: 'seed-someone-else', trustOrigin: 'UNTRUSTED' as never, provenance: { startOffset: 0, endOffset: 4 } }] }
    expect(createDecoyInvestigationLine({ gameId: 'game-1', liarPlayerId: 'liar-1', potentialScapegoatPlayerId: 'innocent-1', trustedMaterial: untrusted })).toMatchObject({ valid: false })
    expect(fixture.decoyLine.trustedFacts.every((fact) => fact.sourceTruthSeedId === 'seed-innocent-1')).toBe(true)
  })

  it('preserves both ownership chains, atom values, and excludes raw story text', () => {
    const fixture = pairFixture()
    const result = createInvestigationPair(fixture)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.pair.coreLine).toMatchObject({ sourcePlayerId: 'liar-1', trustedMaterialId: 'material-1', controlledLie: { sourcePlayerId: 'liar-1', sourceTruthSeedId: 'seed-liar-1', truthAtom: atom, falseAtom: { ...atom, value: 'Paris' } } })
    expect(result.pair.decoyLine).toMatchObject({ sourcePlayerId: 'innocent-1', trustedMaterialId: 'decoy-material' })
    expect(result.pair.decoyLine.trustedFacts[0]).toMatchObject({ atomId: 'decoy-city', value: 'Milan', sourceTruthSeedId: 'seed-innocent-1' })
    expect(JSON.stringify(result.pair)).not.toContain('storyText')
    expect(JSON.stringify(result.pair)).not.toContain('I visited Rome')
  })

  it('constructs repeatably with stable line and pair fingerprints', () => {
    const fixture = pairFixture()
    const first = createInvestigationPair(fixture)
    const second = createInvestigationPair(pairFixture())
    expect(first).toEqual(second)
    if (first.valid && second.valid) {
      expect(first.pair.fingerprint).toBe(second.pair.fingerprint)
      expect(first.pair.coreLine.fingerprint).toBe(second.pair.coreLine.fingerprint)
      expect(first.pair.decoyLine.fingerprint).toBe(second.pair.decoyLine.fingerprint)
      expect(Object.isFrozen(first.pair.overlaps)).toBe(true)
    }
  })

  it('creates a valid immutable FragmentGraph from a valid InvestigationPair', () => {
    const { result } = validGraph()
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.graph).toMatchObject({ gameId: 'game-1', decisiveDimension: 'city', immutable: true })
      expect(result.graph.fragments).toHaveLength(5)
    }
  })

  it('represents CORE and DECOY through grounded references', () => {
    const { result } = validGraph()
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.graph.fragments.some((fragment) => fragment.line === 'CORE')).toBe(true)
    expect(result.graph.fragments.some((fragment) => fragment.line === 'DECOY' || fragment.line === 'SHARED' && fragment.sourceAtomRefs.some((ref) => ref.line === 'DECOY'))).toBe(true)
    expect(result.graph.fragments.flatMap((fragment) => fragment.sourceAtomRefs).every((ref) => ref.kind !== 'TRUSTED_ATOM' || ref.sourceId.length > 0 && ref.atomId !== null)).toBe(true)
  })

  it('uses at least two HARD and two SOFT fragments and only valid structured classes', () => {
    const { result } = validGraph()
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.graph.fragments.filter((fragment) => fragment.strength === 'HARD')).toHaveLength(2)
      expect(result.graph.fragments.filter((fragment) => fragment.strength === 'SOFT').length).toBeGreaterThanOrEqual(2)
      expect(result.graph.fragments.every((fragment) => ['HARD', 'SOFT', 'NOISE'].includes(fragment.strength))).toBe(true)
    }
  })

  it('creates NOISE only from a trusted, non-decisive source atom', () => {
    const pair = graphFixture(['occupation', 'color'], ['hobby'])
    const result = createFragmentGraph(pair, { noiseAtomRefs: [{ line: 'CORE', atomId: 'core-color' }] })
    expect(result.valid).toBe(true)
    if (result.valid) {
      const noise = result.graph.fragments.find((fragment) => fragment.strength === 'NOISE')
      expect(noise?.sourceAtomRefs).toEqual([expect.objectContaining({ kind: 'TRUSTED_ATOM', line: 'CORE', atomId: 'core-color', sourceId: expect.stringMatching(/^core-trusted-material:/) })])
      expect(noise?.semanticDimensions).toEqual(['color'])
    }
  })

  it('enforces five fragments and supports seven or more only when trusted material allows it', () => {
    const insufficient = createFragmentGraph(graphFixture([], []))
    expect(insufficient).toMatchObject({ valid: false, violations: expect.arrayContaining(['INSUFFICIENT_TRUSTED_MATERIAL']) })
    const supported = validGraph(['occupation', 'color'], ['hobby', 'season'])
    expect(supported.result.valid).toBe(true)
    if (supported.result.valid) expect(supported.result.graph.fragments.length).toBe(7)
  })

  it('keeps decisive evidence split across two HARD fragments and records a multi-fragment path', () => {
    const { result } = validGraph()
    expect(result.valid).toBe(true)
    if (result.valid) {
      const hard = result.graph.fragments.filter((fragment) => fragment.strength === 'HARD')
      expect(hard).toHaveLength(2)
      expect(hard.some((fragment) => fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_TRUTH'))).toBe(true)
      expect(hard.some((fragment) => fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_FALSE'))).toBe(true)
      expect(result.graph.evidencePaths[0].fragmentIds).toHaveLength(2)
    }
  })

  it('rejects a fragment that combines both sides of the controlled lie', () => {
    const { pair, result } = validGraph()
    if (!result.valid) throw new Error('expected graph')
    const hard = result.graph.fragments.filter((fragment) => fragment.strength === 'HARD')
    const combined = { ...hard[0], sourceAtomRefs: [...hard[0].sourceAtomRefs, ...hard[1].sourceAtomRefs] }
    const graph = { ...result.graph, fragments: [combined, ...result.graph.fragments.slice(1)] } as unknown as FragmentGraph
    expect(validateFragmentGraph(pair, graph)).toContain('SINGLE_FRAGMENT_SOLUTION')
  })

  it('rejects decisive evidence paths with fewer than two fragments', () => {
    const { pair, result } = validGraph()
    if (!result.valid) throw new Error('expected graph')
    const graph = { ...result.graph, evidencePaths: [{ ...result.graph.evidencePaths[0], fragmentIds: [result.graph.evidencePaths[0].fragmentIds[0]] }] } as FragmentGraph
    expect(validateFragmentGraph(pair, graph)).toContain('EVIDENCE_PATH_TOO_SHORT')
  })

  it('never puts Controlled Lie data on a DECOY fragment', () => {
    const { result } = validGraph()
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.graph.fragments.filter((fragment) => fragment.line === 'DECOY').flatMap((fragment) => fragment.sourceAtomRefs).every((ref) => ref.kind !== 'CONTROLLED_LIE_FALSE' && ref.kind !== 'CONTROLLED_LIE_TRUTH')).toBe(true)
  })

  it('rejects invented NOISE sources and preserves explicit v0.41 overlap metadata', () => {
    const pair = graphFixture(['occupation', 'color'], ['hobby'])
    expect(createFragmentGraph(pair, { noiseAtomRefs: [{ line: 'DECOY', atomId: 'invented' }] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['INVENTED_NOISE']) })
    expect(createFragmentGraph(pair, { noiseAtomRefs: [{ line: 'CORE', atomId: 'atom-1' }] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['INVENTED_NOISE']) })
    const graph = createFragmentGraph(pair)
    expect(graph.valid).toBe(true)
    if (graph.valid) expect(graph.graph.fragments.some((fragment) => fragment.line === 'SHARED' && fragment.sourceAtomRefs.some((ref) => ref.kind === 'OVERLAP_METADATA' && ref.sourceId === 'overlap:city'))).toBe(true)
  })

  it('rejects missing CORE or DECOY representation', () => {
    const { pair, result } = validGraph()
    if (!result.valid) throw new Error('expected graph')
    const noCore = { ...result.graph, fragments: result.graph.fragments.filter((fragment) => fragment.line !== 'CORE') } as FragmentGraph
    expect(validateFragmentGraph(pair, noCore)).toContain('MISSING_CORE_REPRESENTATION')
    const noDecoy = { ...result.graph, fragments: result.graph.fragments.filter((fragment) => fragment.line !== 'DECOY' && fragment.line !== 'SHARED') } as FragmentGraph
    expect(validateFragmentGraph(pair, noDecoy)).toContain('MISSING_DECOY_REPRESENTATION')
  })

  it('rejects untrusted fragment references, DECOY lie references, and graph Game mismatch', () => {
    const { pair, result } = validGraph()
    if (!result.valid) throw new Error('expected graph')
    const soft = result.graph.fragments.find((fragment) => fragment.line === 'DECOY')!
    const decoyFalseLie = { ...soft, sourceAtomRefs: [...soft.sourceAtomRefs, { kind: 'CONTROLLED_LIE_FALSE' as const, line: 'CORE' as const, sourceId: 'invalid', atomId: 'atom-1' }] }
    const decoyLieGraph = { ...result.graph, fragments: result.graph.fragments.map((fragment) => fragment === soft ? decoyFalseLie : fragment) } as FragmentGraph
    expect(validateFragmentGraph(pair, decoyLieGraph)).toContain('DECOY_CONTROLLED_LIE_FORBIDDEN')
    const untrustedRef = { ...soft, sourceAtomRefs: [{ ...soft.sourceAtomRefs[0], atomId: 'invented-atom' }] }
    const untrustedGraph = { ...result.graph, fragments: result.graph.fragments.map((fragment) => fragment === soft ? untrustedRef : fragment) } as FragmentGraph
    expect(validateFragmentGraph(pair, untrustedGraph)).toContain('UNTRUSTED_FRAGMENT_SOURCE')
    expect(validateFragmentGraph(pair, { ...result.graph, gameId: 'other-game' })).toContain('GAME_OWNERSHIP_MISMATCH')
  })

  it('fails closed on invalid pair, insufficient material, and invalid source ownership', () => {
    const pair = graphFixture()
    const invalidPair = { ...pair, fingerprint: 'tampered' }
    expect(createFragmentGraph(invalidPair)).toMatchObject({ valid: false, violations: ['INVESTIGATION_PAIR_INVALID'] })
    expect(createFragmentGraph(graphFixture([], []))).toMatchObject({ valid: false })
  })

  it('is deterministic and fingerprints graph policy, fragments, and paths stably', () => {
    const first = createFragmentGraph(graphFixture(['occupation', 'color'], ['hobby', 'season']))
    const second = createFragmentGraph(graphFixture(['occupation', 'color'], ['hobby', 'season']))
    expect(first).toEqual(second)
    if (first.valid && second.valid) {
      expect(first.graph.fingerprint).toBe(second.graph.fingerprint)
      expect(first.graph.fragments.map((fragment) => fragment.fingerprint)).toEqual(second.graph.fragments.map((fragment) => fragment.fingerprint))
      expect(first.graph.evidencePaths).toEqual(second.graph.evidencePaths)
    }
  })

  it('leaves upstream objects unchanged and excludes raw story text', () => {
    const pair = graphFixture(['occupation', 'color'], ['hobby', 'season'])
    const before = JSON.stringify(pair)
    const result = createFragmentGraph(pair)
    expect(JSON.stringify(pair)).toBe(before)
    expect(result.valid).toBe(true)
    if (result.valid) {
      const serialized = JSON.stringify(result.graph)
      expect(serialized).not.toContain('storyText')
      expect(serialized).not.toContain('do not copy')
      expect(serialized).not.toContain(pair.coreLine.sourcePlayerId)
      expect(Object.isFrozen(result.graph.fragments)).toBe(true)
      expect(Object.isFrozen(result.graph.fragments[0].sourceAtomRefs)).toBe(true)
    }
  })

  function planFixture() {
    const pair = graphFixture()
    const built = createFragmentGraph(pair)
    if (!built.valid) throw new Error('plan fixture graph must be valid')
    return { pair, graph: built.graph }
  }

  function evidencePath(graph: FragmentGraph, fragmentIds: readonly string[], overrides: Partial<ResilientEvidencePathInput> = {}): ResilientEvidencePathInput {
    return { gameId: graph.gameId, decisiveDimension: graph.decisiveDimension, fragmentIds, ...overrides }
  }

  it('creates an immutable RESILIENT plan from distinct existing decisive routes', () => {
    const { pair, graph } = planFixture()
    const result = createResilientEvidencePlan(pair, graph)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.plan).toMatchObject({ gameId: 'game-1', fragmentGraphRef: graph.fingerprint, decisiveDimension: 'city', immutable: true,
      resilienceAssessment: { status: 'RESILIENT', criticalFragmentIds: [], pathCount: 3 } })
    expect(Object.isFrozen(result.plan)).toBe(true)
    expect(Object.isFrozen(result.plan.evidencePaths)).toBe(true)
    expect(new Set(result.plan.evidencePaths.map((path) => path.pathId)).size).toBe(3)
    expect(result.plan.evidencePaths.every((path) => path.fragmentIds.length >= 2)).toBe(true)
    expect(result.plan.evidencePaths.every((path) => path.structure.fragmentCount === path.fragmentIds.length)).toBe(true)
  })

  it('uses different existing combinations that resolve the same authoritative lie dimension', () => {
    const { pair, graph } = planFixture()
    const result = createResilientEvidencePlan(pair, graph)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    const decisive = graph.fragments.filter((fragment) => fragment.decisive && fragment.semanticDimensions.includes(pair.decisiveDimension))
    for (const path of result.plan.evidencePaths) {
      expect(path).toMatchObject({ gameId: pair.gameId, decisiveDimension: pair.coreLine.controlledLie.truthAtom.key, conclusion: 'CONTROLLED_LIE_CONTRADICTION' })
      expect(path.fragmentIds.every((id) => decisive.some((fragment) => fragment.fragmentId === id))).toBe(true)
      expect(path.fragmentIds.every((id) => graph.fragments.some((fragment) => fragment.fragmentId === id))).toBe(true)
    }
    expect(result.plan.evidencePaths.some((path) => path.fragmentIds.some((id) => graph.fragments.find((fragment) => fragment.fragmentId === id)?.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_TRUTH')))).toBe(true)
    expect(result.plan.evidencePaths.some((path) => path.fragmentIds.some((id) => graph.fragments.find((fragment) => fragment.fragmentId === id)?.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_FALSE')))).toBe(true)
  })

  it('allows pairwise shared fragments when no fragment is critical across all routes', () => {
    const { pair, graph } = planFixture()
    const result = createResilientEvidencePlan(pair, graph)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    const paths = result.plan.evidencePaths
    const hasPairwiseOverlap = paths.some((left, index) => paths.slice(index + 1)
      .some((right) => left.fragmentIds.some((id) => right.fragmentIds.includes(id))))
    expect(hasPairwiseOverlap).toBe(true)
    expect(result.plan.resilienceAssessment.criticalFragmentIds).toEqual([])
  })

  it('requires every distinct path to contribute evidence absent from the other path', () => {
    const { pair, graph } = planFixture()
    const decisive = graph.fragments.filter((fragment) => fragment.decisive)
    const truth = decisive.find((fragment) => fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_TRUTH'))!
    const lieFalse = decisive.find((fragment) => fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_FALSE'))!
    const overlap = decisive.find((fragment) => fragment.line === 'SHARED')!
    const superset = [truth, lieFalse, overlap].map((fragment) => fragment.fragmentId)
    const subset = [truth, lieFalse].map((fragment) => fragment.fragmentId)
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [evidencePath(graph, superset), evidencePath(graph, subset)] }))
      .toMatchObject({ valid: false, violations: expect.arrayContaining(['PATHS_NOT_INDEPENDENT']) })
  })

  it('rejects identical paths and a single available path', () => {
    const { pair, graph } = planFixture()
    const decisive = graph.fragments.filter((fragment) => fragment.decisive).slice(0, 2).map((fragment) => fragment.fragmentId)
    const one = evidencePath(graph, decisive)
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [one, one] })).toMatchObject({ valid: false, status: 'INVALID_GRAPH', violations: ['IDENTICAL_PATHS'] })
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [one] })).toMatchObject({ valid: false, status: 'SINGLE_POINT_OF_FAILURE', violations: ['SINGLE_POINT_OF_FAILURE'], resilienceAssessment: { criticalFragmentIds: decisive } })
  })

  it('rejects short, unknown, cross-game, wrong-dimension, and non-decisive paths', () => {
    const { pair, graph } = planFixture()
    const ids = graph.fragments.filter((fragment) => fragment.decisive).slice(0, 2).map((fragment) => fragment.fragmentId)
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [evidencePath(graph, [ids[0]])] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PATH_TOO_SHORT']) })
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [evidencePath(graph, ['missing'])] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['UNKNOWN_FRAGMENT']) })
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [evidencePath(graph, ids, { gameId: 'game-2' })] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['GAME_MISMATCH']) })
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [evidencePath(graph, ids, { decisiveDimension: 'occupation' })] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DECISIVE_DIMENSION_MISMATCH']) })
    const unrelated = graph.fragments.filter((fragment) => !fragment.decisive).slice(0, 2).map((fragment) => fragment.fragmentId)
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [evidencePath(graph, unrelated)] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PATH_DOES_NOT_EXPOSE_CONTROLLED_LIE']) })
  })

  it('detects a globally critical fragment and fails closed with SINGLE_POINT_OF_FAILURE', () => {
    const { pair, graph } = planFixture()
    const decisive = graph.fragments.filter((fragment) => fragment.decisive)
    const common = decisive[0].fragmentId
    const paths = [decisive[1], decisive[2]].map((fragment) => evidencePath(graph, [common, fragment.fragmentId]))
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: paths })).toMatchObject({ valid: false, status: 'SINGLE_POINT_OF_FAILURE', violations: ['SINGLE_POINT_OF_FAILURE'], resilienceAssessment: { criticalFragmentIds: [common] } })
  })

  it('rejects duplicated or forged fragment evidence instead of manufacturing redundancy', () => {
    const { pair, graph } = planFixture()
    const repeated = { ...graph, fragments: [graph.fragments[0], graph.fragments[0], ...graph.fragments.slice(1)] } as FragmentGraph
    expect(createResilientEvidencePlan(pair, repeated)).toMatchObject({ valid: false, status: 'INVALID_GRAPH', violations: ['INVALID_GRAPH'] })
    const clonedHard = { ...graph.fragments[0], fragmentId: 'cloned-hard-fragment', fingerprint: 'cloned-hard-fragment' }
    const forged = { ...graph, fragments: [clonedHard, ...graph.fragments.slice(1)] } as FragmentGraph
    expect(createResilientEvidencePlan(pair, forged)).toMatchObject({ valid: false, status: 'INVALID_GRAPH', violations: ['INVALID_GRAPH'] })
    const duplicateWithinPath = evidencePath(graph, [graph.fragments[0].fragmentId, graph.fragments[0].fragmentId])
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [duplicateWithinPath] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DUPLICATE_FRAGMENT_EVIDENCE']) })
    expect(createResilientEvidencePlan(pair, graph, { evidencePaths: [evidencePath(graph, ['invented-fragment', graph.fragments[0].fragmentId])] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['UNKNOWN_FRAGMENT']) })
  })

  it('rejects an invalid or mismatched FragmentGraph and does not mutate the graph', () => {
    const { pair, graph } = planFixture()
    const before = JSON.stringify(graph)
    expect(createResilientEvidencePlan(pair, { ...graph, gameId: 'game-2' })).toMatchObject({ valid: false, status: 'INVALID_GRAPH' })
    expect(createResilientEvidencePlan({ ...pair, fingerprint: 'tampered' }, graph)).toMatchObject({ valid: false, status: 'INVALID_GRAPH' })
    expect(JSON.stringify(graph)).toBe(before)
  })

  it('is deterministic, fingerprints paths and plans stably, and leaks no narrative', () => {
    const firstFixture = planFixture()
    const secondFixture = planFixture()
    const first = createResilientEvidencePlan(firstFixture.pair, firstFixture.graph)
    const second = createResilientEvidencePlan(secondFixture.pair, secondFixture.graph)
    expect(first).toEqual(second)
    if (!first.valid || !second.valid) return
    expect(first.plan.fingerprint).toBe(second.plan.fingerprint)
    expect(first.plan.evidencePaths.map((path) => path.fingerprint)).toEqual(second.plan.evidencePaths.map((path) => path.fingerprint))
    expect(JSON.stringify(first.plan)).not.toContain('storyText')
    expect(JSON.stringify(first.plan)).not.toContain('I visited Rome')
    expect(JSON.stringify(first.plan)).not.toContain('liar-1')
    expect(JSON.stringify(first.plan)).not.toContain('providerResponse')
  })

  function tableFixture() {
    const { pair, graph } = planFixture()
    const planResult = createResilientEvidencePlan(pair, graph)
    if (!planResult.valid) throw new Error('table fixture needs a resilient plan')
    const topologyResult = createTableTopology({ gameId: pair.gameId, tableIds: ['table-1', 'table-2', 'table-3', 'table-4', 'table-5'] })
    if (!topologyResult.valid) throw new Error('table fixture needs valid topology')
    return { pair, graph, plan: planResult.plan, topology: topologyResult.topology }
  }

  function completePathAssignments(graph: FragmentGraph, topology: TableTopology): TableFragmentAssignment[] {
    return graph.fragments.map((fragment, index) => ({ fragmentId: fragment.fragmentId, tableId: topology.tableIds[index % topology.tableIds.length] }))
  }

  it('creates a deterministic playable distribution for a resilient plan and five-table topology', () => {
    const { pair, graph, plan, topology } = tableFixture()
    const result = createTableEvidenceDistribution(pair, graph, plan, topology)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.distribution).toMatchObject({ gameId: 'game-1', status: 'PLAYABLE_DISTRIBUTION', topologyRef: topology.fingerprint,
      resilientEvidencePlanRef: plan.fingerprint, criticalTableIds: [] })
    expect(result.distribution.assignments).toHaveLength(graph.fragments.length)
    expect(Object.isFrozen(result.distribution)).toBe(true)
    expect(Object.isFrozen(result.distribution.assignments)).toBe(true)
  })

  it('requires exactly five unique tables with the v1 30-player and six-per-table capacity', () => {
    expect(createTableTopology({ gameId: 'game-1', tableIds: ['a', 'b', 'c', 'd'] })).toMatchObject({ valid: false, status: 'INVALID_TOPOLOGY', violations: expect.arrayContaining(['TABLE_COUNT_INVALID']) })
    expect(createTableTopology({ gameId: 'game-1', tableIds: ['a', 'b', 'c', 'd', 'e'], expectedPlayerCount: 29 })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PLAYER_CAPACITY_INVALID']) })
    expect(createTableTopology({ gameId: 'game-1', tableIds: ['a', 'b', 'c', 'd', 'd'] })).toMatchObject({ valid: false, violations: expect.arrayContaining(['TABLE_IDS_NOT_UNIQUE']) })
  })

  it('rejects Game mismatches, a non-RESILIENT plan, and an unknown fragment', () => {
    const { pair, graph, plan, topology } = tableFixture()
    const otherGameTopology = createTableTopology({ gameId: 'game-2', tableIds: topology.tableIds })
    if (!otherGameTopology.valid) throw new Error('other-game topology shape should be valid')
    expect(createTableEvidenceDistribution(pair, graph, plan, otherGameTopology.topology)).toMatchObject({ valid: false, status: 'INVALID_TOPOLOGY', violations: expect.arrayContaining(['GAME_MISMATCH']) })
    const nonResilient = { ...plan, resilienceAssessment: { ...plan.resilienceAssessment, status: 'SINGLE_POINT_OF_FAILURE' as const, criticalFragmentIds: ['fragment'] } } as ResilientEvidencePlan
    expect(createTableEvidenceDistribution(pair, graph, nonResilient, topology)).toMatchObject({ valid: false, status: 'INVALID_EVIDENCE_PLAN', violations: ['NON_RESILIENT_PLAN'] })
    const unknown = [...completePathAssignments(graph, topology), { fragmentId: 'unknown-fragment', tableId: topology.tableIds[0] }]
    expect(createTableEvidenceDistribution(pair, graph, plan, topology, { assignments: unknown })).toMatchObject({ valid: false, status: 'INVALID_EVIDENCE_PLAN', violations: expect.arrayContaining(['UNKNOWN_FRAGMENT']) })
    const unknownTable = completePathAssignments(graph, topology).map((assignment, index) => index === 0 ? { ...assignment, tableId: 'table-6' } : assignment)
    expect(createTableEvidenceDistribution(pair, graph, plan, topology, { assignments: unknownTable })).toMatchObject({ valid: false, status: 'INVALID_EVIDENCE_PLAN', violations: expect.arrayContaining(['UNKNOWN_TABLE']) })
  })

  it('covers all five tables with meaningful fragments and keeps HARD lie sides separate', () => {
    const { pair, graph, plan, topology } = tableFixture()
    const result = createTableEvidenceDistribution(pair, graph, plan, topology)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    const meaningfulIds = new Set(graph.fragments.filter((fragment) => fragment.strength !== 'NOISE').map((fragment) => fragment.fragmentId))
    expect(topology.tableIds.every((tableId) => result.distribution.assignments.some((assignment) => assignment.tableId === tableId && meaningfulIds.has(assignment.fragmentId)))).toBe(true)
    const truth = graph.fragments.find((fragment) => fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_TRUTH'))!
    const lieFalse = graph.fragments.find((fragment) => fragment.sourceAtomRefs.some((ref) => ref.kind === 'CONTROLLED_LIE_FALSE'))!
    const truthTable = result.distribution.assignments.find((assignment) => assignment.fragmentId === truth.fragmentId)!.tableId
    const falseTable = result.distribution.assignments.find((assignment) => assignment.fragmentId === lieFalse.fragmentId)!.tableId
    expect(truthTable).not.toBe(falseTable)
    expect(topology.tableIds.every((tableId) => result.distribution.assignments.filter((assignment) => assignment.tableId === tableId && meaningfulIds.has(assignment.fragmentId)).length <= 2)).toBe(true)
    const coreTables = new Set(result.distribution.assignments.filter((assignment) => graph.fragments.find((fragment) => fragment.fragmentId === assignment.fragmentId)!.sourceAtomRefs.some((ref) => ref.line === 'CORE')).map((assignment) => assignment.tableId))
    const decoyTables = new Set(result.distribution.assignments.filter((assignment) => graph.fragments.find((fragment) => fragment.fragmentId === assignment.fragmentId)!.sourceAtomRefs.some((ref) => ref.line === 'DECOY')).map((assignment) => assignment.tableId))
    expect(coreTables.size).toBeGreaterThan(1)
    expect(decoyTables.size).toBeGreaterThan(1)
  })

  it('balances seven and eight fragments without rejecting unavoidable uneven table counts', () => {
    const topologyResult = createTableTopology({ gameId: 'game-1', tableIds: ['table-1', 'table-2', 'table-3', 'table-4', 'table-5'] })
    if (!topologyResult.valid) throw new Error('density fixture needs valid topology')
    for (const [coreKeys, decoyKeys, expectedCount] of [
      [['occupation', 'color'], ['hobby', 'season'], 7],
      [['occupation', 'color', 'sport'], ['hobby', 'season'], 8],
    ] as const) {
      const pair = graphFixture([...coreKeys], [...decoyKeys])
      const graphResult = createFragmentGraph(pair)
      if (!graphResult.valid) throw new Error('density fixture needs valid graph')
      const planResult = createResilientEvidencePlan(pair, graphResult.graph)
      if (!planResult.valid) throw new Error('density fixture needs resilient routes')
      const result = createTableEvidenceDistribution(pair, graphResult.graph, planResult.plan, topologyResult.topology)
      expect(result.valid).toBe(true)
      if (result.valid) {
        expect(result.distribution.assignments).toHaveLength(expectedCount)
        expect(Math.max(...topologyResult.topology.tableIds.map((tableId) => result.distribution.assignments.filter((assignment) => assignment.tableId === tableId).length))).toBeLessThanOrEqual(2)
      }
    }
  })

  it('does not count NOISE alone as meaningful participation for a table', () => {
    const pair = graphFixture(['occupation'], ['hobby'])
    const graphResult = createFragmentGraph(pair, { noiseAtomRefs: [{ line: 'CORE', atomId: 'core-occupation' }] })
    if (!graphResult.valid) throw new Error('noise fixture needs valid graph')
    const planResult = createResilientEvidencePlan(pair, graphResult.graph)
    if (!planResult.valid) throw new Error('noise fixture needs resilient paths')
    const topology = createTableTopology({ gameId: pair.gameId, tableIds: ['table-1', 'table-2', 'table-3', 'table-4', 'table-5'] })
    if (!topology.valid) throw new Error('noise fixture needs topology')
    expect(createTableEvidenceDistribution(pair, graphResult.graph, planResult.plan, topology.topology))
      .toMatchObject({ valid: false, status: 'INSUFFICIENT_TABLE_COVERAGE', violations: expect.arrayContaining(['TABLE_COVERAGE_INSUFFICIENT']) })
  })

  it('reports every decisive route as requiring cross-table exchange', () => {
    const { pair, graph, plan, topology } = tableFixture()
    const result = createTableEvidenceDistribution(pair, graph, plan, topology)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    for (const path of result.distribution.pathCoverage) {
      expect(path).toMatchObject({ requiresCrossTableExchange: true, tablesAbleToSolveAlone: [] })
      expect(path.distinctTableCount).toBeGreaterThanOrEqual(2)
      expect(path.tableIds).toHaveLength(path.distinctTableCount)
    }
  })

  it('rejects a one-table complete path and keeps both HARD sides from sharing that table', () => {
    const { pair, graph, plan, topology } = tableFixture()
    const decisiveIds = new Set(graph.fragments.filter((fragment) => fragment.decisive).map((fragment) => fragment.fragmentId))
    const support = graph.fragments.filter((fragment) => !decisiveIds.has(fragment.fragmentId))
    const assignments: TableFragmentAssignment[] = [
      ...graph.fragments.filter((fragment) => decisiveIds.has(fragment.fragmentId)).map((fragment) => ({ fragmentId: fragment.fragmentId, tableId: topology.tableIds[0] })),
      ...support.map((fragment, index) => ({ fragmentId: fragment.fragmentId, tableId: topology.tableIds[index + 1] })),
      { fragmentId: support[0].fragmentId, tableId: topology.tableIds[3] },
      { fragmentId: support[1].fragmentId, tableId: topology.tableIds[4] },
    ]
    const result = createTableEvidenceDistribution(pair, graph, plan, topology, { assignments, replicatedFragmentIds: support.map((fragment) => fragment.fragmentId) })
    expect(result).toMatchObject({ valid: false, status: 'CRITICAL_TABLE_PRESENT', violations: expect.arrayContaining(['TABLE_SOLVES_PATH_ALONE', 'HARD_SIDES_NOT_SEPARATED', 'CRITICAL_TABLE_PRESENT']), criticalTableIds: [topology.tableIds[0]] })
  })

  it('survives removal of each of the five tables and reports path-by-path removal coverage', () => {
    const { pair, graph, plan, topology } = tableFixture()
    const result = createTableEvidenceDistribution(pair, graph, plan, topology)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.distribution.criticalTableIds).toEqual([])
    for (const tableId of topology.tableIds) {
      const criticality = result.distribution.tableCriticality.find((entry) => entry.tableId === tableId)
      expect(criticality).toMatchObject({ critical: false })
      expect(criticality!.survivingPathIdsAfterRemoval.length).toBeGreaterThan(0)
      for (const path of result.distribution.pathCoverage) {
        expect(path.survivesSingleTableRemoval).toHaveLength(5)
        expect(path.survivesSingleTableRemoval.find((entry) => entry.tableId === tableId)).toHaveProperty('survives')
      }
    }
  })

  it('detects a critical table and refuses playable status when all routes fail after its removal', () => {
    const { topology } = tableFixture()
    const syntheticPlan = { evidencePaths: [
      { pathId: 'route-a', fragmentIds: ['a', 'b'] },
      { pathId: 'route-b', fragmentIds: ['c', 'd'] },
    ] } as unknown as ResilientEvidencePlan
    const assignments: TableFragmentAssignment[] = [
      { fragmentId: 'a', tableId: 'table-1' }, { fragmentId: 'b', tableId: 'table-2' },
      { fragmentId: 'c', tableId: 'table-1' }, { fragmentId: 'd', tableId: 'table-3' },
    ]
    const assessment = assessTableEvidenceCoverage(syntheticPlan, topology, assignments)
    expect(assessment.criticalTableIds).toEqual(['table-1'])
    expect(assessment.pathCoverage.every((path) => path.requiresCrossTableExchange)).toBe(true)
    expect(evaluatePhysicalResilienceStatus(assessment.pathCoverage, assessment.criticalTableIds)).toBe('CRITICAL_TABLE_PRESENT')
    expect(evaluatePhysicalResilienceStatus(assessment.pathCoverage, [])).toBe('PLAYABLE_DISTRIBUTION')
  })

  it('rejects duplicate assignment pairs and unauthorized fragment replication', () => {
    const { pair, graph, plan, topology } = tableFixture()
    const assignments = completePathAssignments(graph, topology)
    expect(createTableEvidenceDistribution(pair, graph, plan, topology, { assignments: [...assignments, assignments[0]] })).toMatchObject({ valid: false, status: 'INVALID_EVIDENCE_PLAN', violations: expect.arrayContaining(['DUPLICATE_ASSIGNMENT']) })
    expect(createTableEvidenceDistribution(pair, graph, plan, topology, { assignments: [...assignments, { ...assignments[0], tableId: topology.tableIds[4] }] })).toMatchObject({ valid: false, status: 'INVALID_EVIDENCE_PLAN', violations: expect.arrayContaining(['UNAUTHORIZED_FRAGMENT_REPLICATION']) })
  })

  it('rejects insufficient meaningful table coverage', () => {
    const { pair, graph, plan, topology } = tableFixture()
    let decisiveIndex = 0
    const assignments = graph.fragments.map((fragment) => ({ fragmentId: fragment.fragmentId, tableId: fragment.decisive
      ? topology.tableIds[decisiveIndex++] : fragment.strength === 'NOISE' ? topology.tableIds[4] : topology.tableIds[3] }))
    const result = createTableEvidenceDistribution(pair, graph, plan, topology, { assignments })
    expect(result).toMatchObject({ valid: false, status: 'INSUFFICIENT_TABLE_COVERAGE', violations: expect.arrayContaining(['TABLE_COVERAGE_INSUFFICIENT']) })
  })

  it('is deterministic, fingerprints stable, and leaves the graph and resilient plan unchanged', () => {
    const firstFixture = tableFixture()
    const secondFixture = tableFixture()
    const graphBefore = JSON.stringify(firstFixture.graph)
    const planBefore = JSON.stringify(firstFixture.plan)
    const first = createTableEvidenceDistribution(firstFixture.pair, firstFixture.graph, firstFixture.plan, firstFixture.topology)
    const second = createTableEvidenceDistribution(secondFixture.pair, secondFixture.graph, secondFixture.plan, secondFixture.topology)
    expect(first).toEqual(second)
    if (!first.valid || !second.valid) return
    expect(first.distribution.fingerprint).toBe(second.distribution.fingerprint)
    expect(JSON.stringify(firstFixture.graph)).toBe(graphBefore)
    expect(JSON.stringify(firstFixture.plan)).toBe(planBefore)
    expect(JSON.stringify(first.distribution)).not.toContain('storyText')
    expect(JSON.stringify(first.distribution)).not.toContain('I visited Rome')
    expect(JSON.stringify(first.distribution)).not.toContain('liar-1')
    expect(JSON.stringify(first.distribution)).not.toContain('providerResponse')
  })
})
