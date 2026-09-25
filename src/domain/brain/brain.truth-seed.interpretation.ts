import type { TruthAtom, TruthAtomValue, TruthAtomValueType, TruthSeed } from './brain.truth-seed'
import { createTruthSeedSafetyAssessment, type TruthSeedSafetyAssessmentInput, type TruthSeedSafetySignals } from './brain.truth-seed.safety'

export type TruthSeedInterpretationStatus = 'INTERPRETATION_PROPOSED' | 'INSUFFICIENT_INFORMATION' | 'UNSAFE_OR_AMBIGUOUS'
export const TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION = 'truth-seed-interpreter-v1'

export type TruthSeedInterpretationIssue =
  | 'SOURCE_FINGERPRINT_REQUIRED'
  | 'SOURCE_FINGERPRINT_INVALID'
  | 'TRUTH_SEED_REQUIRED'
  | 'TRUTH_SEED_NOT_SUBMITTED'
  | 'TRUTH_SEED_STORY_REQUIRED'
  | 'TRUTH_SEED_OWNERSHIP_MISMATCH'
  | 'SCHEMA_VERSION_REQUIRED'
  | 'SCHEMA_VERSION_INVALID'
  | 'SAFETY_SIGNALS_INVALID'
  | 'ATOM_REQUIRED_FIELDS'
  | 'ATOM_VALUE_INVALID'
  | 'ATOM_PROVENANCE_REQUIRED'
  | 'ATOM_PROVENANCE_INVALID'
  | 'ATOM_PROVENANCE_OUT_OF_BOUNDS'
  | 'ATOM_PROVENANCE_UNSTRUCTURED'
  | 'ISSUE_CODE_INVALID'

export type TruthAtomProvenance = Readonly<{
  startOffset: number
  endOffset: number
}>

/** A proposed atom is deliberately distinct from the accepted TruthAtom. */
export type ProposedTruthAtom = Readonly<Pick<TruthAtom, 'atomId' | 'key' | 'value' | 'valueType' | 'transformable'> & {
  provenance: TruthAtomProvenance
  uncertain: boolean
}>

export type TruthSeedInterpretationProposal = Readonly<{
  truthSeedId: string
  gameId: string
  playerId: string
  interpretationSchemaVersion: string
  sourceContentFingerprint: string
  proposedSafetySignals: TruthSeedSafetySignals | null
  proposedTruthAtoms: readonly ProposedTruthAtom[]
  status: TruthSeedInterpretationStatus
  issues: readonly string[]
  fingerprint: string
}>

export type TruthSeedInterpretationInput = Readonly<{
  truthSeed: TruthSeed
  gameId: string
  playerId: string
  interpretationSchemaVersion: string
  sourceContentFingerprint: string
  proposedSafetySignals?: TruthSeedSafetyAssessmentInput['signals']
  proposedTruthAtoms: readonly ProposedTruthAtom[]
  status: TruthSeedInterpretationStatus
  issues?: readonly string[]
}>

export type TruthSeedInterpretationResult =
  | Readonly<{ valid: true; proposal: TruthSeedInterpretationProposal }>
  | Readonly<{ valid: false; issues: readonly TruthSeedInterpretationIssue[] }>

export type TruthSeedInterpreter = Readonly<{
  interpret(input: Readonly<{ truthSeed: TruthSeed }>): Promise<TruthSeedInterpretationProposal>
}>

const statuses: readonly TruthSeedInterpretationStatus[] = ['INTERPRETATION_PROPOSED', 'INSUFFICIENT_INFORMATION', 'UNSAFE_OR_AMBIGUOUS']

function nonEmpty(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }

function valueMatchesType(value: TruthAtomValue, valueType: TruthAtomValueType): boolean {
  return valueType === 'STRING' ? typeof value === 'string'
    : valueType === 'NUMBER' ? typeof value === 'number' && Number.isFinite(value)
      : valueType === 'BOOLEAN' ? typeof value === 'boolean'
        : false
}

function validSafetySignals(signals: TruthSeedInterpretationInput['proposedSafetySignals']): TruthSeedSafetySignals | null {
  if (signals === undefined) return null
  const assessment = createTruthSeedSafetyAssessment({ seedId: 'interpretation-proposal', signals })
  return assessment.valid ? assessment.assessment.signals : null
}

function validIssueCodes(issues: readonly string[] | undefined): boolean {
  return (issues ?? []).every((issue) => /^[A-Z][A-Z0-9_]*$/.test(issue))
}

function validAtom(atom: ProposedTruthAtom, storyText: string): TruthSeedInterpretationIssue[] {
  const issues: TruthSeedInterpretationIssue[] = []
  if (!atom || typeof atom !== 'object' || !nonEmpty(atom.atomId) || !nonEmpty(atom.key) || !['STRING', 'NUMBER', 'BOOLEAN'].includes(atom.valueType) || typeof atom.transformable !== 'boolean' || typeof atom.uncertain !== 'boolean') issues.push('ATOM_REQUIRED_FIELDS')
  if (atom && !valueMatchesType(atom.value, atom.valueType)) issues.push('ATOM_VALUE_INVALID')
  const provenance = atom?.provenance
  if (!provenance) issues.push('ATOM_PROVENANCE_REQUIRED')
  else if (!Number.isInteger(provenance.startOffset) || !Number.isInteger(provenance.endOffset) || provenance.startOffset < 0 || provenance.endOffset <= provenance.startOffset) issues.push('ATOM_PROVENANCE_INVALID')
  else if (provenance.endOffset > storyText.length) issues.push('ATOM_PROVENANCE_OUT_OF_BOUNDS')
  return [...new Set(issues)]
}

function immutableProposal(proposal: TruthSeedInterpretationProposal): TruthSeedInterpretationProposal {
  return Object.freeze({
    ...proposal,
    proposedSafetySignals: proposal.proposedSafetySignals ? Object.freeze({ ...proposal.proposedSafetySignals, ...(proposal.proposedSafetySignals.additional ? { additional: Object.freeze({ ...proposal.proposedSafetySignals.additional }) } : {}) }) : null,
    proposedTruthAtoms: Object.freeze(proposal.proposedTruthAtoms.map((atom) => Object.freeze({ ...atom, provenance: Object.freeze({ ...atom.provenance }) }))),
    issues: Object.freeze([...proposal.issues]),
  })
}

/** Validates the interpretation boundary only; it never accepts atoms into the TruthSeed pipeline. */
export function createTruthSeedInterpretationProposal(input: TruthSeedInterpretationInput): TruthSeedInterpretationResult {
  const issues: TruthSeedInterpretationIssue[] = []
  const seed = input?.truthSeed
  if (!seed) issues.push('TRUTH_SEED_REQUIRED')
  if (!nonEmpty(input?.gameId) || !nonEmpty(input?.playerId) || !seed || seed.gameId !== input.gameId || seed.playerId !== input.playerId) issues.push('TRUTH_SEED_OWNERSHIP_MISMATCH')
  if (seed && seed.participation !== 'SUBMITTED') issues.push('TRUTH_SEED_NOT_SUBMITTED')
  if (seed && !nonEmpty(seed.storyText)) issues.push('TRUTH_SEED_STORY_REQUIRED')
  if (!nonEmpty(input?.interpretationSchemaVersion)) issues.push('SCHEMA_VERSION_REQUIRED')
  if (!nonEmpty(input?.sourceContentFingerprint)) issues.push('SOURCE_FINGERPRINT_REQUIRED')
  if (!validIssueCodes(input?.issues)) issues.push('ISSUE_CODE_INVALID')
  const safetySignals = validSafetySignals(input?.proposedSafetySignals)
  if (input?.proposedSafetySignals !== undefined && !safetySignals) issues.push('SAFETY_SIGNALS_INVALID')
  if (!statuses.includes(input?.status)) issues.push('SCHEMA_VERSION_INVALID')
  if (!Array.isArray(input?.proposedTruthAtoms)) issues.push('ATOM_PROVENANCE_UNSTRUCTURED')
  else if (seed?.storyText) for (const atom of input.proposedTruthAtoms) issues.push(...validAtom(atom, seed.storyText))
  if (issues.length > 0) return { valid: false, issues: [...new Set(issues)] }

  const safeIssues = [...new Set(input.issues ?? [])]
  const proposalData: TruthSeedInterpretationProposal = {
    truthSeedId: seed.id,
    gameId: seed.gameId,
    playerId: seed.playerId,
    interpretationSchemaVersion: input.interpretationSchemaVersion.trim(),
    sourceContentFingerprint: input.sourceContentFingerprint.trim(),
    proposedSafetySignals: safetySignals,
    proposedTruthAtoms: input.proposedTruthAtoms.map((atom) => ({ ...atom, atomId: atom.atomId.trim(), key: atom.key.trim(), provenance: { ...atom.provenance } })),
    status: input.status,
    issues: safeIssues,
    fingerprint: `truth-seed-interpretation:${JSON.stringify({ truthSeedId: seed.id, gameId: seed.gameId, playerId: seed.playerId, schema: input.interpretationSchemaVersion.trim(), source: input.sourceContentFingerprint.trim(), safety: safetySignals, atoms: input.proposedTruthAtoms, status: input.status, issues: safeIssues })}`,
  }
  return { valid: true, proposal: immutableProposal(proposalData) }
}

export function serializeTruthSeedInterpretationProposal(proposal: TruthSeedInterpretationProposal): TruthSeedInterpretationProposal {
  return immutableProposal({ ...proposal, proposedSafetySignals: proposal.proposedSafetySignals ? { ...proposal.proposedSafetySignals } : null, proposedTruthAtoms: proposal.proposedTruthAtoms.map((atom) => ({ ...atom, provenance: { ...atom.provenance } })), issues: [...proposal.issues] })
}
