import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ActHeader } from './ActHeader'
import { Countdown } from './Countdown'
import { NoseLine } from './NoseLine'
import { PulseBar } from './PulseBar'

afterEach(() => cleanup())

describe('show components', () => {
  it('names the act from the game acts', () => {
    render(<ActHeader phase="comparison" />)
    expect(screen.getByText('Atto IV · Il confronto')).toBeInTheDocument()
  })

  it('shows the remaining time and its caption', () => {
    render(<Countdown countdown={{ remainingSeconds: 840, label: '14:00', overtime: false, elapsedRatio: 0.06 }} caption="al prossimo atto" size="md" />)
    expect(screen.getByText('14:00')).toBeInTheDocument()
    expect(screen.getByText('al prossimo atto')).toBeInTheDocument()
  })

  it('marks overtime with the last-minutes label', () => {
    const { container } = render(<Countdown countdown={{ remainingSeconds: 0, label: 'Ultimi minuti', overtime: true, elapsedRatio: 1 }} caption="al prossimo atto" size="xl" />)
    expect(screen.getByText('Ultimi minuti')).toBeInTheDocument()
    expect(container.firstElementChild).toHaveClass('is-overtime')
  })

  it('exposes the pulse as a meter in percent', () => {
    render(<PulseBar label="Il tuo tavolo" value={0.42} />)
    expect(screen.getByRole('meter', { name: 'Il tuo tavolo' })).toHaveAttribute('aria-valuenow', '42')
  })

  it('shows a dash and no value when the pulse is unknown', () => {
    render(<PulseBar label="Temperatura della sala" value={null} />)
    expect(screen.getByRole('meter', { name: 'Temperatura della sala' })).not.toHaveAttribute('aria-valuenow')
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('draws the nose line at its final length without motion', () => {
    const { container } = render(<NoseLine grow={0.5} />)
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--nose')).toBe('0.5')
  })
})
