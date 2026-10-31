import { describe, expect, it, vi } from 'vitest'
import { completeGameAndReset } from './staff.game.complete.command'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase/staff-client', () => ({ staffSupabaseClient: { rpc } }))

describe('completeGameAndReset', () => {
  it('uses one idempotent server command and returns the ready state', async () => {
    rpc.mockResolvedValue({ data: [{ game_id: 'game-1', game_code: 'TEST02', lifecycle: 'checkin_open', narrative_phase: 'lobby', archive_id: 'archive-1', run_number: 2, command_id: 'command-1', completed_at: 'now' }], error: null })
    const result = await completeGameAndReset('TEST02', '00000000-0000-4000-8000-000000000001')
    expect(result).toMatchObject({ ok: true, value: { lifecycle: 'checkin_open', narrative_phase: 'lobby', run_number: 2 } })
    expect(rpc).toHaveBeenCalledWith('complete_game_and_reset', { game_code: 'TEST02', command_id: '00000000-0000-4000-8000-000000000001' })
  })

  it('sanitizes an incomplete-game rejection', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'GAME_NOT_READY_TO_COMPLETE' } })
    const result = await completeGameAndReset('TEST02', '00000000-0000-4000-8000-000000000002')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.userMessage).toBe('La partita non è pronta per essere completata.')
  })
})

describe('canonical reset wrapper contract', () => {
  it('keeps Reset on the existing idempotent RPC surface', async () => {
    rpc.mockResolvedValue({ data: [{ game_id: 'game-1', game_code: 'TEST02', lifecycle: 'checkin_open', narrative_phase: 'lobby', command_id: 'command-2', reset_at: 'now' }], error: null })
    const { resetGameForTesting } = await import('./staff.game.reset.command')
    const result = await resetGameForTesting('TEST02', '00000000-0000-4000-8000-000000000003')
    expect(result).toMatchObject({ ok: true, value: { lifecycle: 'checkin_open', narrative_phase: 'lobby' } })
    expect(rpc).toHaveBeenCalledWith('reset_game_for_testing', { game_code: 'TEST02', command_id: '00000000-0000-4000-8000-000000000003' })
  })
})
