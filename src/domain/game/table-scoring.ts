/**
 * Table competition V1 (Game Design V1.0, section 6.3). Mirrors `private.publish_table_scoring_impl`.
 *
 * TABLE_SCORE = ACCURACY + THEORY + EVIDENCE, at most 100:
 * - ACCURACY: weight x correct investigator votes / eligible investigators of the table
 *   (investigators and the Scapegoat; Liar and Accomplice never count; a missing vote counts zero).
 * - THEORY: full weight when the table's Table Theory #2 names the canonical central lie.
 * - EVIDENCE: weight / maxCitedEvidence for each distinct canonical piece cited in Table Theory #2.
 */
export const TABLE_COMPETITION_V1 = 'table-competition-v1' as const

export type TableScoringRole = 'investigator' | 'liar' | 'accomplice' | 'scapegoat'

export type TableScoringWeights = Readonly<{
  liarIdentification: number
  centralLie: number
  canonicalEvidence: number
}>

export const DEFAULT_TABLE_SCORING_WEIGHTS: TableScoringWeights = Object.freeze({
  liarIdentification: 70,
  centralLie: 20,
  canonicalEvidence: 10,
})

export type TableScoringTruth = Readonly<{
  liarPlayerId: string
  centralLieId: string
  canonicalEvidenceIds: readonly string[]
}>

export type TableScoringParticipant = Readonly<{
  playerId: string
  tableId: string
  role: TableScoringRole
}>

/** The individual final vote: only the suspect counts for the score. */
export type TableScoringVote = Readonly<{
  playerId: string
  votedLiarPlayerId: string | null
}>

/** The latest Table Theory #2 of a table, frozen when the vote locks. */
export type TableScoringTheory = Readonly<{
  tableId: string
  centralLieId: string | null
  evidenceIds: readonly string[]
}>

export type TableScoringInput = Readonly<{
  truth: TableScoringTruth
  tableIds: readonly string[]
  participants: readonly TableScoringParticipant[]
  votes: readonly TableScoringVote[]
  tableTheories: readonly TableScoringTheory[]
  weights?: TableScoringWeights
  maxCitedEvidence?: number
}>

export type TableScoringTable = Readonly<{
  tableId: string
  eligibleInvestigatorCount: number
  correctVotes: number
  accuracy: number
  theory: number
  evidence: number
  score: number | null
  competitive: boolean
}>

export type TableScoringRankingEntry = Readonly<{
  tableId: string
  rank: number
  score: number
}>

/** Public-safe result: it contains no roles, truth ids, or private assignments. */
export type TableScoringResult = Readonly<{
  contractVersion: typeof TABLE_COMPETITION_V1
  weights: TableScoringWeights
  maxCitedEvidence: number
  tables: readonly TableScoringTable[]
  ranking: readonly TableScoringRankingEntry[]
}>

export class TableScoringValidationError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(`TABLE_SCORING_INPUT_INVALID: ${issues.join(',')}`)
    this.name = 'TableScoringValidationError'
    this.issues = Object.freeze([...issues])
  }
}

const eligibleRoles = new Set<TableScoringRole>(['investigator', 'scapegoat'])
const roles = new Set<TableScoringRole>(['investigator', 'liar', 'accomplice', 'scapegoat'])

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function distinct(values: readonly string[]): boolean {
  return new Set(values).size === values.length
}

function assertInput(input: TableScoringInput, maxCitedEvidence: number, weights: TableScoringWeights): void {
  const issues: string[] = []
  const tables = input?.tableIds ?? []
  const participants = input?.participants ?? []
  const votes = input?.votes ?? []
  const theories = input?.tableTheories ?? []
  const truth = input?.truth

  if (!truth || !nonEmpty(truth.liarPlayerId) || !nonEmpty(truth.centralLieId)) issues.push('TRUTH_REQUIRED')
  if (!Array.isArray(truth?.canonicalEvidenceIds) || truth.canonicalEvidenceIds.some((id) => !nonEmpty(id)) || !distinct(truth?.canonicalEvidenceIds ?? [])) issues.push('CANONICAL_EVIDENCE_INVALID')
  if (!Number.isInteger(maxCitedEvidence) || maxCitedEvidence < 1) issues.push('MAX_CITED_EVIDENCE_INVALID')
  if (!Array.isArray(tables) || tables.length === 0 || tables.some((id) => !nonEmpty(id)) || !distinct(tables)) issues.push('TABLES_INVALID')
  if (!Array.isArray(participants) || participants.length === 0) issues.push('PARTICIPANTS_REQUIRED')

  const tableSet = new Set(tables)
  const playerSet = new Set<string>()
  const roleCounts = new Map<TableScoringRole, number>()
  for (const participant of participants) {
    if (!nonEmpty(participant?.playerId) || playerSet.has(participant.playerId)) issues.push('PARTICIPANT_ID_INVALID')
    playerSet.add(participant?.playerId ?? '')
    if (!nonEmpty(participant?.tableId) || !tableSet.has(participant.tableId)) issues.push('PARTICIPANT_TABLE_INVALID')
    if (!roles.has(participant?.role)) issues.push('PARTICIPANT_ROLE_INVALID')
    else roleCounts.set(participant.role, (roleCounts.get(participant.role) ?? 0) + 1)
  }
  for (const role of ['liar', 'accomplice', 'scapegoat'] as const) if (roleCounts.get(role) !== 1) issues.push(`ROLE_COUNT_${role.toUpperCase()}_INVALID`)
  if (truth?.liarPlayerId && participants.find((participant) => participant.playerId === truth.liarPlayerId)?.role !== 'liar') issues.push('TRUTH_LIAR_MISMATCH')

  const voters = new Set<string>()
  for (const vote of votes) {
    if (!nonEmpty(vote?.playerId) || voters.has(vote.playerId)) issues.push('VOTE_ID_INVALID')
    voters.add(vote?.playerId ?? '')
    if (!playerSet.has(vote?.playerId)) issues.push('VOTE_PLAYER_UNKNOWN')
    if (vote?.votedLiarPlayerId === vote?.playerId) issues.push('SELF_VOTE_NOT_ALLOWED')
  }

  const theoryTables = new Set<string>()
  for (const theory of theories) {
    if (!tableSet.has(theory?.tableId) || theoryTables.has(theory.tableId)) issues.push('THEORY_TABLE_INVALID')
    theoryTables.add(theory?.tableId ?? '')
    if (!Array.isArray(theory?.evidenceIds) || theory.evidenceIds.some((id) => !nonEmpty(id)) || !distinct(theory?.evidenceIds ?? []) || (theory?.evidenceIds?.length ?? 0) > maxCitedEvidence) issues.push('THEORY_EVIDENCE_INVALID')
  }

  const weightValues = Object.values(weights)
  if (weightValues.some((value) => !Number.isInteger(value) || value < 0) || weightValues.reduce((sum, value) => sum + value, 0) !== 100) issues.push('WEIGHTS_MUST_SUM_TO_100')
  if (issues.length > 0) throw new TableScoringValidationError([...new Set(issues)])
}

function roundScore(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function calculateTableScores(input: TableScoringInput): TableScoringResult {
  const weights = Object.freeze({ ...DEFAULT_TABLE_SCORING_WEIGHTS, ...(input?.weights ?? {}) })
  const maxCitedEvidence = input?.maxCitedEvidence ?? 2
  assertInput(input, maxCitedEvidence, weights)

  const votes = new Map(input.votes.map((vote) => [vote.playerId, vote.votedLiarPlayerId]))
  const theories = new Map(input.tableTheories.map((theory) => [theory.tableId, theory]))
  const canonicalEvidence = new Set(input.truth.canonicalEvidenceIds)

  const tables = [...input.tableIds].sort().map((tableId): TableScoringTable => {
    const eligible = input.participants.filter((participant) => participant.tableId === tableId && eligibleRoles.has(participant.role))
    const correctVotes = eligible.filter((participant) => votes.get(participant.playerId) === input.truth.liarPlayerId).length
    const accuracy = eligible.length > 0 ? roundScore(weights.liarIdentification * correctVotes / eligible.length) : 0
    const theory = theories.get(tableId)
    const theoryPoints = theory?.centralLieId === input.truth.centralLieId ? weights.centralLie : 0
    const citedCanonical = new Set((theory?.evidenceIds ?? []).filter((id) => canonicalEvidence.has(id))).size
    const evidencePoints = roundScore(weights.canonicalEvidence * Math.min(citedCanonical, maxCitedEvidence) / maxCitedEvidence)
    const competitive = eligible.length > 0
    return Object.freeze({ tableId, eligibleInvestigatorCount: eligible.length, correctVotes, accuracy, theory: theoryPoints, evidence: evidencePoints, score: competitive ? roundScore(accuracy + theoryPoints + evidencePoints) : null, competitive })
  })

  // Equal scores share the rank (1, 1, 3): no tie-break on speed, confidence or seating.
  const competitiveTables = tables.filter((table) => table.score !== null).sort((a, b) => (b.score! - a.score!) || a.tableId.localeCompare(b.tableId))
  const ranking = competitiveTables.map((table) => Object.freeze({ tableId: table.tableId, rank: 1 + competitiveTables.filter((other) => other.score! > table.score!).length, score: table.score! }))

  return Object.freeze({ contractVersion: TABLE_COMPETITION_V1, weights, maxCitedEvidence, tables: Object.freeze(tables), ranking: Object.freeze(ranking) })
}
