import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlayerEntryPage from './PlayerEntryPage'

const mocks = vi.hoisted(() => ({
  join: vi.fn(),
  joinState: vi.fn(() => Promise.resolve({ ok: true, value: null as unknown })),
}))
vi.mock('../../domain/player/player.join', async () => {
  const actual = await vi.importActual<typeof import('../../domain/player/player.join')>('../../domain/player/player.join')
  return { ...actual, joinGame: mocks.join, getMyJoinState: mocks.joinState }
})

function renderEntry() {
  return render(<MemoryRouter initialEntries={['/play/JOIN-ONE']}><Routes><Route path="/play/:gameCode" element={<PlayerEntryPage />} /><Route path="/play/:gameCode/profile" element={<p>profile route</p>} /><Route path="/play/:gameCode/session" element={<p>session route</p>} /></Routes></MemoryRouter>)
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PlayerEntryPage', () => {
  it('does not create anonymous auth on page load', () => {
    renderEntry()
    expect(mocks.join).not.toHaveBeenCalled()
    expect(screen.queryByText('Player entry / Check-in')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Entra nella partita' })).not.toBeInTheDocument()
    expect(screen.queryByText('Codice partita')).not.toBeInTheDocument()
    expect(screen.queryByText('JOIN-ONE')).not.toBeInTheDocument()
  })

  it('gives the seat back to a device that already joined', async () => {
    mocks.joinState.mockResolvedValueOnce({ ok: true, value: { nickname: 'Juli', table_number: 1, seat_number: 2 } })
    renderEntry()
    await userEvent.click(await screen.findByRole('button', { name: 'Riprendi il posto' }))
    expect(screen.getByText('session route')).toBeInTheDocument()
    expect(mocks.join).not.toHaveBeenCalled()
  })

  it('joins with a fresh identity only after the person says it is not them', async () => {
    const user = userEvent.setup()
    mocks.joinState.mockResolvedValueOnce({ ok: true, value: { nickname: 'Juli', table_number: 1, seat_number: 2 } })
    mocks.join.mockResolvedValue({ ok: true, value: {} })
    renderEntry()
    await user.click(await screen.findByRole('button', { name: 'Non sono Juli' }))
    await user.type(screen.getByLabelText('Nickname'), 'Ada')
    await user.type(screen.getByLabelText('Numero tavolo'), '1')
    await user.type(screen.getByLabelText('Numero posto'), '3')
    await user.click(screen.getByRole('button', { name: 'Entra nel gioco' }))
    expect(mocks.join).toHaveBeenCalledWith({ gameCode: 'JOIN-ONE', nickname: 'Ada', tableNumber: 1, seatNumber: 3, asNewPlayer: true })
  })

  it('validates fields and starts auth only after valid submit', async () => {
    const user = userEvent.setup()
    mocks.join.mockResolvedValue({ ok: true, value: {} })
    renderEntry()
    await user.click(screen.getByRole('button', { name: 'Entra nel gioco' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Inserisci un nickname.')
    await user.type(screen.getByLabelText('Nickname'), ' Player ')
    await user.type(screen.getByLabelText('Numero tavolo'), '3')
    await user.type(screen.getByLabelText('Numero posto'), '1')
    await user.click(screen.getByRole('button', { name: 'Entra nel gioco' }))
    expect(mocks.join).toHaveBeenCalledWith({ gameCode: 'JOIN-ONE', nickname: 'Player', tableNumber: 3, seatNumber: 1 })
    expect(await screen.findByText('profile route')).toBeInTheDocument()
  })

  it('maps service errors and prevents duplicate submit while pending', async () => {
    const user = userEvent.setup()
    mocks.join.mockResolvedValue({ ok: false, error: { userMessage: 'Posto già occupato.' } })
    renderEntry()
    await user.type(screen.getByLabelText('Nickname'), 'Player')
    await user.type(screen.getByLabelText('Numero tavolo'), '3')
    await user.type(screen.getByLabelText('Numero posto'), '1')
    const button = screen.getByRole('button', { name: 'Entra nel gioco' })
    await user.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('Posto già occupato.')
  })
})
