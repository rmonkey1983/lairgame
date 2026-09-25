import type { TruthAtomValue, TruthAtomValueType, TruthSeed } from './brain.truth-seed'
import type { TruthSeedInterpretationAcceptance, TruthAtomAcceptance } from './brain.truth-seed.acceptance'
import type { TruthSeedInterpretationProposal } from './brain.truth-seed.interpretation'

export const TRUTH_SEED_CONFIRMATION_POLICY_VERSION = 'truth-seed-confirmation-v1'
export type TruthSeedPlayerDecision = 'CONFIRMED' | 'REJECTED_BY_PLAYER'
export type TruthAtomConfirmationOutcome = 'AUTO_ACCEPTED' | 'PLAYER_CONFIRMED' | 'PLAYER_REJECTED' | 'NOT_ELIGIBLE_FOR_CONFIRMATION'
export type TruthSeedConfirmationStatus = 'TRUTH_ATOMS_READY' | 'PARTIALLY_CONFIRMED' | 'NO_TRUSTED_ATOMS'
export type TruthSeedConfirmationReason = 'AUTO_ACCEPTED' | 'PLAYER_CONFIRMED' | 'PLAYER_REJECTED' | 'CONFIRMATION_PENDING' | 'NOT_ELIGIBLE_FOR_CONFIRMATION' | 'OWNERSHIP_MISMATCH' | 'GAME_MISMATCH' | 'TRUTH_SEED_MISMATCH' | 'PROPOSAL_MISMATCH' | 'SOURCE_FINGERPRINT_MISMATCH' | 'ACCEPTANCE_MISMATCH'

export type TrustedInterpretedAtom = Readonly<{
  atomId: string
  key: string
  value: TruthAtomValue
  valueType: TruthAtomValueType
  transformable: boolean
  provenance: Readonly<{ startOffset: number; endOffset: number }>
  sourceTruthSeedId: string
  trustOrigin: 'AUTO_ACCEPTED' | 'PLAYER_CONFIRMED'
  confirmationPolicyVersion: string
  fingerprint: string
}>

export type TruthAtomConfirmation = Readonly<{
  atomId: string
  outcome: TruthAtomConfirmationOutcome
  reason: TruthSeedConfirmationReason
  trustedAtom: TrustedInterpretedAtom | null
}>

export type TruthSeedConfirmationResult = Readonly<{
  status: TruthSeedConfirmationStatus
  truthSeedId: string
  gameId: string
  playerId: string
  proposalId: string
  atoms: readonly TruthAtomConfirmation[]
  trustedAtoms: readonly TrustedInterpretedAtom[]
  fingerprint: string
}>

export type TruthSeedConfirmationInput = Readonly<{
  truthSeed: TruthSeed
  proposal: TruthSeedInterpretationProposal
  acceptance: TruthSeedInterpretationAcceptance
  sourceContentFingerprint: string
  confirmingPlayerId: string
  decisions?: Readonly<Record<string, TruthSeedPlayerDecision>>
}>

function freezeTrusted(atom: TrustedInterpretedAtom): TrustedInterpretedAtom { return Object.freeze({ ...atom, provenance: Object.freeze({ ...atom.provenance }) }) }
function freezeResult(result: TruthSeedConfirmationResult): TruthSeedConfirmationResult { return Object.freeze({ ...result, atoms: Object.freeze(result.atoms.map((atom) => Object.freeze({ ...atom, trustedAtom: atom.trustedAtom ? freezeTrusted(atom.trustedAtom) : null }))), trustedAtoms: Object.freeze(result.trustedAtoms.map(freezeTrusted)) }) }
function stable(value: unknown): string { return JSON.stringify(value) }

function trustedAtom(seed: TruthSeed, proposal: TruthSeedInterpretationProposal, acceptance: TruthAtomAcceptance, origin: TrustedInterpretedAtom['trustOrigin']): TrustedInterpretedAtom {
  const atom = proposal.proposedTruthAtoms.find((candidate) => candidate.atomId === acceptance.atomId) as TruthSeedInterpretationProposal['proposedTruthAtoms'][number]
  const data = { atomId: atom.atomId, key: atom.key, value: atom.value, valueType: atom.valueType, transformable: atom.transformable, provenance: acceptance.provenance as { startOffset: number; endOffset: number }, sourceTruthSeedId: seed.id, trustOrigin: origin, confirmationPolicyVersion: TRUTH_SEED_CONFIRMATION_POLICY_VERSION }
  return { ...data, fingerprint: `trusted-truth-atom:${stable(data)}` }
}

function invalidReason(input: TruthSeedConfirmationInput): TruthSeedConfirmationReason | null {
  if (input.confirmingPlayerId !== input.truthSeed.playerId || input.acceptance.playerId !== input.truthSeed.playerId) return 'OWNERSHIP_MISMATCH'
  if (input.proposal.gameId !== input.truthSeed.gameId || input.acceptance.gameId !== input.truthSeed.gameId) return 'GAME_MISMATCH'
  if (input.proposal.truthSeedId !== input.truthSeed.id || input.acceptance.truthSeedId !== input.truthSeed.id) return 'TRUTH_SEED_MISMATCH'
  if (input.acceptance.proposalId !== input.proposal.fingerprint) return 'PROPOSAL_MISMATCH'
  if (input.proposal.sourceContentFingerprint !== input.sourceContentFingerprint) return 'SOURCE_FINGERPRINT_MISMATCH'
  return null
}

/** Resolves explicit Player confirmation without changing safety or upstream proposal state. */
export function resolveTruthSeedConfirmation(input: TruthSeedConfirmationInput): TruthSeedConfirmationResult {
  const globalReason = invalidReason(input)
  const proposed = input.proposal?.proposedTruthAtoms ?? []
  const acceptanceById = new Map(input.acceptance?.atoms.map((atom) => [atom.atomId, atom]) ?? [])
  const atomResults: TruthAtomConfirmation[] = proposed.map((atom) => {
    const acceptance = acceptanceById.get(atom.atomId)
    if (globalReason || !acceptance || acceptance.proposalId !== input.proposal.fingerprint || acceptance.truthSeedId !== input.truthSeed.id) return { atomId: atom.atomId, outcome: 'NOT_ELIGIBLE_FOR_CONFIRMATION', reason: globalReason ?? 'ACCEPTANCE_MISMATCH', trustedAtom: null }
    if (acceptance.decision === 'AUTO_ACCEPTABLE') return { atomId: atom.atomId, outcome: 'AUTO_ACCEPTED', reason: 'AUTO_ACCEPTED', trustedAtom: freezeTrusted(trustedAtom(input.truthSeed, input.proposal, acceptance, 'AUTO_ACCEPTED')) }
    if (acceptance.decision === 'REJECTED') return { atomId: atom.atomId, outcome: 'NOT_ELIGIBLE_FOR_CONFIRMATION', reason: 'NOT_ELIGIBLE_FOR_CONFIRMATION', trustedAtom: null }
    const decision = input.decisions?.[atom.atomId]
    if (decision === 'CONFIRMED') return { atomId: atom.atomId, outcome: 'PLAYER_CONFIRMED', reason: 'PLAYER_CONFIRMED', trustedAtom: freezeTrusted(trustedAtom(input.truthSeed, input.proposal, acceptance, 'PLAYER_CONFIRMED')) }
    if (decision === 'REJECTED_BY_PLAYER') return { atomId: atom.atomId, outcome: 'PLAYER_REJECTED', reason: 'PLAYER_REJECTED', trustedAtom: null }
    return { atomId: atom.atomId, outcome: 'NOT_ELIGIBLE_FOR_CONFIRMATION', reason: 'CONFIRMATION_PENDING', trustedAtom: null }
  })
  const trustedAtoms = atomResults.flatMap((result) => result.trustedAtom ? [result.trustedAtom] : [])
  const status: TruthSeedConfirmationStatus = trustedAtoms.length === 0 ? 'NO_TRUSTED_ATOMS' : atomResults.some((result) => result.reason === 'CONFIRMATION_PENDING') ? 'PARTIALLY_CONFIRMED' : 'TRUTH_ATOMS_READY'
  return freezeResult({ status, truthSeedId: input.truthSeed.id, gameId: input.truthSeed.gameId, playerId: input.truthSeed.playerId, proposalId: input.proposal.fingerprint, atoms: atomResults, trustedAtoms, fingerprint: `truth-seed-confirmation:${stable({ policy: TRUTH_SEED_CONFIRMATION_POLICY_VERSION, seed: input.truthSeed.id, game: input.truthSeed.gameId, player: input.truthSeed.playerId, proposal: input.proposal.fingerprint, atoms: atomResults.map((atom) => ({ atomId: atom.atomId, outcome: atom.outcome, reason: atom.reason, trusted: atom.trustedAtom?.fingerprint ?? null })) })}` })
}

