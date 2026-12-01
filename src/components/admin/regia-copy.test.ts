import { describe, expect, it } from 'vitest'
import { attemptsLabel, evidenceReleasedNotice, playersPreview, revealNextStep } from './regia-copy'

describe('Regia copy', () => {
  it('names the first two players and counts the others', () => {
    expect(playersPreview([])).toBe('Nessuno')
    expect(playersPreview(['Giulia'])).toBe('Giulia')
    expect(playersPreview(['Giulia', 'Marco'])).toBe('Giulia, Marco')
    expect(playersPreview(['Giulia', 'Marco', 'Sara'])).toBe('Giulia, Marco e un altro')
    expect(playersPreview(['Giulia', 'Marco', 'Sara', 'Luca'])).toBe('Giulia, Marco e altri 2')
  })

  it('agrees the attempt count in number', () => {
    expect(attemptsLabel(1)).toBe('1 tentativo')
    expect(attemptsLabel(4)).toBe('4 tentativi')
  })

  it('reports released evidence in plain words', () => {
    expect(evidenceReleasedNotice(0)).toBe('Nessun indizio nuovo da inviare in questa fase.')
    expect(evidenceReleasedNotice(1)).toBe('Indizio inviato a 1 giocatore.')
    expect(evidenceReleasedNotice(4)).toBe('Indizi inviati a 4 giocatori.')
    expect(evidenceReleasedNotice(4, 4)).toBe('Indizi inviati a 4 giocatori.')
    expect(evidenceReleasedNotice(4, 6)).toBe('Indizi inviati a 4 giocatori su 6. Gli altri li ascoltano al tavolo.')
    expect(evidenceReleasedNotice(1, 6)).toBe('Indizio inviato a 1 giocatore su 6. Gli altri li ascoltano al tavolo.')
  })

  it('moves the MC on once the ranking is out', () => {
    expect(revealNextStep(false)[0]).toBe('Svela il Bugiardo, poi pubblica la classifica')
    expect(revealNextStep(true)[0]).toBe('Chiudi la serata')
    expect(revealNextStep(true)[1]).toMatch(/Zona critica/)
  })
})
