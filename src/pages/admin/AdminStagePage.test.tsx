import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminStagePage from './AdminStagePage'

const getRoles = vi.hoisted(() => vi.fn())
vi.mock('../../lib/motion', async (original) => ({ ...await original<typeof import('../../lib/motion')>(), motionOk: () => false }))
vi.mock('../../domain/session/staff.game.realtime', () => ({ subscribeToStaffGameState: () => () => undefined }))
vi.mock('../../domain/session/staff.game.read', () => ({
  getStaffGameOverview: () => Promise.resolve({ ok: true, value: { id: 'game-1', code: 'TEST01', lifecycle: 'live', narrative_phase: 'reveal', table_count: 5, player_count: 30 } }),
  getStaffGameRoles: getRoles,
  getStaffFinalVoteProgress: () => Promise.resolve({ ok: true, value: { submitted: 0, eligible: 0, locked: false } }),
  getStaffTableScoringResults: () => Promise.resolve({ ok: true, value: [] }),
}))

async function unveil(nickname: string) {
  getRoles.mockResolvedValue({ ok: true, value: [{ player_id: 'p', nickname, table_number: 1, seat_number: 1, role: 'liar', role_acknowledged: true }] })
  render(<MemoryRouter initialEntries={['/admin/games/TEST01/stage']}><Routes><Route path="/admin/games/:gameCode/stage" element={<AdminStagePage />} /></Routes></MemoryRouter>)
  await userEvent.click(await screen.findByRole('button', { name: 'Svela il Bugiardo' }))
  return screen.findByRole('heading', { name: nickname.trim() })
}

describe('AdminStagePage', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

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
})
