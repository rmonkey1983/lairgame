import { describe, expect, it } from 'vitest'
import { createTruthSeed } from './brain.truth-seed'
import { createTruthSeedInterpretationProposal, serializeTruthSeedInterpretationProposal, type TruthSeedInterpretationInput } from './brain.truth-seed.interpretation'

const seedResult = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'I visited Rome in spring.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
if (!seedResult.valid) throw new Error('test seed should be valid')
const seed = seedResult.truthSeed
const signals = Object.fromEntries(['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'].map((key) => [key, false]))
const atom = { atomId: 'atom-1', key: 'place', value: 'Rome', valueType: 'STRING' as const, transformable: true, uncertain: false, provenance: { startOffset: 10, endOffset: 14 } }
const baseInput: TruthSeedInterpretationInput = { truthSeed: seed, gameId: 'game-1', playerId: 'player-1', interpretationSchemaVersion: 'v0.35', sourceContentFingerprint: 'sha256:source-1', proposedSafetySignals: signals, proposedTruthAtoms: [atom], status: 'INTERPRETATION_PROPOSED' }

describe('Truth Seed Interpretation Contract v0.35', () => {
  it('creates an immutable grounded proposal with provenance', () => {
    const result = createTruthSeedInterpretationProposal(baseInput)
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.proposal.truthSeedId).toBe('seed-1')
    expect(result.proposal.proposedTruthAtoms[0].provenance).toEqual({ startOffset: 10, endOffset: 14 })
    expect(Object.isFrozen(result.proposal)).toBe(true)
    expect(seed.normalizedAtoms).toHaveLength(0)
  })

  it('supports multiple grounded atoms and explicit uncertainty without inventing atoms', () => {
    const result = createTruthSeedInterpretationProposal({ ...baseInput, proposedTruthAtoms: [{ ...atom, uncertain: true }, { ...atom, atomId: 'atom-2', key: 'season', value: 'spring', provenance: { startOffset: 18, endOffset: 24 } }], status: 'INSUFFICIENT_INFORMATION' })
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.proposal.proposedTruthAtoms).toHaveLength(2)
  })

  it('accepts unsafe or ambiguous as a proposal status without making an eligibility decision', () => {
    const result = createTruthSeedInterpretationProposal({ ...baseInput, status: 'UNSAFE_OR_AMBIGUOUS', issues: ['SENSITIVE_PRIVATE_CONTENT'] })
    expect(result.valid).toBe(true)
    if (result.valid) expect(result.proposal.status).toBe('UNSAFE_OR_AMBIGUOUS')
  })

  it('rejects missing fingerprint, ownership mismatch, unsupported atoms and out-of-bounds provenance', () => {
    expect(createTruthSeedInterpretationProposal({ ...baseInput, sourceContentFingerprint: '' })).toMatchObject({ valid: false, issues: expect.arrayContaining(['SOURCE_FINGERPRINT_REQUIRED']) })
    expect(createTruthSeedInterpretationProposal({ ...baseInput, playerId: 'other' })).toMatchObject({ valid: false, issues: expect.arrayContaining(['TRUTH_SEED_OWNERSHIP_MISMATCH']) })
    expect(createTruthSeedInterpretationProposal({ ...baseInput, proposedTruthAtoms: [{ value: 'Rome' } as never] })).toMatchObject({ valid: false, issues: expect.arrayContaining(['ATOM_REQUIRED_FIELDS']) })
    expect(createTruthSeedInterpretationProposal({ ...baseInput, proposedTruthAtoms: [{ ...atom, provenance: { startOffset: 0, endOffset: 999 } }] })).toMatchObject({ valid: false, issues: expect.arrayContaining(['ATOM_PROVENANCE_OUT_OF_BOUNDS']) })
  })

  it('does not duplicate raw story and serializes deterministically', () => {
    const first = createTruthSeedInterpretationProposal(baseInput)
    const second = createTruthSeedInterpretationProposal({ ...baseInput, proposedTruthAtoms: [...baseInput.proposedTruthAtoms] })
    expect(first).toEqual(second)
    if (first.valid) {
      const serialized = serializeTruthSeedInterpretationProposal(first.proposal)
      expect(JSON.stringify(serialized)).not.toContain(seed.storyText as string)
      expect(JSON.stringify(serialized)).not.toContain('storyText')
    }
  })
})

