import { cleanup, render, screen } from '@testing-library/react'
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
})
