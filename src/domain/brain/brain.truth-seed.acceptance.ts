import type { TruthSeed } from './brain.truth-seed'
import { TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, type ProposedTruthAtom, type TruthSeedInterpretationProposal } from './brain.truth-seed.interpretation'

export type TruthAtomAcceptanceDecision = 'AUTO_ACCEPTABLE' | 'CONFIRMATION_REQUIRED' | 'REJECTED'
export type TruthAtomAcceptanceReason = 'LITERAL_MATCH' | 'SEMANTIC_CONFIRMATION_REQUIRED' | 'ATOM_UNCERTAIN' | 'ATOM_KEY_UNSUPPORTED' | 'ATOM_TYPE_UNSUPPORTED' | 'PROVENANCE_INVALID' | 'VALUE_NOT_GROUNDED' | 'OWNERSHIP_MISMATCH' | 'SOURCE_FINGERPRINT_MISMATCH' | 'INTERPRETATION_VERSION_UNSUPPORTED' | 'PROPOSAL_INVALID'

export type TruthAtomAcceptance = Readonly<{
  proposalId: string
  truthSeedId: string
  atomId: string
  decision: TruthAtomAcceptanceDecision
  reason: TruthAtomAcceptanceReason
  provenance: Readonly<{ startOffset: number; endOffset: number }> | null
}>

export type TruthSeedInterpretationAcceptance = Readonly<{
  proposalId: string
  truthSeedId: string
  gameId: string
  playerId: string
  atoms: readonly TruthAtomAcceptance[]
}>

export type TruthSeedInterpretationAcceptanceInput = Readonly<{
  truthSeed: TruthSeed
  proposal: TruthSeedInterpretationProposal
  sourceContentFingerprint: string
}>

const supportedKeys: Readonly<Record<string, readonly ('STRING' | 'NUMBER' | 'BOOLEAN')[]>> = {
  destination: ['STRING'], place: ['STRING'], season: ['STRING'], age: ['NUMBER'], member: ['BOOLEAN'],
}

function freeze(value: TruthSeedInterpretationAcceptance): TruthSeedInterpretationAcceptance {
  return Object.freeze({ ...value, atoms: Object.freeze(value.atoms.map((atom) => Object.freeze({ ...atom, provenance: atom.provenance ? Object.freeze({ ...atom.provenance }) : null }))) })
}

function literalMatch(atom: ProposedTruthAtom, span: string): boolean {
  if (atom.valueType === 'STRING') return span.trim() === atom.value
  if (atom.valueType === 'NUMBER') return Number(span.trim()) === atom.value
  return span.trim().toLowerCase() === String(atom.value).toLowerCase()
}

function atomResult(proposal: TruthSeedInterpretationProposal, atom: ProposedTruthAtom, seed: TruthSeed): TruthAtomAcceptance {
  const provenance = atom?.provenance ?? null
  const base = { proposalId: proposal.fingerprint, truthSeedId: proposal.truthSeedId, atomId: atom?.atomId ?? '', provenance }
  if (!atom || !provenance || !Number.isInteger(provenance.startOffset) || !Number.isInteger(provenance.endOffset) || provenance.startOffset < 0 || provenance.endOffset <= provenance.startOffset || provenance.endOffset > (seed.storyText?.length ?? 0)) return { ...base, decision: 'REJECTED', reason: 'PROVENANCE_INVALID' }
  const types = supportedKeys[atom.key]
  if (!types) return { ...base, decision: 'REJECTED', reason: 'ATOM_KEY_UNSUPPORTED' }
  if (!types.includes(atom.valueType)) return { ...base, decision: 'REJECTED', reason: 'ATOM_TYPE_UNSUPPORTED' }
  const span = (seed.storyText as string).slice(provenance.startOffset, provenance.endOffset)
  if (span.trim().length === 0) return { ...base, decision: 'REJECTED', reason: 'PROVENANCE_INVALID' }
  if ((atom.valueType === 'NUMBER' || atom.valueType === 'BOOLEAN') && !literalMatch(atom, span)) return { ...base, decision: 'REJECTED', reason: 'VALUE_NOT_GROUNDED' }
  if (atom.uncertain) return { ...base, decision: 'CONFIRMATION_REQUIRED', reason: 'ATOM_UNCERTAIN' }
  if (literalMatch(atom, span)) return { ...base, decision: 'AUTO_ACCEPTABLE', reason: 'LITERAL_MATCH' }
  return { ...base, decision: 'CONFIRMATION_REQUIRED', reason: 'SEMANTIC_CONFIRMATION_REQUIRED' }
}

/** Deterministically evaluates proposals; it never mutates or accepts TruthAtoms. */
export function evaluateTruthSeedInterpretation(input: TruthSeedInterpretationAcceptanceInput): TruthSeedInterpretationAcceptance {
  const seed = input.truthSeed; const proposal = input.proposal
  const proposalId = proposal?.fingerprint ?? ''
  const invalidReason: TruthAtomAcceptanceReason = !proposal || proposal.truthSeedId !== seed?.id || proposal.gameId !== seed?.gameId || proposal.playerId !== seed?.playerId ? 'OWNERSHIP_MISMATCH'
    : proposal.sourceContentFingerprint !== input.sourceContentFingerprint ? 'SOURCE_FINGERPRINT_MISMATCH'
      : proposal.interpretationSchemaVersion !== TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION ? 'INTERPRETATION_VERSION_UNSUPPORTED' : 'PROPOSAL_INVALID'
  const globallyInvalid = invalidReason !== 'PROPOSAL_INVALID'
  const atoms = Array.isArray(proposal?.proposedTruthAtoms) ? proposal.proposedTruthAtoms.map((atom) => globallyInvalid ? { proposalId, truthSeedId: proposal?.truthSeedId ?? '', atomId: atom?.atomId ?? '', decision: 'REJECTED' as const, reason: invalidReason, provenance: atom?.provenance ?? null } : atomResult(proposal, atom, seed)) : []
  return freeze({ proposalId, truthSeedId: proposal?.truthSeedId ?? seed?.id ?? '', gameId: proposal?.gameId ?? seed?.gameId ?? '', playerId: proposal?.playerId ?? seed?.playerId ?? '', atoms })
}

