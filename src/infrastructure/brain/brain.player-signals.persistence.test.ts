import { describe, expect, it, vi } from 'vitest'
import { loadStaffBrainPlayerSignals } from './brain.player-signals.persistence'

describe('loadStaffBrainPlayerSignals', () => {
  it('maps theory and vote rows and drops unknown kinds or confidences', async () => {
    const rpc = vi.fn(async () => ({ data: [
      { signal_id: 'theory:1', signal_kind: 'TABLE_THEORY', actor_player_id: 'p1', target_player_id: 'p2', confidence: 'LOW', narrative_phase: 'comparison', occurred_at: '2026-11-30T10:00:00Z' },
      { signal_id: 'vote:p3', signal_kind: 'FINAL_VOTE', actor_player_id: 'p3', target_player_id: 'p1', confidence: null, narrative_phase: 'final_vote', occurred_at: '2026-11-30T10:05:00Z' },
      { signal_id: 'x', signal_kind: 'SOMETHING_ELSE', actor_player_id: 'p1', target_player_id: 'p2', confidence: 'HIGH', narrative_phase: 'comparison', occurred_at: '2026-11-30T10:06:00Z' },
    ], error: null }))
    const signals = await loadStaffBrainPlayerSignals({ rpc } as never, 'TEST02')
    expect(rpc).toHaveBeenCalledWith('load_staff_brain_player_signals', { game_code: 'TEST02' })
    expect(signals).toEqual([
      { signalId: 'theory:1', kind: 'TABLE_THEORY', actorPlayerId: 'p1', targetPlayerId: 'p2', confidence: 'LOW', narrativePhase: 'comparison', occurredAt: '2026-11-30T10:00:00Z' },
      { signalId: 'vote:p3', kind: 'FINAL_VOTE', actorPlayerId: 'p3', targetPlayerId: 'p1', confidence: null, narrativePhase: 'final_vote', occurredAt: '2026-11-30T10:05:00Z' },
    ])
  })

  it('throws when the server refuses, so the Brain can fall back', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: 'STAFF_ACCESS_DENIED' } }))
    await expect(loadStaffBrainPlayerSignals({ rpc } as never, 'TEST02')).rejects.toThrow('STAFF_ACCESS_DENIED')
  })
})
