import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const loadStaffRoomPulse = vi.hoisted(() => vi.fn())
vi.mock('../../domain/game/game.pulse', () => ({ loadStaffRoomPulse }))

import { ActTimer } from './RegiaDashboardGrid'

const pulse = (phase: string, phaseChangedAtMs: number, serverOffsetMs = 0) => ({ ok: true, value: { phase, phaseChangedAtMs, serverOffsetMs, arrivedCount: 0, deliveredEvidenceCount: 0, audio: { volume: 0.8, muted: false }, tables: [] } })

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ActTimer', () => {
  it('counts from the server phase start, like the phones and the room screen', async () => {
    loadStaffRoomPulse.mockResolvedValue(pulse('discovery', Date.now() - 125_000))
    render(<ActTimer gameCode="TEST02" phase="discovery" minutes={15} />)
    expect(await screen.findByText(/^02:0[5-6]$/)).toBeInTheDocument()
    expect(loadStaffRoomPulse).toHaveBeenCalledWith('TEST02')
  })

  it('corrects for a device clock that runs behind the server', async () => {
    loadStaffRoomPulse.mockResolvedValue(pulse('discovery', Date.now(), 60_000))
    render(<ActTimer gameCode="TEST02" phase="discovery" minutes={15} />)
    expect(await screen.findByText(/^01:0[0-1]$/)).toBeInTheDocument()
  })

  it('shows no time until the server confirms the same phase', async () => {
    loadStaffRoomPulse.mockResolvedValue(pulse('briefing', Date.now() - 125_000))
    render(<ActTimer gameCode="TEST02" phase="discovery" minutes={15} />)
    await vi.waitFor(() => expect(loadStaffRoomPulse).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.getByText('--:--')).toBeInTheDocument()
    expect(screen.queryByText(/^02:0/)).not.toBeInTheDocument()
  })
})
