import { describe, expect, it } from 'vitest'

import { calculateTableScores, DEFAULT_TABLE_SCORING_WEIGHTS, type TableScoringAnswer, type TableScoringInput, type TableScoringParticipant } from './table-scoring'

const truth = Object.freeze({ liarPlayerId: 'liar', centralLieId: 'lie-open', canonicalEvidenceIds: Object.freeze(['evidence-a', 'evidence-b']) })

const participants: readonly TableScoringParticipant[] = Object.freeze([
  { playerId: 'liar', tableId: 'table-a', role: 'liar' },
  { playerId: 'accomplice', tableId: 'table-a', role: 'accomplice' },
  { playerId: 'investigator-a', tableId: 'table-a', role: 'investigator' },
  { playerId: 'scapegoat', tableId: 'table-b', role: 'scapegoat' },
  { playerId: 'investigator-b', tableId: 'table-b', role: 'investigator' },
  { playerId: 'investigator-c', tableId: 'table-c', role: 'investigator' },
])

const answer = (playerId: string, overrides: Partial<Omit<TableScoringAnswer, 'playerId'>> = {}): TableScoringAnswer => ({
  playerId,
  votedLiarPlayerId: 'liar',
  identifiedCentralLieId: 'lie-open',
  identifiedEvidenceIds: ['evidence-a', 'evidence-b'],
  ...overrides,
})

const input = (answers: readonly TableScoringAnswer[], overrides: Partial<TableScoringInput> = {}): TableScoringInput => ({
  truth,
  tableIds: ['table-a', 'table-b', 'table-c'],
  participants,
  answers,
  ...overrides,
})

describe('table scoring v1', () => {
  it('awards 100 points to a completely correct eligible player and normalizes each table', () => {
    const result = calculateTableScores(input([answer('investigator-a'), answer('scapegoat'), answer('investigator-b'), answer('investigator-c')]))

    expect(result.individualScores).toHaveLength(4)
    expect(result.individualScores.every((score) => score.total === 100)).toBe(true)
    expect(result.tables.every((table) => table.normalizedScore === 100)).toBe(true)
    expect(result.ranking.map((entry) => entry.tableId)).toEqual(['table-a', 'table-b', 'table-c'])
  })

  it('scores a missing or incorrect liar identification at zero for that component', () => {
    const result = calculateTableScores(input([answer('investigator-a', { votedLiarPlayerId: 'investigator-b' })]))

    expect(result.individualScores[0]).toMatchObject({ liarIdentification: 0, centralLie: 20, canonicalEvidence: 10, total: 30 })
  })

  it('scores a correct central lie even when the liar is wrong', () => {
    const result = calculateTableScores(input([answer('investigator-a', { votedLiarPlayerId: 'wrong-player' })]))

    expect(result.individualScores[0]).toMatchObject({ liarIdentification: 0, centralLie: 20, total: 30 })
  })

  it('awards evidence points only for distinct canonical evidence', () => {
    const one = calculateTableScores(input([answer('investigator-a', { identifiedEvidenceIds: ['evidence-a'] })]))
    const invalid = calculateTableScores(input([answer('investigator-a', { identifiedEvidenceIds: ['not-canonical', 'evidence-a'] })]))

    expect(one.individualScores[0]).toMatchObject({ canonicalEvidence: 5, total: 95 })
    expect(invalid.individualScores[0]).toMatchObject({ canonicalEvidence: 5, total: 95 })
  })

  it('excludes liar and accomplice, but counts the scapegoat as an eligible investigator', () => {
    const result = calculateTableScores(input([answer('liar'), answer('accomplice'), answer('scapegoat')]))

    expect(result.individualScores.map((score) => score.playerId)).toEqual(['investigator-a', 'investigator-b', 'investigator-c', 'scapegoat'])
    expect(result.tables.find((table) => table.tableId === 'table-a')).toMatchObject({ eligibleInvestigatorCount: 1, normalizedScore: 0, competitive: true })
    expect(result.tables.find((table) => table.tableId === 'table-b')).toMatchObject({ eligibleInvestigatorCount: 2, normalizedScore: 50, competitive: true })
  })

  it('marks an empty eligible table as non-competitive', () => {
    const result = calculateTableScores(input([answer('investigator-a')], { tableIds: ['table-a', 'table-b', 'table-c', 'table-empty'] }))

    expect(result.tables.find((table) => table.tableId === 'table-empty')).toEqual({ tableId: 'table-empty', eligibleInvestigatorCount: 0, totalPoints: 0, normalizedScore: null, competitive: false })
    expect(result.ranking.some((entry) => entry.tableId === 'table-empty')).toBe(false)
  })

  it('treats a missing vote as zero instead of inventing an answer', () => {
    const result = calculateTableScores(input([]))

    expect(result.individualScores.every((score) => score.total === 0)).toBe(true)
    expect(result.tables.find((table) => table.tableId === 'table-a')?.normalizedScore).toBe(0)
  })

  it('rejects incomplete or structurally unsafe input', () => {
    expect(() => calculateTableScores(input([], { truth: { ...truth, liarPlayerId: '' } }))).toThrow('TRUTH_REQUIRED')
    expect(() => calculateTableScores(input([], { participants: [{ playerId: 'only', tableId: 'table-a', role: 'investigator' }] }))).toThrow('ROLE_COUNT_LIAR_INVALID')
    expect(() => calculateTableScores(input([answer('unknown')]))).toThrow('ANSWER_PLAYER_UNKNOWN')
  })

  it('assigns deterministic tied ranks without using response speed', () => {
    const result = calculateTableScores(input([answer('investigator-a'), answer('scapegoat'), answer('investigator-b'), answer('investigator-c')]))

    expect(result.ranking).toEqual([
      { tableId: 'table-a', rank: 1, tieGroup: 1, normalizedScore: 100 },
      { tableId: 'table-b', rank: 1, tieGroup: 1, normalizedScore: 100 },
      { tableId: 'table-c', rank: 1, tieGroup: 1, normalizedScore: 100 },
    ])
  })

  it('is independent of input order and does not mutate caller-owned arrays', () => {
    const ordered = [answer('investigator-c'), answer('investigator-a'), answer('investigator-b')]
    const snapshot = structuredClone(ordered)
    const first = calculateTableScores(input(ordered))
    const reversed = calculateTableScores(input([...ordered].reverse(), { participants: [...participants].reverse(), tableIds: ['table-c', 'table-a', 'table-b'] }))

    expect(ordered).toEqual(snapshot)
    expect(reversed).toEqual(first)
  })

  it('simulates five tables and thirty participants without headcount advantage', () => {
    const simulatedParticipants: TableScoringParticipant[] = []
    for (let index = 0; index < 30; index += 1) {
      const tableId = `table-${Math.floor(index / 6) + 1}`
      const role = index === 0 ? 'liar' : index === 1 ? 'accomplice' : index === 6 ? 'scapegoat' : 'investigator'
      simulatedParticipants.push({ playerId: `player-${String(index + 1).padStart(2, '0')}`, tableId, role })
    }
    const allCorrect = simulatedParticipants.filter((participant) => participant.role === 'investigator' || participant.role === 'scapegoat').map((participant) => answer(participant.playerId, { votedLiarPlayerId: 'player-01' }))
    const result = calculateTableScores({ truth: { liarPlayerId: 'player-01', centralLieId: 'lie-open', canonicalEvidenceIds: ['evidence-a', 'evidence-b'] }, tableIds: ['table-1', 'table-2', 'table-3', 'table-4', 'table-5'], participants: simulatedParticipants, answers: allCorrect })

    expect(result.tables).toHaveLength(5)
    expect(result.tables.every((table) => table.competitive && table.normalizedScore === 100)).toBe(true)
    expect(result.individualScores).toHaveLength(28)
    expect(Math.max(...result.tables.map((table) => table.normalizedScore ?? 0))).toBeLessThanOrEqual(100)
  })

  it('keeps the configured weights bounded to a 100 point maximum', () => {
    const result = calculateTableScores(input([answer('investigator-a')], { weights: DEFAULT_TABLE_SCORING_WEIGHTS }))

    expect(result.weights).toEqual(DEFAULT_TABLE_SCORING_WEIGHTS)
    expect(result.individualScores[0]?.total).toBeLessThanOrEqual(100)
  })
})
