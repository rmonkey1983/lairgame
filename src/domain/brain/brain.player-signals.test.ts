import { describe, expect, it } from 'vitest'
import { calculateBrainMetrics } from './brain.metrics'
import { createSuspicionGraph } from './brain.suspicion'
import { mergePlayerSignals, type PlayerSignal } from './brain.player-signals'
import type { BrainState } from './brain.types'

const players = ['p1', 'p2', 'p3', 'p4']
const empty = () => ({ events: { sessionId: 'g1', events: [] }, suspicionGraph: createSuspicionGraph(players) })
const signal = (id: string, actor: string, target: string, phase: string, confidence: PlayerSignal['confidence'] = 'MEDIUM', kind: PlayerSignal['kind'] = 'TABLE_THEORY'): PlayerSignal =>
  ({ signalId: id, kind, actorPlayerId: actor, targetPlayerId: target, confidence, narrativePhase: phase, occurredAt: `2026-11-30T10:0${id.length}:00Z` })

describe('mergePlayerSignals', () => {
  it('turns a saved theory into a suspicion and an activity event', () => {
    const merged = mergePlayerSignals({ ...empty(), signals: [signal('a', 'p1', 'p2', 'comparison', 'LOW')] })
    expect(merged.suspicionGraph.edges).toEqual([expect.objectContaining({ sourcePlayerId: 'p1', targetPlayerId: 'p2', confidence: 'LOW', phase: 'INVESTIGATION' })])
    expect(merged.events.events).toEqual([expect.objectContaining({ type: 'SUSPICION_SELECTED', actorPlayerId: 'p1', targetPlayerId: 'p2', sequence: 1 })])
  })

  it('records a change of mind and a change of confidence, and ignores a repeat', () => {
    const merged = mergePlayerSignals({ ...empty(), signals: [
      signal('a', 'p1', 'p2', 'comparison'),
      signal('bb', 'p1', 'p2', 'comparison'),
      signal('ccc', 'p1', 'p3', 'deliberation'),
      signal('dddd', 'p1', 'p3', 'final_vote', 'HIGH', 'FINAL_VOTE'),
    ] })
    expect(merged.events.events.map((event) => event.type)).toEqual(['SUSPICION_SELECTED', 'SUSPICION_TARGET_CHANGED', 'SUSPICION_CONFIDENCE_CHANGED'])
    expect(merged.suspicionGraph.edges).toEqual([expect.objectContaining({ targetPlayerId: 'p3', confidence: 'HIGH', phase: 'FINAL_THEORY' })])
  })

  it('continues after persisted events and keeps them', () => {
    const base = empty()
    const persisted = { ...base.events, events: [{ id: 'e1', sessionId: 'g1', sequence: 7, type: 'PHASE_ENTERED' as const, phase: 'INVESTIGATION' as const, payload: { newPhase: 'INVESTIGATION' as const } }] }
    const merged = mergePlayerSignals({ ...base, events: persisted, signals: [signal('a', 'p2', 'p1', 'pressure')] })
    expect(merged.events.events.map((event) => event.sequence)).toEqual([7, 8])
    expect(merged.suspicionGraph.edges[0]).toMatchObject({ phase: 'DOUBT' })
  })

  it('skips signals the Brain cannot place: unknown players, self-suspicion, acts without suspicion', () => {
    const merged = mergePlayerSignals({ ...empty(), signals: [signal('a', 'p9', 'p1', 'comparison'), signal('bb', 'p1', 'p1', 'comparison'), signal('ccc', 'p1', 'p2', 'lobby')] })
    expect(merged.events.events).toEqual([])
    expect(merged.suspicionGraph.edges).toEqual([])
  })

  it('makes the table metrics move once players act', () => {
    const merged = mergePlayerSignals({ ...empty(), signals: [signal('a', 'p1', 'p3', 'comparison'), signal('bb', 'p2', 'p4', 'comparison', 'HIGH', 'FINAL_VOTE')] })
    const state = { sessionId: 'g1', phase: 'INVESTIGATION', players: players.map((playerId) => ({ playerId, nickname: playerId, tableId: 'table-1', socialStyle: 'balanced', exposureLevel: 'medium', participationLevel: 'medium', arrivedWithPlayerIds: [], strategyPreference: 'mixed' })), tables: [{ tableId: 'table-1', tableNumber: 1, playerIds: players }], socialEdges: merged.suspicionGraph.edges, decisions: [], metrics: {} } as unknown as BrainState
    const metrics = calculateBrainMetrics(state, undefined, { eventStore: merged.events, suspicionGraph: merged.suspicionGraph })
    expect(metrics.suspicionCoverage).toBe(0.5)
    expect(metrics.tableMetrics[0]).toMatchObject({ suspicionCoverage: 0.5, theoryDiversity: 1 })
    expect(metrics.participationBalance).not.toBeNull()
  })
})
