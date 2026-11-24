import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import IntroSplash from './IntroSplash'

afterEach(() => cleanup())

describe('IntroSplash', () => {
  it('stays visible until explicit player action', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    render(<IntroSplash onComplete={onComplete} />)
    vi.advanceTimersByTime(60_000)
    expect(onComplete).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('names the experience and hands control back to the app', () => {
    const onComplete = vi.fn()
    render(<IntroSplash onComplete={onComplete} />)
    expect(screen.getByRole('dialog', { name: 'Introduzione A Cena Con Il Bugiardo' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /A Cena Con Il Bugiardo/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /entra/i }))
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})
