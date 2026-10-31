import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerAvatar } from './PlayerVisualPrimitives'

const signedUrl = vi.hoisted(() => vi.fn())
vi.mock('../../domain/player/player.avatar', () => ({ getPlayerAvatarSignedUrl: signedUrl }))

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PlayerAvatar', () => {
  it('uses the player initial as the safe fallback', () => {
    render(<PlayerAvatar name="Ada" />)
    expect(screen.getByText('A')).toBeInTheDocument()
  })

  it('renders an available image before the fallback', () => {
    render(<PlayerAvatar name="Ada" src="https://example.test/avatar.webp" />)
    expect(document.querySelector('img')).toHaveAttribute('src', 'https://example.test/avatar.webp')
    expect(screen.queryByText('A')).not.toBeInTheDocument()
  })

  it('clears a removed preview instead of showing the previous photo', () => {
    const { rerender } = render(<PlayerAvatar name="Ada" src="blob:preview" />)
    rerender(<PlayerAvatar name="Ada" />)
    expect(screen.getByText('A')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
  })

  it('never shows a previous player photo while the next avatar loads', async () => {
    signedUrl.mockResolvedValueOnce('https://example.test/ada.webp')
    const { rerender } = render(<PlayerAvatar name="Ada" avatarPath="ada/avatar.webp" />)
    await waitFor(() => expect(document.querySelector('img')).toHaveAttribute('src', 'https://example.test/ada.webp'))
    signedUrl.mockReturnValueOnce(new Promise(() => undefined))
    rerender(<PlayerAvatar name="Bruno" avatarPath="bruno/avatar.webp" />)
    expect(screen.getByText('B')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
    rerender(<PlayerAvatar name="Bruno" />)
    expect(screen.getByText('B')).toBeInTheDocument()
  })
})
