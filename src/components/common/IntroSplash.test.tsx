import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import IntroSplash from './IntroSplash'

afterEach(() => cleanup())

describe('IntroSplash', () => {
  it('renders the mystery vocabulary and can hand control back to the app', () => {
    const onComplete = vi.fn()
    render(<IntroSplash onComplete={onComplete} />)
    expect(screen.getByRole('dialog', { name: 'Introduzione A Cena Con Il Bugiardo' })).toBeInTheDocument()
    expect(screen.getByText('BUGIA')).toBeInTheDocument()
    expect(screen.getByText('TRADIMENTO')).toBeInTheDocument()
    expect(screen.getByText('Qui tutti hanno qualcosa da nascondere.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Salta intro' }))
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})
