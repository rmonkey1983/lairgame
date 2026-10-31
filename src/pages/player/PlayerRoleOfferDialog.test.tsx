import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PlayerRoleOfferDialog from './PlayerRoleOfferDialog'

describe('PlayerRoleOfferDialog', () => {
  it('shows the private proposal and semantic actions', async () => {
    const onDecision = vi.fn()
    const serverNow = new Date('2026-10-12T12:00:00Z').getTime()
    render(<PlayerRoleOfferDialog offer={{ offer_id: 'o1', role: 'liar', status: 'PENDING', offered_at: '2026-10-12T12:00:00Z', expires_at: '2026-10-12T12:00:30Z', server_now: '2026-10-12T12:00:00Z' }} serverOffsetMs={serverNow - Date.now()} pending={false} error={null} onDecision={onDecision} />)
    expect(screen.getByRole('dialog', { name: /ruolo segreto del Bugiardo/i })).toBeInTheDocument()
    expect(screen.getByText(/30 secondi/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Accetto' }))
    expect(onDecision).toHaveBeenCalledWith('ACCEPT')
  })
})
