import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PlayerAppShell from './PlayerAppShell'

vi.mock('../../domain/player/player.avatar', () => ({
  getPlayerAvatarSignedUrl: vi.fn(async () => null),
}))

describe('PlayerAppShell', () => {
  it('renders the five structural areas when optional content is provided', () => {
    const { container } = render(<PlayerAppShell
      phase="Pressione"
      progress="Ascolta"
      identity="Visual Player"
      secondaryMeta="Tavolo 1 · Posto 1"
      progressPercent={48}
      secondary={<div>Archivio personale</div>}
      footer={<button type="button">Ho letto</button>}
    ><h1>Contenuto Player</h1></PlayerAppShell>)

    expect(container.querySelector('.player-app-header')).toBeInTheDocument()
    expect(container.querySelector('.player-app-progress')).toBeInTheDocument()
    expect(container.querySelector('.player-app-identity-chip')).toBeInTheDocument()
    expect(container.querySelector('.player-app-main')).toBeInTheDocument()
    expect(container.querySelector('.player-app-footer')).toBeInTheDocument()
    expect(screen.getByText('Archivio personale')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ho letto' })).toBeInTheDocument()
  })

  it('omits optional identity and footer areas without removing the main content', () => {
    const { container } = render(<PlayerAppShell phase="Profilo" progressPercent={25}>
      <h1>Profilo Player</h1>
    </PlayerAppShell>)

    expect(container.querySelector('.player-app-identity-chip')).not.toBeInTheDocument()
    expect(container.querySelector('.player-app-footer')).not.toBeInTheDocument()
    expect(container.querySelector('.player-app-main')).toContainElement(screen.getByRole('heading', { name: 'Profilo Player' }))
  })

  it('keeps progress width within the structural track', () => {
    const { container, rerender } = render(<PlayerAppShell phase="Scoperta" progressPercent={140}>Contenuto</PlayerAppShell>)
    expect(container.querySelector<HTMLElement>('.player-app-progress span')).toHaveStyle({ width: '100%' })

    rerender(<PlayerAppShell phase="Scoperta" progressPercent={-20}>Contenuto</PlayerAppShell>)
    expect(container.querySelector<HTMLElement>('.player-app-progress span')).toHaveStyle({ width: '0%' })
  })
})
