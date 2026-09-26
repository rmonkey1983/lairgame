import { cleanup, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { afterEach } from 'vitest'
import PlayerFinalVotePanel from './PlayerFinalVotePanel'

const candidates = [{ player_id: 'p2', display_name: 'Ada' }, { player_id: 'p3', display_name: 'Bruno' }]
const base = { candidates, selectedTargetId: null, confidence: null, submittedVote: null, loading: false, submitting: false, error: null, onSelect: vi.fn(), onConfidence: vi.fn(), onSubmit: vi.fn() }

afterEach(() => cleanup())

describe('PlayerFinalVotePanel', () => {
  it('shows safe candidates and requires one selection before submit', () => {
    render(<PlayerFinalVotePanel {...base} />)
    expect(screen.getByRole('heading', { name: 'Chi credi sia il Bugiardo?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ada' })).toBeInTheDocument()
    expect(screen.getByLabelText('Poco sicuro')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Conferma il voto' })).toBeDisabled()
    expect(screen.queryByText(/liar|role|sospetto|percentuale/i)).not.toBeInTheDocument()
  })

  it('renders the authoritative submitted choice and permits a different selection', () => {
    render(<PlayerFinalVotePanel {...base} selectedTargetId="p2" confidence="LOW" submittedVote={{ session_id: 'g1', target_player_id: 'p2', confidence: 'LOW', submitted_at: 'now', updated_at: 'now' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Ada')
    expect(screen.getByRole('button', { name: 'Modifica il voto' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Bruno' })).toHaveAttribute('aria-pressed', 'false')
  })
})
