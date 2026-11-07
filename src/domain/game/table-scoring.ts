export const TABLE_SCORING_V1 = 'table-scoring-v1' as const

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

export type TableScoringAnswer = Readonly<{
  playerId: string
  votedLiarPlayerId: string | null
  identifiedCentralLieId: string | null
  identifiedEvidenceIds: readonly string[]
}>

export type TableScoringInput = Readonly<{
  truth: TableScoringTruth
  tableIds: readonly string[]
  participants: readonly TableScoringParticipant[]
  answers: readonly TableScoringAnswer[]
  weights?: TableScoringWeights
  requiredEvidenceCount?: number
}>

export type TableScoringIndividualScore = Readonly<{
  playerId: string
  tableId: string
  liarIdentification: number
  centralLie: number
  canonicalEvidence: number
  total: number
}>

export type TableScoringTable = Readonly<{
  tableId: string
  eligibleInvestigatorCount: number
  totalPoints: number
  normalizedScore: number | null
  competitive: boolean
}>

export type TableScoringRankingEntry = Readonly<{
  tableId: string
  rank: number
  tieGroup: number
  normalizedScore: number
}>

/** Public-safe result: it contains no roles, truth ids, or private assignments. */
export type TableScoringResult = Readonly<{
  contractVersion: typeof TABLE_SCORING_V1
  weights: TableScoringWeights
  requiredEvidenceCount: number
  individualScores: readonly TableScoringIndividualScore[]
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

function assertInput(input: TableScoringInput, requiredEvidenceCount: number, weights: TableScoringWeights): void {
  const issues: string[] = []
  const tables = input?.tableIds ?? []
  const participants = input?.participants ?? []
  const answers = input?.answers ?? []
  const truth = input?.truth

  if (!truth || !nonEmpty(truth.liarPlayerId) || !nonEmpty(truth.centralLieId)) issues.push('TRUTH_REQUIRED')
  if (!Array.isArray(truth?.canonicalEvidenceIds) || truth.canonicalEvidenceIds.some((id) => !nonEmpty(id)) || new Set(truth?.canonicalEvidenceIds ?? []).size !== (truth?.canonicalEvidenceIds ?? []).length) issues.push('CANONICAL_EVIDENCE_INVALID')
  if (!Number.isInteger(requiredEvidenceCount) || requiredEvidenceCount < 1 || requiredEvidenceCount > (truth?.canonicalEvidenceIds?.length ?? 0)) issues.push('REQUIRED_EVIDENCE_COUNT_INVALID')
  if (!Array.isArray(tables) || tables.length === 0 || tables.some((id) => !nonEmpty(id)) || new Set(tables).size !== tables.length) issues.push('TABLES_INVALID')
  if (!Array.isArray(participants) || participants.length === 0) issues.push('PARTICIPANTS_REQUIRED')

  const tableSet = new Set(tables)
  const playerSet = new Set<string>()
  const roleCounts = new Map<TableScoringRole, number>()
  for (const participant of participants) {
    if (!nonEmpty(participant?.playerId) || playerSet.has(participant.playerId)) issues.push('PARTICIPANT_ID_INVALID')
    playerSet.add(participant?.playerId ?? '')
    if (!nonEmpty(participant?.tableId) || !tableSet.has(participant.tableId)) issues.push('PARTICIPANT_TABLE_INVALID')
    if (!roles.has(participant?.role)) issues.push('PARTICIPANT_ROLE_INVALID')
    if (roles.has(participant?.role)) roleCounts.set(participant.role, (roleCounts.get(participant.role) ?? 0) + 1)
  }
  for (const role of ['liar', 'accomplice', 'scapegoat'] as const) if (roleCounts.get(role) !== 1) issues.push(`ROLE_COUNT_${role.toUpperCase()}_INVALID`)
  if ((truth?.liarPlayerId && participants.find((participant) => participant.playerId === truth.liarPlayerId)?.role !== 'liar')) issues.push('TRUTH_LIAR_MISMATCH')

  const answerSet = new Set<string>()
  for (const answer of answers) {
    if (!nonEmpty(answer?.playerId) || answerSet.has(answer.playerId)) issues.push('ANSWER_ID_INVALID')
    answerSet.add(answer?.playerId ?? '')
    if (!playerSet.has(answer?.playerId)) issues.push('ANSWER_PLAYER_UNKNOWN')
    if (!Array.isArray(answer?.identifiedEvidenceIds) || answer.identifiedEvidenceIds.some((id) => !nonEmpty(id)) || new Set(answer?.identifiedEvidenceIds ?? []).size !== (answer?.identifiedEvidenceIds ?? []).length) issues.push('ANSWER_EVIDENCE_INVALID')
  }

  const weightValues = Object.values(weights)
  if (weightValues.some((value) => !Number.isInteger(value) || value < 0) || weightValues.reduce((sum, value) => sum + value, 0) !== 100) issues.push('WEIGHTS_MUST_SUM_TO_100')
  if (new Set(issues).size > 0) throw new TableScoringValidationError([...new Set(issues)])
}

function roundScore(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function scoreAnswer(answer: TableScoringAnswer | undefined, truth: TableScoringTruth, weights: TableScoringWeights, requiredEvidenceCount: number, participant: TableScoringParticipant): TableScoringIndividualScore {
  const canonicalEvidenceSet = new Set(truth.canonicalEvidenceIds)
  const evidenceMatches = [...new Set(answer?.identifiedEvidenceIds ?? [])].filter((id) => canonicalEvidenceSet.has(id)).length
  const evidenceRatio = Math.min(evidenceMatches, requiredEvidenceCount) / requiredEvidenceCount
  const liarIdentification = answer?.votedLiarPlayerId === truth.liarPlayerId ? weights.liarIdentification : 0
  const centralLie = answer?.identifiedCentralLieId === truth.centralLieId ? weights.centralLie : 0
  const canonicalEvidence = roundScore(weights.canonicalEvidence * evidenceRatio)
  return Object.freeze({ playerId: participant.playerId, tableId: participant.tableId, liarIdentification, centralLie, canonicalEvidence, total: roundScore(liarIdentification + centralLie + canonicalEvidence) })
}

export function calculateTableScores(input: TableScoringInput): TableScoringResult {
  const weights = Object.freeze({ ...DEFAULT_TABLE_SCORING_WEIGHTS, ...(input?.weights ?? {}) })
  const requiredEvidenceCount = input?.requiredEvidenceCount ?? 2
  assertInput(input, requiredEvidenceCount, weights)

  const participants = [...input.participants].sort((a, b) => a.playerId.localeCompare(b.playerId))
  const answers = new Map(input.answers.map((answer) => [answer.playerId, answer]))
  const individualScores = participants
    .filter((participant) => eligibleRoles.has(participant.role))
    .map((participant) => scoreAnswer(answers.get(participant.playerId), input.truth, weights, requiredEvidenceCount, participant))
    .sort((a, b) => a.playerId.localeCompare(b.playerId))

  const tables = [...input.tableIds].sort().map((tableId) => {
    const scores = individualScores.filter((score) => score.tableId === tableId)
    const totalPoints = roundScore(scores.reduce((sum, score) => sum + score.total, 0))
    const eligibleInvestigatorCount = scores.length
    return Object.freeze({ tableId, eligibleInvestigatorCount, totalPoints, normalizedScore: eligibleInvestigatorCount > 0 ? roundScore(totalPoints / eligibleInvestigatorCount) : null, competitive: eligibleInvestigatorCount > 0 })
  })
  const competitiveTables = tables.filter((table) => table.competitive).sort((a, b) => (b.normalizedScore! - a.normalizedScore!) || a.tableId.localeCompare(b.tableId))
  const ranking: TableScoringRankingEntry[] = []
  for (const [index, table] of competitiveTables.entries()) {
    const previous = competitiveTables[index - 1]
    const tied = previous !== undefined && previous.normalizedScore === table.normalizedScore
    const tieGroup = tied ? ranking[index - 1]!.tieGroup : index + 1
    const rank = tied ? ranking[index - 1]!.rank : index + 1
    ranking.push(Object.freeze({ tableId: table.tableId, rank, tieGroup, normalizedScore: table.normalizedScore! }))
  }

  return Object.freeze({ contractVersion: TABLE_SCORING_V1, weights, requiredEvidenceCount, individualScores: Object.freeze(individualScores), tables: Object.freeze(tables), ranking: Object.freeze(ranking) })
}
