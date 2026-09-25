import { describe, expect, it } from 'vitest'
import { createTruthSeed } from './brain.truth-seed'
import { createTruthSeedInterpretationProposal, TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, type ProposedTruthAtom } from './brain.truth-seed.interpretation'
import type { TruthSeedInterpretationAcceptance } from './brain.truth-seed.acceptance'
import { resolveTruthSeedConfirmation } from './brain.truth-seed.confirmation'

const seedResult = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'I visited Rome in spring.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
if (!seedResult.valid) throw new Error('seed')
const seed = seedResult.truthSeed
const atoms: ProposedTruthAtom[] = [{ atomId: 'place-1', key: 'place', value: 'Rome', valueType: 'STRING', transformable: true, uncertain: false, provenance: { startOffset: 10, endOffset: 14 } }, { atomId: 'season-1', key: 'season', value: 'spring', valueType: 'STRING', transformable: true, uncertain: false, provenance: { startOffset: 18, endOffset: 24 } }]
const proposalResult = createTruthSeedInterpretationProposal({ truthSeed: seed, gameId: seed.gameId, playerId: seed.playerId, interpretationSchemaVersion: TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, sourceContentFingerprint: 'sha256:test', proposedTruthAtoms: atoms, status: 'INTERPRETATION_PROPOSED' })
if (!proposalResult.valid) throw new Error('proposal')
const proposal = proposalResult.proposal
const acceptance: TruthSeedInterpretationAcceptance = { proposalId: proposal.fingerprint, truthSeedId: seed.id, gameId: seed.gameId, playerId: seed.playerId, atoms: atoms.map((atom) => ({ proposalId: proposal.fingerprint, truthSeedId: seed.id, atomId: atom.atomId, decision: 'CONFIRMATION_REQUIRED' as const, reason: 'SEMANTIC_CONFIRMATION_REQUIRED' as const, provenance: atom.provenance })) }

describe('Player Truth Confirmation Domain v0.38', () => {
  it('promotes AUTO_ACCEPTABLE and explicitly confirmed atoms only', () => {
    const mixed = { ...acceptance, atoms: [{ ...acceptance.atoms[0], decision: 'AUTO_ACCEPTABLE' as const, reason: 'LITERAL_MATCH' as const }, acceptance.atoms[1]] }
    const result = resolveTruthSeedConfirmation({ truthSeed: seed, proposal, acceptance: mixed, sourceContentFingerprint: 'sha256:test', confirmingPlayerId: 'player-1', decisions: { 'season-1': 'CONFIRMED' } })
    expect(result.status).toBe('TRUTH_ATOMS_READY'); expect(result.trustedAtoms).toHaveLength(2); expect(result.trustedAtoms.map((atom) => atom.trustOrigin)).toEqual(['AUTO_ACCEPTED', 'PLAYER_CONFIRMED'])
  })
  it('handles explicit rejection and missing decisions without defaulting to yes', () => {
    const result = resolveTruthSeedConfirmation({ truthSeed: seed, proposal, acceptance, sourceContentFingerprint: 'sha256:test', confirmingPlayerId: 'player-1', decisions: { 'place-1': 'REJECTED_BY_PLAYER' } })
    expect(result.status).toBe('NO_TRUSTED_ATOMS'); expect(result.atoms.map((atom) => atom.outcome)).toEqual(['PLAYER_REJECTED', 'NOT_ELIGIBLE_FOR_CONFIRMATION']); expect(result.atoms[1].reason).toBe('CONFIRMATION_PENDING')
  })
  it('cannot confirm rejected atoms or bypass ownership/source checks', () => {
    const rejected = { ...acceptance, atoms: [{ ...acceptance.atoms[0], decision: 'REJECTED' as const, reason: 'ATOM_KEY_UNSUPPORTED' as const }, acceptance.atoms[1]] }
    expect(resolveTruthSeedConfirmation({ truthSeed: seed, proposal, acceptance: rejected, sourceContentFingerprint: 'sha256:test', confirmingPlayerId: 'player-1', decisions: { 'place-1': 'CONFIRMED', 'season-1': 'CONFIRMED' } }).atoms[0].outcome).toBe('NOT_ELIGIBLE_FOR_CONFIRMATION')
    expect(resolveTruthSeedConfirmation({ truthSeed: seed, proposal, acceptance, sourceContentFingerprint: 'sha256:other', confirmingPlayerId: 'player-1', decisions: { 'place-1': 'CONFIRMED' } }).atoms[0].reason).toBe('SOURCE_FINGERPRINT_MISMATCH')
    expect(resolveTruthSeedConfirmation({ truthSeed: seed, proposal, acceptance, sourceContentFingerprint: 'sha256:test', confirmingPlayerId: 'other', decisions: { 'place-1': 'CONFIRMED' } }).atoms[0].reason).toBe('OWNERSHIP_MISMATCH')
  })
  it('is deterministic, immutable, preserves upstream inputs and does not mark safety safe', () => {
    const input = { truthSeed: seed, proposal, acceptance, sourceContentFingerprint: 'sha256:test', confirmingPlayerId: 'player-1', decisions: { 'place-1': 'CONFIRMED' as const } }
    const first = resolveTruthSeedConfirmation(input); expect(first).toEqual(resolveTruthSeedConfirmation(input)); expect(Object.isFrozen(first)).toBe(true); expect(seed.normalizedAtoms).toHaveLength(0); expect(proposal.proposedTruthAtoms).toHaveLength(2); expect(JSON.stringify(first)).not.toContain('storyText'); expect(JSON.stringify(first)).not.toContain('TruthSeedSafetyEligibility')
  })
})
