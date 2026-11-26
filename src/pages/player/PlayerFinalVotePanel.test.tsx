import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { afterEach } from 'vitest'
import PlayerFinalVotePanel from './PlayerFinalVotePanel'

vi.mock('../../domain/player/player.avatar', () => ({ getPlayerAvatarSignedUrl: vi.fn().mockResolvedValue('https://example.test/avatar.webp') }))

const candidates = [{ player_id: 'p2', display_name: 'Ada', avatar_path: 'g/p2/avatar.webp', table_number: 1 }, { player_id: 'p3', display_name: 'Massimiliano Quattrocchi Bevilacqua', table_number: 2 }]
const base = { candidates, selectedTargetId: null, confidence: null, submittedVote: null, loading: false, submitting: false, error: null, onSelect: vi.fn(), onConfidence: vi.fn(), onSubmit: vi.fn() }

afterEach(() => cleanup())

describe('PlayerFinalVotePanel', () => {
  it('shows safe candidates and requires one selection before submit', () => {
    render(<PlayerFinalVotePanel {...base} />)
    expect(screen.getByRole('heading', { name: 'Un nome.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Ada/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Poco sicuro')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Conferma il voto' })).toBeDisabled()
    expect(screen.queryByText(/liar|role|sospetto|percentuale/i)).not.toBeInTheDocument()
  })

  it('shows the table of every candidate', () => {
    render(<PlayerFinalVotePanel {...base} />)
    expect(screen.getByRole('button', { name: /^Ada/ })).toHaveTextContent('tavolo 1')
    expect(screen.getByRole('button', { name: /^Massimiliano/ })).toHaveTextContent('tavolo 2')
  })

  it('keeps long nicknames inside a wrapping candidate card', () => {
    render(<PlayerFinalVotePanel {...base} />)
    expect(screen.getByRole('button', { name: /^Massimiliano/ }).closest('.show-candidate')).not.toBeNull()
  })

  it('shows the act and the closing countdown when the clock is known', () => {
    render(<PlayerFinalVotePanel {...base} countdown={{ remainingSeconds: 90, label: '01:30', overtime: false, elapsedRatio: 0.85 }} />)
    expect(screen.getByText('Atto VII · Il verdetto')).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent('01:30alla chiusura')
  })

  it('renders the authoritative submitted choice and permits a different selection', () => {
    render(<PlayerFinalVotePanel {...base} selectedTargetId="p2" confidence="LOW" submittedVote={{ session_id: 'g1', target_player_id: 'p2', confidence: 'LOW', submitted_at: 'now', updated_at: 'now' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Ada')
    expect(screen.getByRole('button', { name: 'Modifica il voto' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Massimiliano/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('renders the Player avatar on the candidate card', async () => {
    render(<PlayerFinalVotePanel {...base} />)
    expect(await screen.findByText('Ada')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('img')).toHaveAttribute('src', 'https://example.test/avatar.webp'))
  })
})
