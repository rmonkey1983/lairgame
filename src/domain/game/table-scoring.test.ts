import { describe, expect, it } from 'vitest'

import { calculateTableScores, DEFAULT_TABLE_SCORING_WEIGHTS, TABLE_COMPETITION_V1, type TableScoringInput, type TableScoringParticipant, type TableScoringTheory, type TableScoringVote } from './table-scoring'

const truth = Object.freeze({ liarPlayerId: 'liar', centralLieId: 'lie-open', canonicalEvidenceIds: Object.freeze(['evidence-a', 'evidence-b']) })

const participants: readonly TableScoringParticipant[] = Object.freeze([
  { playerId: 'liar', tableId: 'table-a', role: 'liar' },
  { playerId: 'accomplice', tableId: 'table-a', role: 'accomplice' },
  { playerId: 'investigator-a', tableId: 'table-a', role: 'investigator' },
  { playerId: 'investigator-a2', tableId: 'table-a', role: 'investigator' },
  { playerId: 'scapegoat', tableId: 'table-b', role: 'scapegoat' },
  { playerId: 'investigator-b', tableId: 'table-b', role: 'investigator' },
  { playerId: 'investigator-c', tableId: 'table-c', role: 'investigator' },
])

const vote = (playerId: string, votedLiarPlayerId: string | null = 'liar'): TableScoringVote => ({ playerId, votedLiarPlayerId })
const theory = (tableId: string, overrides: Partial<Omit<TableScoringTheory, 'tableId'>> = {}): TableScoringTheory => ({ tableId, centralLieId: 'lie-open', evidenceIds: ['evidence-a', 'evidence-b'], ...overrides })
const allVotes = ['investigator-a', 'investigator-a2', 'scapegoat', 'investigator-b', 'investigator-c'].map((id) => vote(id))
const allTheories = ['table-a', 'table-b', 'table-c'].map((id) => theory(id))

const input = (overrides: Partial<TableScoringInput> = {}): TableScoringInput => ({
  truth,
  tableIds: ['table-a', 'table-b', 'table-c'],
  participants,
  votes: allVotes,
  tableTheories: allTheories,
  ...overrides,
})

const table = (result: ReturnType<typeof calculateTableScores>, tableId: string) => result.tables.find((entry) => entry.tableId === tableId)

describe('table competition v1', () => {
  it('awards 100 to a table with every vote right and a complete Table Theory #2', () => {
    const result = calculateTableScores(input())

    expect(result.contractVersion).toBe(TABLE_COMPETITION_V1)
    expect(result.tables.every((entry) => entry.score === 100)).toBe(true)
  })

  it('matches the Game Design example: 2 of 4 votes, right lie, two valid proofs = 65', () => {
    const four: TableScoringParticipant[] = [
      { playerId: 'liar', tableId: 'A', role: 'liar' }, { playerId: 'accomplice', tableId: 'A', role: 'accomplice' }, { playerId: 'scapegoat', tableId: 'B', role: 'scapegoat' },
      ...['a1', 'a2', 'a3', 'a4'].map((playerId) => ({ playerId, tableId: 'A', role: 'investigator' as const })),
    ]
    const result = calculateTableScores({ truth, tableIds: ['A', 'B'], participants: four, votes: [vote('a1'), vote('a2'), vote('a3', 'a4'), vote('a4', 'a1')], tableTheories: [theory('A')] })

    expect(table(result, 'A')).toMatchObject({ eligibleInvestigatorCount: 4, correctVotes: 2, accuracy: 35, theory: 20, evidence: 10, score: 65 })
  })

  it('takes the central lie and the evidence from the table theory, not from individual answers', () => {
    const result = calculateTableScores(input({ tableTheories: [theory('table-a', { centralLieId: 'lie-wrong', evidenceIds: ['evidence-a'] })] }))

    expect(table(result, 'table-a')).toMatchObject({ accuracy: 70, theory: 0, evidence: 5, score: 75 })
    expect(table(result, 'table-b')).toMatchObject({ theory: 0, evidence: 0, score: 70 })
  })

  it('awards evidence only for distinct canonical pieces, at most two', () => {
    const result = calculateTableScores(input({ tableTheories: [theory('table-a', { evidenceIds: ['not-canonical', 'evidence-b'] })] }))

    expect(table(result, 'table-a')?.evidence).toBe(5)
    expect(() => calculateTableScores(input({ tableTheories: [theory('table-a', { evidenceIds: ['evidence-a', 'evidence-a'] })] }))).toThrow('THEORY_EVIDENCE_INVALID')
    expect(() => calculateTableScores(input({ tableTheories: [theory('table-a', { evidenceIds: ['evidence-a', 'evidence-b', 'x'] })] }))).toThrow('THEORY_EVIDENCE_INVALID')
  })

  it('excludes liar and accomplice votes and counts the scapegoat as an investigator', () => {
    const result = calculateTableScores(input({ votes: [vote('liar', 'investigator-a'), vote('accomplice'), vote('investigator-a'), vote('scapegoat')] }))

    expect(table(result, 'table-a')).toMatchObject({ eligibleInvestigatorCount: 2, correctVotes: 1, accuracy: 35 })
    expect(table(result, 'table-b')).toMatchObject({ eligibleInvestigatorCount: 2, correctVotes: 1, accuracy: 35 })
  })

  it('counts a missing vote as zero without shrinking the denominator', () => {
    const result = calculateTableScores(input({ votes: [vote('investigator-a')] }))

    expect(table(result, 'table-a')).toMatchObject({ eligibleInvestigatorCount: 2, correctVotes: 1, accuracy: 35 })
  })

  it('marks a table without eligible investigators as non-competitive', () => {
    const result = calculateTableScores(input({ tableIds: ['table-a', 'table-b', 'table-c', 'table-empty'] }))

    expect(table(result, 'table-empty')).toMatchObject({ eligibleInvestigatorCount: 0, score: null, competitive: false })
    expect(result.ranking.some((entry) => entry.tableId === 'table-empty')).toBe(false)
  })

  it('shares ranks on equal scores (1, 1, 3) without using speed or confidence', () => {
    const result = calculateTableScores(input({ tableTheories: [theory('table-a'), theory('table-b'), theory('table-c', { centralLieId: null })] }))

    expect(result.ranking).toEqual([
      { tableId: 'table-a', rank: 1, score: 100 },
      { tableId: 'table-b', rank: 1, score: 100 },
      { tableId: 'table-c', rank: 3, score: 80 },
    ])
  })

  it('rejects self-votes and structurally unsafe input', () => {
    expect(() => calculateTableScores(input({ votes: [vote('investigator-a', 'investigator-a')] }))).toThrow('SELF_VOTE_NOT_ALLOWED')
    expect(() => calculateTableScores(input({ truth: { ...truth, liarPlayerId: '' } }))).toThrow('TRUTH_REQUIRED')
    expect(() => calculateTableScores(input({ participants: [{ playerId: 'only', tableId: 'table-a', role: 'investigator' }] }))).toThrow('ROLE_COUNT_LIAR_INVALID')
    expect(() => calculateTableScores(input({ votes: [vote('unknown')] }))).toThrow('VOTE_PLAYER_UNKNOWN')
    expect(() => calculateTableScores(input({ tableTheories: [theory('table-x')] }))).toThrow('THEORY_TABLE_INVALID')
  })

  it('is independent of input order and does not mutate caller-owned arrays', () => {
    const votes = [vote('investigator-c'), vote('investigator-a', 'scapegoat'), vote('investigator-b')]
    const snapshot = structuredClone(votes)
    const first = calculateTableScores(input({ votes }))
    const reversed = calculateTableScores(input({ votes: [...votes].reverse(), participants: [...participants].reverse(), tableIds: ['table-c', 'table-a', 'table-b'], tableTheories: [...allTheories].reverse() }))

    expect(votes).toEqual(snapshot)
    expect(reversed).toEqual(first)
  })

  it('simulates five tables and thirty participants without headcount advantage', () => {
    const simulated: TableScoringParticipant[] = []
    for (let index = 0; index < 30; index += 1) {
      const role = index === 0 ? 'liar' : index === 1 ? 'accomplice' : index === 6 ? 'scapegoat' : 'investigator'
      simulated.push({ playerId: `player-${String(index + 1).padStart(2, '0')}`, tableId: `table-${Math.floor(index / 6) + 1}`, role })
    }
    const tableIds = ['table-1', 'table-2', 'table-3', 'table-4', 'table-5']
    const result = calculateTableScores({
      truth: { liarPlayerId: 'player-01', centralLieId: 'lie-open', canonicalEvidenceIds: ['evidence-a', 'evidence-b'] },
      tableIds,
      participants: simulated,
      votes: simulated.filter((participant) => participant.role === 'investigator' || participant.role === 'scapegoat').map((participant) => vote(participant.playerId, 'player-01')),
      tableTheories: tableIds.map((id) => theory(id)),
    })

    expect(result.tables.every((entry) => entry.competitive && entry.score === 100)).toBe(true)
    expect(table(result, 'table-1')?.eligibleInvestigatorCount).toBe(4)
    expect(table(result, 'table-2')?.eligibleInvestigatorCount).toBe(6)
  })

  it('keeps the configured weights bounded to a 100 point maximum', () => {
    expect(calculateTableScores(input({ weights: DEFAULT_TABLE_SCORING_WEIGHTS })).weights).toEqual(DEFAULT_TABLE_SCORING_WEIGHTS)
    expect(() => calculateTableScores(input({ weights: { liarIdentification: 80, centralLie: 20, canonicalEvidence: 10 } }))).toThrow('WEIGHTS_MUST_SUM_TO_100')
  })
})
