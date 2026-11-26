import { describe, expect, it } from 'vitest'
import { getSimplifiedMissionKind } from './player.simplified-mission'
import { hasTableTheoryChanged, type TableTheoryEntry } from './player.table-theory'

const entry = (overrides: Partial<TableTheoryEntry>): TableTheoryEntry => ({ id: 'id', gameId: 'game', gameTableId: 'table', tableNumber: 1, checkpoint: 'CHECKPOINT_1', revision: 1, phase: 'discovery', suspectedPlayerId: 'p1', suspectedPlayerName: 'A', confidence: 'LOW', reason: 'motivo', centralLieId: null, centralLieLabel: null, evidenceIds: [], createdAt: 'now', ...overrides })

describe('simplified player adapters', () => {
  it('maps legacy mission types without creating a new mission engine', () => {
    expect(getSimplifiedMissionKind('QUESTION_PLAYER')).toBe('PROMPT')
    expect(getSimplifiedMissionKind('SHARE_INFORMATION')).toBe('INFORMATION')
    expect(getSimplifiedMissionKind('CHANGE_THEORY')).toBe('DOUBT')
  })

  it('detects a meaningful theory change from append-only history', () => {
    expect(hasTableTheoryChanged([entry({ revision: 1 }), entry({ revision: 2, suspectedPlayerId: 'p2', suspectedPlayerName: 'B' })], 'CHECKPOINT_1')).toBe(true)
    expect(hasTableTheoryChanged([entry({ revision: 1 }), entry({ revision: 2 })], 'CHECKPOINT_1')).toBe(false)
  })
})
