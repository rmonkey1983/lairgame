import type { GamePhase } from './brain.types'

export const SUSPICION_DIARY_POLICY_VERSION = 'private-suspicion-diary-v0.45'

export type SuspicionReasonCode = 'EVIDENCE_CONFLICT' | 'UNVERIFIED_CLAIM' | 'OPPORTUNITY' | 'OTHER_STRUCTURED'
export type PrivateInvestigativeAction = 'SEEK_DISCONFIRMING_EVIDENCE' | 'COMPARE_WITH_ANOTHER_TABLE' | 'REVIEW_EXISTING_EVIDENCE' | 'HOLD_HYPOTHESIS'

export type SuspicionDiaryEntry = Readonly<{
  gameId: string
  playerId: string
  phase: GamePhase
  suspectPlayerId: string
  reasonCode?: SuspicionReasonCode
  evidenceRefs: readonly string[]
  sequence: number
  fingerprint: string
}>

export type SuspicionDiaryState = Readonly<{
  gameId: string
  playerId: string
  activeSuspicion: SuspicionDiaryEntry
  history: readonly SuspicionDiaryEntry[]
  privateAction: PrivateInvestigativeAction
  policyVersion: typeof SUSPICION_DIARY_POLICY_VERSION
  fingerprint: string
  immutable: true
}>

export type SuspicionDiaryPlayer = Readonly<{ playerId: string; gameId: string; active: boolean }>
export type AuthorizedSuspicionEvidenceRef = Readonly<{ fragmentId: string; gameId: string; playerId: string }>

export type RecordPrivateSuspicionInput = Readonly<{
  gameId: string
  phase: GamePhase
  players: readonly SuspicionDiaryPlayer[]
  playerId: string
  suspectPlayerId: string
  reasonCode?: SuspicionReasonCode
  evidenceRefs?: readonly string[]
  authorizedEvidenceRefs?: readonly AuthorizedSuspicionEvidenceRef[]
  existingDiary?: SuspicionDiaryState
}>

export type SuspicionDiaryViolation =
  | 'GAME_ID_REQUIRED' | 'GAME_INVALID' | 'PLAYER_NOT_IN_GAME' | 'SUSPECT_NOT_IN_GAME' | 'PLAYER_INACTIVE'
  | 'SELF_SUSPICION_FORBIDDEN' | 'PHASE_NOT_ALLOWED' | 'REASON_CODE_INVALID' | 'EVIDENCE_REF_UNKNOWN'
  | 'EVIDENCE_GAME_MISMATCH' | 'EVIDENCE_NOT_AUTHORIZED_FOR_PLAYER' | 'EXISTING_DIARY_INVALID'

export type SuspicionDiaryResult = Readonly<{ valid: true; diary: SuspicionDiaryState }>
  | Readonly<{ valid: false; violations: readonly SuspicionDiaryViolation[] }>

const allowedPhases: readonly GamePhase[] = ['INVESTIGATION', 'DOUBT', 'FINAL_THEORY']
const reasonCodes: readonly SuspicionReasonCode[] = ['EVIDENCE_CONFLICT', 'UNVERIFIED_CLAIM', 'OPPORTUNITY', 'OTHER_STRUCTURED']
const stable = (value: unknown): string => JSON.stringify(value)

function digest(value: unknown): string {
  const source = stable(value)
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}

function entryIdentity(entry: Omit<SuspicionDiaryEntry, 'fingerprint'>) { return entry }

function freezeEntry(entry: SuspicionDiaryEntry): SuspicionDiaryEntry {
  return Object.freeze({ ...entry, evidenceRefs: Object.freeze([...entry.evidenceRefs]) })
}

function canonicalEntry(entry: SuspicionDiaryEntry): boolean {
  const { fingerprint: actualFingerprint, ...identity } = entry
  return actualFingerprint === `suspicion-entry:${digest(entryIdentity(identity))}`
    && Number.isSafeInteger(entry.sequence) && entry.sequence > 0 && Array.isArray(entry.evidenceRefs)
}

function canonicalDiary(diary: SuspicionDiaryState, gameId: string, playerId: string): boolean {
  if (!diary || diary.immutable !== true || diary.gameId !== gameId || diary.playerId !== playerId
    || diary.policyVersion !== SUSPICION_DIARY_POLICY_VERSION || diary.privateAction !== 'SEEK_DISCONFIRMING_EVIDENCE'
    || !Array.isArray(diary.history) || !canonicalEntry(diary.activeSuspicion)
    || diary.activeSuspicion.gameId !== gameId || diary.activeSuspicion.playerId !== playerId
    || !diary.history.every((entry) => canonicalEntry(entry) && entry.gameId === gameId && entry.playerId === playerId)
    || new Set([...diary.history, diary.activeSuspicion].map((entry) => entry.sequence)).size !== diary.history.length + 1) return false
  const { fingerprint, ...identity } = diary
  return fingerprint === `suspicion-diary:${digest(identity)}`
}

/** Validates a diary snapshot before it is consumed by an internal aggregate. */
export function isCanonicalSuspicionDiary(diary: SuspicionDiaryState, gameId: string, playerId: string): boolean {
  return canonicalDiary(diary, gameId, playerId)
}

function makeEntry(input: { gameId: string; playerId: string; phase: GamePhase; suspectPlayerId: string; reasonCode?: SuspicionReasonCode; evidenceRefs: readonly string[]; sequence: number }): SuspicionDiaryEntry {
  const identity = { ...input, evidenceRefs: [...input.evidenceRefs].sort() }
  return freezeEntry({ ...identity, fingerprint: `suspicion-entry:${digest(entryIdentity(identity))}` })
}

function makeDiary(gameId: string, playerId: string, activeSuspicion: SuspicionDiaryEntry, history: readonly SuspicionDiaryEntry[]): SuspicionDiaryState {
  const identity = { gameId, playerId, activeSuspicion, history: [...history], privateAction: 'SEEK_DISCONFIRMING_EVIDENCE' as const,
    policyVersion: SUSPICION_DIARY_POLICY_VERSION as typeof SUSPICION_DIARY_POLICY_VERSION, immutable: true as const }
  return Object.freeze({ ...identity, history: Object.freeze([...history]), fingerprint: `suspicion-diary:${digest(identity)}` })
}

/** Records private belief. The response is deliberately invariant to suspect identity and hidden correctness. */
export function recordPrivateSuspicion(input: RecordPrivateSuspicionInput): SuspicionDiaryResult {
  const violations: SuspicionDiaryViolation[] = []
  const { gameId, playerId, suspectPlayerId, phase } = input
  if (typeof gameId !== 'string' || !gameId.trim()) violations.push('GAME_ID_REQUIRED')
  if (!Array.isArray(input.players) || input.players.length < 2 || input.players.some((player) => player.gameId !== gameId || !player.playerId)) violations.push('GAME_INVALID')
  const player = input.players?.find((candidate) => candidate.playerId === playerId)
  const suspect = input.players?.find((candidate) => candidate.playerId === suspectPlayerId)
  if (!player || player.gameId !== gameId) violations.push('PLAYER_NOT_IN_GAME')
  else if (!player.active) violations.push('PLAYER_INACTIVE')
  if (!suspect || suspect.gameId !== gameId || !suspect.active) violations.push('SUSPECT_NOT_IN_GAME')
  if (playerId === suspectPlayerId) violations.push('SELF_SUSPICION_FORBIDDEN')
  if (!allowedPhases.includes(phase)) violations.push('PHASE_NOT_ALLOWED')
  if (input.reasonCode !== undefined && !reasonCodes.includes(input.reasonCode)) violations.push('REASON_CODE_INVALID')

  const refs = input.evidenceRefs ?? []
  const authorized = input.authorizedEvidenceRefs ?? []
  if (!Array.isArray(refs) || new Set(refs).size !== refs.length) violations.push('EVIDENCE_REF_UNKNOWN')
  for (const ref of refs) {
    const evidence = authorized.find((candidate) => candidate.fragmentId === ref)
    if (!evidence) violations.push('EVIDENCE_REF_UNKNOWN')
    else {
      if (evidence.gameId !== gameId) violations.push('EVIDENCE_GAME_MISMATCH')
      if (evidence.playerId !== playerId) violations.push('EVIDENCE_NOT_AUTHORIZED_FOR_PLAYER')
    }
  }

  const old = input.existingDiary
  if (old && !canonicalDiary(old, gameId, playerId)) violations.push('EXISTING_DIARY_INVALID')
  if (violations.length) return Object.freeze({ valid: false, violations: Object.freeze([...new Set(violations)]) })

  const history = old ? [...old.history, old.activeSuspicion] : []
  const sequence = history.reduce((max, entry) => Math.max(max, entry.sequence), 0) + 1
  const entry = makeEntry({ gameId, playerId, phase, suspectPlayerId, ...(input.reasonCode ? { reasonCode: input.reasonCode } : {}), evidenceRefs: refs, sequence })
  return Object.freeze({ valid: true, diary: makeDiary(gameId, playerId, entry, history) })
}
