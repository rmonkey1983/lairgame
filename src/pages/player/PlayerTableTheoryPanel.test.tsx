import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlayerTableTheoryPanel from './PlayerTableTheoryPanel'

vi.mock('../../domain/player/player.avatar', () => ({ getPlayerAvatarSignedUrl: vi.fn().mockResolvedValue('https://example.test/avatar.webp') }))
afterEach(() => cleanup())

describe('PlayerTableTheoryPanel', () => {
  it('says what is missing while the save button is disabled', () => {
    const props = { entries: [], candidates: [{ playerId: 'p2', displayName: 'Ada' }], confidence: 'MEDIUM' as const, submitting: false, error: null, onPlayer: vi.fn(), onConfidence: vi.fn(), onReason: vi.fn(), onSubmit: vi.fn() }
    const first = render(<PlayerTableTheoryPanel checkpoint="CHECKPOINT_1" {...props} selectedPlayerId="p2" reason="" />)
    expect(screen.getByRole('button', { name: 'Salva teoria' })).toBeDisabled()
    expect(screen.getByText('Per salvare: scrivete il perché.')).toBeInTheDocument()
    first.unmount()
    render(<PlayerTableTheoryPanel checkpoint="CHECKPOINT_1" {...props} selectedPlayerId="p2" reason="la ricevuta" />)
    expect(screen.getByRole('button', { name: 'Salva teoria' })).toBeEnabled()
    expect(screen.queryByText(/Per salvare/)).not.toBeInTheDocument()
  })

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

  it('confirms the saved theory next to the save button, without doubled full stops', () => {
    const entry = { id: 't1', gameId: 'g', gameTableId: 'tb', tableNumber: 1, checkpoint: 'CHECKPOINT_2' as const, revision: 2, phase: 'deliberation', suspectedPlayerId: 'p2', suspectedPlayerName: 'Ada', confidence: 'MEDIUM' as const, reason: 'Ha cambiato orario.', centralLieId: 'L1', centralLieLabel: 'La busta è stata aperta.', evidenceIds: ['E1'], createdAt: '2026-11-30T10:00:00Z' }
    const options = { centralLieChoices: [{ id: 'L1', label: 'La busta è stata aperta.' }], evidenceChoices: [{ id: 'E1', label: 'Il nastro adesivo.' }] }
    render(<PlayerTableTheoryPanel checkpoint="CHECKPOINT_2" entries={[entry]} candidates={[{ playerId: 'p2', displayName: 'Ada' }]} options={options} selectedPlayerId="" confidence="MEDIUM" reason="" submitting={false} error={null} onPlayer={vi.fn()} onConfidence={vi.fn()} onReason={vi.fn()} onSubmit={vi.fn()} />)
    const saved = screen.getByRole('status')
    expect(saved).toHaveTextContent('Teoria salvata')
    expect(saved).toHaveTextContent('Ada')
    expect(saved.textContent).not.toMatch(/\.\.|\.;|\.\s*\./)
    expect(saved.compareDocumentPosition(screen.getByRole('button', { name: 'Aggiorna teoria' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
