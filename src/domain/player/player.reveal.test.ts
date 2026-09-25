import { describe, expect, it, vi } from 'vitest'
import { loadMyFinalReveal } from './player.reveal'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase/player-client', () => ({ playerSupabaseClient: { rpc } }))

describe('loadMyFinalReveal', () => {
  it('returns only the safe projection', async () => {
    rpc.mockResolvedValue({ data: [{ status: 'AVAILABLE', liar_display_name: 'Geni' }], error: null })
    const result = await loadMyFinalReveal('TEST01')
    expect(result).toEqual({ ok: true, value: { status: 'AVAILABLE', liar_display_name: 'Geni' } })
    expect(rpc).toHaveBeenCalledWith('load_my_final_reveal', { game_code: 'TEST01' })
  })

  it('maps pre-reveal denial safely', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'REVEAL_NOT_READY' } })
    const result = await loadMyFinalReveal('TEST01')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.userMessage).toBe('La rivelazione non è ancora disponibile.')
  })
})
