import { describe, expect, it, vi } from 'vitest'
import { transitionGameLifecycle } from './staff.game.command'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase/staff-client', () => ({ staffSupabaseClient: { rpc } }))

describe('transitionGameLifecycle', () => {
  it('maps the pre-live authority failure to a sanitized conflict', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'SCENARIO_NOT_READY' } })
    const result = await transitionGameLifecycle({ gameCode: 'TEST01', expectedLifecycle: 'checkin_open', targetLifecycle: 'live', commandId: 'command-1' })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('CONFLICT')
      expect(result.error.userMessage).toBe('La verità autoritativa della partita non è disponibile.')
    }
    expect(rpc).toHaveBeenCalledWith('transition_game_lifecycle', expect.objectContaining({ game_code: 'TEST01', target_lifecycle: 'live' }))
  })
})
