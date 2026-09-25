import { describe, expect, it } from 'vitest'
import { recordPrivateSuspicion, type RecordPrivateSuspicionInput } from './brain.suspicion-diary'

const players = [
  { gameId: 'g1', playerId: 'p1', active: true },
  { gameId: 'g1', playerId: 'p2', active: true },
  { gameId: 'g1', playerId: 'p3', active: true },
]
const base: RecordPrivateSuspicionInput = { gameId: 'g1', phase: 'INVESTIGATION', players, playerId: 'p1', suspectPlayerId: 'p2' }
const record = (input: RecordPrivateSuspicionInput = base) => {
  const result = recordPrivateSuspicion(input)
  if (!result.valid) throw new Error(result.violations.join(','))
  return result.diary
}

describe('private Suspicion Diary v0.45', () => {
  it('records private belief, current suspicion, safe action and immutable history', () => {
    const diary = record()
    expect(diary).toMatchObject({ gameId: 'g1', playerId: 'p1', activeSuspicion: { suspectPlayerId: 'p2', phase: 'INVESTIGATION' }, history: [], privateAction: 'SEEK_DISCONFIRMING_EVIDENCE', immutable: true })
    expect(Object.isFrozen(diary)).toBe(true)
    expect(Object.isFrozen(diary.activeSuspicion)).toBe(true)
  })

  it('preserves history across phases and same-phase updates while exposing one current entry', () => {
    const first = record()
    const second = record({ ...base, phase: 'DOUBT', suspectPlayerId: 'p3', existingDiary: first })
    const third = record({ ...base, suspectPlayerId: 'p3', existingDiary: second })
    expect(second.history.map((entry) => entry.suspectPlayerId)).toEqual(['p2'])
    expect(third.history.map((entry) => entry.suspectPlayerId)).toEqual(['p2', 'p3'])
    expect(third.history.map((entry) => entry.sequence)).toEqual([1, 2])
    expect(third.activeSuspicion).toMatchObject({ phase: 'INVESTIGATION', suspectPlayerId: 'p3', sequence: 3 })
    expect(third.history).toHaveLength(2)
  })

  it.each([
    ['wrong-game player', { ...base, players: [...players, { gameId: 'g2', playerId: 'p4', active: true }], suspectPlayerId: 'p4' }, 'SUSPECT_NOT_IN_GAME'],
    ['unknown suspect', { ...base, suspectPlayerId: 'missing' }, 'SUSPECT_NOT_IN_GAME'],
    ['self suspicion', { ...base, suspectPlayerId: 'p1' }, 'SELF_SUSPICION_FORBIDDEN'],
    ['invalid phase', { ...base, phase: 'VOTING' as never }, 'PHASE_NOT_ALLOWED'],
    ['inactive suspect', { ...base, players: [players[0], { ...players[1], active: false }] }, 'SUSPECT_NOT_IN_GAME'],
    ['inactive actor', { ...base, players: [{ ...players[0], active: false }, players[1]] }, 'PLAYER_INACTIVE'],
    ['invalid game roster', { ...base, players: [players[0], { ...players[1], gameId: 'g2' }] }, 'GAME_INVALID'],
  ])('rejects %s', (_label, input, violation) => {
    expect(recordPrivateSuspicion(input as RecordPrivateSuspicionInput)).toMatchObject({ valid: false, violations: expect.arrayContaining([violation]) })
  })

  it('allows no evidence and accepts only authorized same-game Player fragment references', () => {
    expect(record()).toMatchObject({ gameId: 'g1' })
    const refs = [{ fragmentId: 'f1', gameId: 'g1', playerId: 'p1' }]
    expect(record({ ...base, evidenceRefs: ['f1'], authorizedEvidenceRefs: refs }).activeSuspicion.evidenceRefs).toEqual(['f1'])
    expect(recordPrivateSuspicion({ ...base, evidenceRefs: ['missing'], authorizedEvidenceRefs: refs })).toMatchObject({ valid: false, violations: ['EVIDENCE_REF_UNKNOWN'] })
    expect(recordPrivateSuspicion({ ...base, evidenceRefs: ['f1'], authorizedEvidenceRefs: [{ ...refs[0], gameId: 'g2' }] })).toMatchObject({ valid: false, violations: ['EVIDENCE_GAME_MISMATCH'] })
    expect(recordPrivateSuspicion({ ...base, evidenceRefs: ['f1'], authorizedEvidenceRefs: [{ ...refs[0], playerId: 'p2' }] })).toMatchObject({ valid: false, violations: ['EVIDENCE_NOT_AUTHORIZED_FOR_PLAYER'] })
  })

  it('produces identical non-confirming action for any suspected Player and never exposes aggregate signals', () => {
    const actualLiarGuess = record(base)
    const innocentGuess = record({ ...base, suspectPlayerId: 'p3' })
    expect(actualLiarGuess.privateAction).toBe(innocentGuess.privateAction)
    expect(actualLiarGuess.privateAction).toBe('SEEK_DISCONFIRMING_EVIDENCE')
    for (const diary of [actualLiarGuess, innocentGuess]) {
      const output = JSON.stringify(diary)
      expect(output).not.toMatch(/correct|incorrect|liar|innocent|majority|ranking|percentage|most suspected|count/i)
    }
  })

  it('is deterministic with a stable fingerprint and does not leak story/provider content', () => {
    const input = { ...base, evidenceRefs: ['f2', 'f1'], authorizedEvidenceRefs: [
      { fragmentId: 'f1', gameId: 'g1', playerId: 'p1' }, { fragmentId: 'f2', gameId: 'g1', playerId: 'p1' },
    ] }
    const first = record(input)
    const second = record(input)
    expect(first).toEqual(second)
    expect(first.fingerprint).toBe(second.fingerprint)
    expect(first.activeSuspicion.evidenceRefs).toEqual(['f1', 'f2'])
    expect(JSON.stringify(first)).not.toMatch(/raw story|TruthSeed|provider response|sensitive narrative/i)
  })

  it('rejects altered prior history and does not mutate the supplied snapshot', () => {
    const prior = record()
    const before = JSON.stringify(prior)
    const next = record({ ...base, phase: 'DOUBT', existingDiary: prior })
    expect(JSON.stringify(prior)).toBe(before)
    expect(next.history).toHaveLength(1)
    const tampered = { ...prior, activeSuspicion: { ...prior.activeSuspicion, suspectPlayerId: 'p3' } }
    expect(recordPrivateSuspicion({ ...base, existingDiary: tampered })).toMatchObject({ valid: false, violations: ['EXISTING_DIARY_INVALID'] })
  })
})
