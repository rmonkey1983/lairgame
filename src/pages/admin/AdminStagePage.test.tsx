import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminStagePage from './AdminStagePage'

const getRoles = vi.hoisted(() => vi.fn())
const unveilLiar = vi.hoisted(() => vi.fn())
const getLiarUnveil = vi.hoisted(() => vi.fn())
const phase = vi.hoisted(() => ({ current: 'reveal' }))
const loadStaffRoomPulse = vi.hoisted(() => vi.fn())
const audio = vi.hoisted(() => ({ unlocked: false, unlock: vi.fn(() => Promise.resolve(true)), preload: vi.fn(() => Promise.resolve()), playCue: vi.fn(), playMusic: vi.fn(), speak: vi.fn(() => Promise.resolve()), setVolume: vi.fn(), setMuted: vi.fn(), dispose: vi.fn() }))
vi.mock('../../lib/motion', async (original) => ({ ...await original<typeof import('../../lib/motion')>(), motionOk: () => false }))
vi.mock('../../domain/session/staff.game.realtime', () => ({ subscribeToStaffGameState: () => () => undefined }))
vi.mock('../../domain/session/staff.game.read', () => ({
  getStaffGameOverview: () => Promise.resolve({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: phase.current, table_count: 5, player_count: 30 } }),
  getStaffGameRoles: getRoles,
  unveilLiar,
  getLiarUnveil,
  getStaffFinalVoteProgress: () => Promise.resolve({ ok: true, value: { submitted: 0, eligible: 0, locked: false } }),
  getStaffTableScoringResults: () => Promise.resolve({ ok: true, value: [] }),
}))
vi.mock('../../domain/game/game.pulse', () => ({ loadStaffRoomPulse }))
vi.mock('../../lib/audio/stage-audio', () => ({ createStageAudio: () => audio }))

const renderStage = () => render(<MemoryRouter initialEntries={['/admin/games/TEST01/stage']}><Routes><Route path="/admin/games/:gameCode/stage" element={<AdminStagePage />} /></Routes></MemoryRouter>)

async function unveil(nickname: string) {
  getRoles.mockResolvedValue({ ok: true, value: [{ player_id: 'p', nickname, table_number: 1, seat_number: 1, role: 'liar', role_acknowledged: true }] })
  renderStage()
  await userEvent.click(await screen.findByRole('button', { name: 'Svela il Bugiardo' }))
  return screen.findByRole('heading', { name: nickname.trim() })
}

beforeEach(() => {
  phase.current = 'reveal'
  unveilLiar.mockResolvedValue({ ok: true, value: { unveiledAt: '2026-12-01T20:00:00Z' } })
  getLiarUnveil.mockResolvedValue({ ok: true, value: { unveiledAt: null } })
  audio.unlocked = false
  sessionStorage.clear()
  loadStaffRoomPulse.mockImplementation(() => Promise.resolve({ ok: true, value: { phase: phase.current, phaseChangedAtMs: Date.now() - 60_000, serverOffsetMs: 0, arrivedCount: 12, deliveredEvidenceCount: 0, audio: { volume: 0.8, muted: false }, tables: [{ tableNumber: 1, pulse: 0.9 }, { tableNumber: 2, pulse: null }] } }))
})

describe('AdminStagePage', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('a reopened room screen shows the Liar again once the go was given', async () => {
    getLiarUnveil.mockResolvedValue({ ok: true, value: { unveiledAt: '2026-12-01T20:00:00Z' } })
    getRoles.mockResolvedValue({ ok: true, value: [{ player_id: 'p', nickname: 'Carla', table_number: 1, seat_number: 1, role: 'liar', role_acknowledged: true }] })
    renderStage()
    expect(await screen.findByRole('heading', { name: 'Carla' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Svela il Bugiardo' })).toBeNull()
    expect(unveilLiar).not.toHaveBeenCalled()
  })

  it('records the go on the server before showing the Liar, and shows nothing if it fails', async () => {
    unveilLiar.mockResolvedValue({ ok: false, error: { userMessage: 'Accesso Regia non autorizzato.' } })
    getRoles.mockResolvedValue({ ok: true, value: [{ player_id: 'p', nickname: 'Carla', table_number: 1, seat_number: 1, role: 'liar', role_acknowledged: true }] })
    renderStage()
    await userEvent.click(await screen.findByRole('button', { name: 'Svela il Bugiardo' }))
    expect(unveilLiar).toHaveBeenCalledWith('TEST01')
    expect(await screen.findByText('Accesso Regia non autorizzato.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Carla' })).toBeNull()
    expect(getRoles).not.toHaveBeenCalled()
  })

  it('sizes the liar name by its longest word and word count', async () => {
    const heading = await unveil('Massimiliano Quattrocchi Bevilacqua')
    expect(heading.style.getPropertyValue('--longest')).toBe('12')
    expect(heading.style.getPropertyValue('--words')).toBe('3')
  })

  it('treats a short nickname as a single word', async () => {
    const heading = await unveil(' Ugo ')
    expect(heading.style.getPropertyValue('--longest')).toBe('3')
    expect(heading.style.getPropertyValue('--words')).toBe('1')
  })

  it('does not read roles before the unveil', async () => {
    renderStage()
    await screen.findByRole('button', { name: 'Svela il Bugiardo' })
    expect(getRoles).not.toHaveBeenCalled()
  })

  it('asks for sound and still shows the narrator caption without it', async () => {
    phase.current = 'comparison'
    renderStage()
    expect(await screen.findByRole('button', { name: 'Accendi il suono' })).toBeInTheDocument()
    expect(await screen.findByText(/a un altro tavolo, sa esattamente|uscire dal vostro tavolo/)).toBeInTheDocument()
    expect(screen.queryByText(/bugiardo è|complice|capro/i)).not.toBeInTheDocument()
  })

  it('shows every table with its pulse', async () => {
    phase.current = 'comparison'
    renderStage()
    expect(await screen.findByRole('meter', { name: 'Tavolo 1' })).toHaveAttribute('aria-valuenow', '90')
    expect(screen.getByRole('meter', { name: 'Tavolo 2' })).not.toHaveAttribute('aria-valuenow')
  })

  it('does not replay an act opening already narrated before a reload', async () => {
    phase.current = 'comparison'
    sessionStorage.setItem('liar-stage-spoken:TEST01', JSON.stringify({ keys: ['act_start:comparison', 'table_buzzing:comparison:1'], lines: [] }))
    renderStage()
    await screen.findByRole('meter', { name: 'Tavolo 1' })
    expect(screen.queryByText(/a un altro tavolo, sa esattamente|uscire dal vostro tavolo/)).not.toBeInTheDocument()
  })

  it('unlocks sound with a gesture and starts the act music', async () => {
    phase.current = 'comparison'
    renderStage()
    await userEvent.click(await screen.findByRole('button', { name: 'Accendi il suono' }))
    expect(audio.unlock).toHaveBeenCalled()
    expect(audio.playMusic).toHaveBeenCalledWith('comparison')
  })
})
