import { afterEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase/staff-client', () => ({ staffSupabaseClient: { functions: { invoke } } }))

import { prepareGameScenario, PREPARE_SCENARIO_FUNCTION } from './staff.game.scenario'

const overview = { id: 'game-1', code: 'TEST02' } as never
const seated = (count: number) => Array.from({ length: count }, (_, index) => ({ player_id: `p${index}`, nickname: `P${index}`, table_number: 1, seat_number: index + 1, joined_at: '2026-12-03T20:00:00Z' }))

afterEach(() => { vi.clearAllMocks() })

describe('prepareGameScenario (Regia)', () => {
  it('asks the server function to prepare the game and sends nothing but the game code', async () => {
    invoke.mockResolvedValue({ data: { code: 'PREPARED' }, error: null })
    await expect(prepareGameScenario(overview, seated(4))).resolves.toEqual({ ok: true, value: undefined })
    expect(invoke).toHaveBeenCalledWith(PREPARE_SCENARIO_FUNCTION, { body: { gameCode: 'TEST02' } })
  })

  it('does not call the server with fewer than four seated players', async () => {
    const result = await prepareGameScenario(overview, seated(3))
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(invoke).not.toHaveBeenCalled()
  })

  it('turns the function error code into a message the Regia can act on', async () => {
    invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsHttpError', context: new Response(JSON.stringify({ code: 'PLAYERS_CHANGED' }), { status: 409 }) } })
    const result = await prepareGameScenario(overview, seated(4))
    expect(result).toMatchObject({ ok: false, error: { code: 'CONFLICT', userMessage: expect.stringContaining('Zona critica') } })
  })

  it('falls back to a retryable error when the function cannot be reached', async () => {
    invoke.mockResolvedValue({ data: null, error: { name: 'FunctionsFetchError', context: new TypeError('offline') } })
    const result = await prepareGameScenario(overview, seated(4))
    expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN', retryable: true } })
  })
})
