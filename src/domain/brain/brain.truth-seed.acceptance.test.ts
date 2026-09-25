import { describe, expect, it } from 'vitest'
import { createTruthSeed } from './brain.truth-seed'
import { createTruthSeedInterpretationProposal, TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, type ProposedTruthAtom } from './brain.truth-seed.interpretation'
import { evaluateTruthSeedInterpretation } from './brain.truth-seed.acceptance'

const seedResult = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'I visited Rome.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
if (!seedResult.valid) throw new Error('seed')
const seed = seedResult.truthSeed
const signals = Object.fromEntries(['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'].map((key) => [key, false]))
const baseAtom: ProposedTruthAtom = { atomId: 'atom-1', key: 'place', value: 'Rome', valueType: 'STRING', transformable: true, uncertain: false, provenance: { startOffset: 10, endOffset: 14 } }

function proposal(atoms: readonly ProposedTruthAtom[] = [baseAtom]) {
  const result = createTruthSeedInterpretationProposal({ truthSeed: seed, gameId: seed.gameId, playerId: seed.playerId, interpretationSchemaVersion: TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, sourceContentFingerprint: 'sha256:test', proposedSafetySignals: signals, proposedTruthAtoms: atoms, status: 'INTERPRETATION_PROPOSED' })
  if (!result.valid) throw new Error('proposal')
  return result.proposal
}

describe('Truth Seed Interpretation Grounding + Acceptance v0.37', () => {
  it('auto-accepts only a registered literal atom and keeps output separate', () => {
    const result = evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: proposal(), sourceContentFingerprint: 'sha256:test' })
    expect(result.atoms[0]).toMatchObject({ decision: 'AUTO_ACCEPTABLE', reason: 'LITERAL_MATCH', atomId: 'atom-1' })
    expect(JSON.stringify(result)).not.toContain(seed.storyText as string)
    expect(Object.isFrozen(result)).toBe(true)
  })

  it('requires confirmation for grounded semantic uncertainty and interpreter uncertainty', () => {
    const semantic = evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: proposal([{ atomId: 'atom-1', key: 'place', value: 'the Eternal City', valueType: 'STRING', transformable: true, uncertain: false, provenance: { startOffset: 10, endOffset: 14 } }]), sourceContentFingerprint: 'sha256:test' })
    expect(semantic.atoms[0].decision).toBe('CONFIRMATION_REQUIRED')
    const uncertain = evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: proposal([{ atomId: 'atom-1', key: 'place', value: 'Rome', valueType: 'STRING', transformable: true, uncertain: true, provenance: { startOffset: 10, endOffset: 14 } }]), sourceContentFingerprint: 'sha256:test' })
    expect(uncertain.atoms[0]).toMatchObject({ decision: 'CONFIRMATION_REQUIRED', reason: 'ATOM_UNCERTAIN' })
  })

  it('rejects unknown keys, unsupported types, contradictory primitive values and invalid provenance', () => {
    const results = [
      evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: proposal([{ ...proposal().proposedTruthAtoms[0], key: 'invented_key' }]), sourceContentFingerprint: 'sha256:test' }),
      evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: proposal([{ ...proposal().proposedTruthAtoms[0], key: 'age', value: 'Rome', valueType: 'STRING' }]), sourceContentFingerprint: 'sha256:test' }),
      evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: proposal([{ ...proposal().proposedTruthAtoms[0], key: 'age', value: 42, valueType: 'NUMBER', provenance: { startOffset: 10, endOffset: 14 } }]), sourceContentFingerprint: 'sha256:test' }),
      evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: { ...proposal(), proposedTruthAtoms: [{ ...proposal().proposedTruthAtoms[0], provenance: { startOffset: 0, endOffset: 999 } }] } as ReturnType<typeof proposal>, sourceContentFingerprint: 'sha256:test' }),
    ]
    expect(results.map((result) => result.atoms[0].decision)).toEqual(['REJECTED', 'REJECTED', 'REJECTED', 'REJECTED'])
    expect(results.map((result) => result.atoms[0].reason)).toEqual(['ATOM_KEY_UNSUPPORTED', 'ATOM_TYPE_UNSUPPORTED', 'VALUE_NOT_GROUNDED', 'PROVENANCE_INVALID'])
  })

  it('fails closed for ownership, source and version mismatches', () => {
    expect(evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: proposal(), sourceContentFingerprint: 'sha256:other' }).atoms[0].reason).toBe('SOURCE_FINGERPRINT_MISMATCH')
    expect(evaluateTruthSeedInterpretation({ truthSeed: { ...seed, playerId: 'other' }, proposal: proposal(), sourceContentFingerprint: 'sha256:test' }).atoms[0].reason).toBe('OWNERSHIP_MISMATCH')
    const unsupported = { ...proposal(), interpretationSchemaVersion: 'future-version' }
    expect(evaluateTruthSeedInterpretation({ truthSeed: seed, proposal: unsupported, sourceContentFingerprint: 'sha256:test' }).atoms[0].reason).toBe('INTERPRETATION_VERSION_UNSUPPORTED')
  })

  it('is deterministic, immutable and never accepts proposed atoms into the seed', () => {
    const input = { truthSeed: seed, proposal: proposal([{ ...proposal().proposedTruthAtoms[0], atomId: 'atom-2' }]), sourceContentFingerprint: 'sha256:test' }
    expect(evaluateTruthSeedInterpretation(input)).toEqual(evaluateTruthSeedInterpretation(input))
    expect(seed.normalizedAtoms).toHaveLength(0)
  })
})
