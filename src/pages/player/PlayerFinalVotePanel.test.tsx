import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { afterEach } from 'vitest'
import PlayerFinalVotePanel from './PlayerFinalVotePanel'

vi.mock('../../domain/player/player.avatar', () => ({ getPlayerAvatarSignedUrl: vi.fn().mockResolvedValue('https://example.test/avatar.webp') }))

const candidates = [{ player_id: 'p2', display_name: 'Ada', avatar_path: 'g/p2/avatar.webp' }, { player_id: 'p3', display_name: 'Bruno' }]
const base = { candidates, selectedTargetId: null, confidence: null, submittedVote: null, loading: false, submitting: false, error: null, onSelect: vi.fn(), onConfidence: vi.fn(), onSubmit: vi.fn() }

afterEach(() => cleanup())

describe('PlayerFinalVotePanel', () => {
  it('shows safe candidates and requires one selection before submit', () => {
    render(<PlayerFinalVotePanel {...base} />)
    expect(screen.getByRole('heading', { name: 'È il momento.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ada' })).toBeInTheDocument()
    expect(screen.getByLabelText('Poco sicuro')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Blocca il voto' })).toBeDisabled()
    expect(screen.queryByText(/liar|role|sospetto|percentuale/i)).not.toBeInTheDocument()
  })

  it('renders the authoritative submitted choice and permits a different selection', () => {
    render(<PlayerFinalVotePanel {...base} selectedTargetId="p2" confidence="LOW" submittedVote={{ session_id: 'g1', target_player_id: 'p2', confidence: 'LOW', submitted_at: 'now', updated_at: 'now' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Ada')
    expect(screen.getByRole('button', { name: 'Modifica il voto' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Bruno' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('renders the Player avatar on the candidate card', async () => {
    render(<PlayerFinalVotePanel {...base} />)
    expect(await screen.findByText('Ada')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('img')).toHaveAttribute('src', 'https://example.test/avatar.webp'))
  })
})
