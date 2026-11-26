import { beforeEach, describe, expect, it, vi } from 'vitest'

const playerRpc = vi.hoisted(() => vi.fn())
const staffRpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase/player-client', () => ({ playerSupabaseClient: { rpc: playerRpc } }))
vi.mock('../../lib/supabase/staff-client', () => ({ staffSupabaseClient: { rpc: staffRpc } }))

import { loadMyGamePulse, loadStaffRoomPulse, setStageAudio } from './game.pulse'

beforeEach(() => { playerRpc.mockReset(); staffRpc.mockReset(); vi.useRealTimers() })

describe('loadMyGamePulse', () => {
  it('maps the RPC row, keeping missing pulses as null', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T21:00:00Z'))
    playerRpc.mockResolvedValue({ data: [{ narrative_phase: 'comparison', phase_changed_at: '2026-11-27T20:55:00Z', server_now: '2026-11-27T21:00:30Z', arrived_count: 23, room_pulse: null, table_number: 3, table_pulse: 0.4 }], error: null })

    const result = await loadMyGamePulse('TEST01')

    expect(playerRpc).toHaveBeenCalledWith('load_my_game_pulse', { game_code: 'TEST01' })
    expect(result).toEqual({ ok: true, value: { phase: 'comparison', phaseChangedAtMs: Date.parse('2026-11-27T20:55:00Z'), serverOffsetMs: 30_000, arrivedCount: 23, roomPulse: null, tableNumber: 3, tablePulse: 0.4 } })
  })

  it('maps PLAYER_NOT_JOINED to its error code', async () => {
    playerRpc.mockResolvedValue({ data: null, error: { message: 'PLAYER_NOT_JOINED' } })
    const result = await loadMyGamePulse('TEST01')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('PLAYER_NOT_JOINED')
  })
})

describe('loadStaffRoomPulse', () => {
  it('groups the per-table rows into one room snapshot', async () => {
    staffRpc.mockResolvedValue({ data: [
      { table_number: 1, pulse: 0.9, narrative_phase: 'pressure', phase_changed_at: '2026-11-27T20:50:00Z', server_now: new Date().toISOString(), arrived_count: 8, delivered_evidence_count: 4, stage_audio_volume: 0.6, stage_audio_muted: false },
      { table_number: 2, pulse: null, narrative_phase: 'pressure', phase_changed_at: '2026-11-27T20:50:00Z', server_now: new Date().toISOString(), arrived_count: 8, delivered_evidence_count: 4, stage_audio_volume: 0.6, stage_audio_muted: false },
    ], error: null })

    const result = await loadStaffRoomPulse('TEST02')

    expect(result.ok && result.value).toMatchObject({ phase: 'pressure', arrivedCount: 8, deliveredEvidenceCount: 4, audio: { volume: 0.6, muted: false }, tables: [{ tableNumber: 1, pulse: 0.9 }, { tableNumber: 2, pulse: null }] })
  })
})

describe('setStageAudio', () => {
  it('sends volume and mute to the RPC', async () => {
    staffRpc.mockResolvedValue({ data: null, error: null })
    expect(await setStageAudio('TEST02', 0.5, true)).toEqual({ ok: true, value: undefined })
    expect(staffRpc).toHaveBeenCalledWith('set_stage_audio', { game_code: 'TEST02', volume: 0.5, muted: true })
  })
})
