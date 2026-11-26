import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlayerTableTheoryPanel from './PlayerTableTheoryPanel'

vi.mock('../../domain/player/player.avatar', () => ({ getPlayerAvatarSignedUrl: vi.fn().mockResolvedValue('https://example.test/avatar.webp') }))
afterEach(() => cleanup())

describe('PlayerTableTheoryPanel', () => {
  it('uses the avatar path on suspected-player cards', async () => {
    render(<PlayerTableTheoryPanel checkpoint="CHECKPOINT_1" entries={[]} candidates={[{ playerId: 'p2', displayName: 'Ada', avatarPath: 'g/p2/avatar.webp' }]} selectedPlayerId="" confidence="MEDIUM" reason="" submitting={false} error={null} onPlayer={vi.fn()} onConfidence={vi.fn()} onReason={vi.fn()} onSubmit={vi.fn()} />)
    await screen.findByText('Ada')
    expect(document.querySelector('img')).toHaveAttribute('src', 'https://example.test/avatar.webp')
  })

  it('asks the table for central lie and evidence only in Table Theory #2', async () => {
    const options = { centralLieChoices: [{ id: 'WHAT_OK', label: 'Busta aperta prima' }], evidenceChoices: [{ id: 'E1', label: 'Ricevuta' }, { id: 'E2', label: 'Sigillo' }, { id: 'E3', label: 'Menu' }] }
    const onCentralLie = vi.fn()
    const props = { entries: [], candidates: [{ playerId: 'p2', displayName: 'Ada' }], options, selectedPlayerId: 'p2', confidence: 'MEDIUM' as const, reason: 'la ricevuta', submitting: false, error: null, onPlayer: vi.fn(), onConfidence: vi.fn(), onReason: vi.fn(), onSubmit: vi.fn() }

    const first = render(<PlayerTableTheoryPanel checkpoint="CHECKPOINT_1" {...props} />)
    expect(screen.queryByRole('group', { name: 'Menzogna centrale' })).not.toBeInTheDocument()
    first.unmount()

    render(<PlayerTableTheoryPanel checkpoint="CHECKPOINT_2" {...props} selectedCentralLieId={null} selectedEvidenceIds={['E1', 'E2']} onCentralLie={onCentralLie} />)
    expect(screen.getByRole('button', { name: 'Salva teoria' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Menu' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Ricevuta' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Busta aperta prima' }))
    expect(onCentralLie).toHaveBeenCalledWith('WHAT_OK')
  })
})
