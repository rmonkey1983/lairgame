import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadStaffRoomPulse = vi.hoisted(() => vi.fn())
const setStageAudio = vi.hoisted(() => vi.fn())
vi.mock('../../domain/game/game.pulse', () => ({ loadStaffRoomPulse, setStageAudio }))

import { StageAudioControl } from './StageAudioControl'

beforeEach(() => {
  loadStaffRoomPulse.mockResolvedValue({ ok: true, value: { phase: 'lobby', phaseChangedAtMs: 0, serverOffsetMs: 0, arrivedCount: 0, deliveredEvidenceCount: 0, audio: { volume: 0.6, muted: false }, tables: [] } })
  setStageAudio.mockResolvedValue({ ok: true, value: undefined })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('StageAudioControl', () => {
  it('shows the current room volume', async () => {
    render(<StageAudioControl gameCode="TEST02" />)
    expect(await screen.findByRole('slider', { name: 'Volume schermo sala' })).toHaveValue('60')
  })

  it('mutes the room screen', async () => {
    render(<StageAudioControl gameCode="TEST02" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Silenzia la sala' }))
    expect(setStageAudio).toHaveBeenCalledWith('TEST02', 0.6, true)
    expect(await screen.findByRole('button', { name: 'Riattiva il suono' })).toBeInTheDocument()
  })

  it('sends a new volume when the slider is released', async () => {
    render(<StageAudioControl gameCode="TEST02" />)
    const slider = await screen.findByRole('slider', { name: 'Volume schermo sala' })
    fireEvent.change(slider, { target: { value: '30' } })
    fireEvent.pointerUp(slider)
    await waitFor(() => expect(setStageAudio).toHaveBeenCalledWith('TEST02', 0.3, false))
  })
})
