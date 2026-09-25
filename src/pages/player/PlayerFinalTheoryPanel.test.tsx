import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createS01FinalTheoryBlueprintV2 } from '../../domain/brain/brain.final-theory-v2'
import PlayerFinalTheoryPanel from './PlayerFinalTheoryPanel'

afterEach(() => cleanup())

const blueprint = createS01FinalTheoryBlueprintV2()
const props = { candidates: [{ player_id: 'liar', display_name: 'Ada' }], theory: { gameId: 'g', voterPlayerId: 'v', whoPlayerId: '', whatChoiceId: '', whyChoiceId: '', revision: 0, submittedAt: '', locked: false, whoChoices: [], whatChoices: blueprint.whatChoices.map(({ id, label }) => ({ id, label })), whyChoices: blueprint.whyChoices.map(({ id, label }) => ({ id, label })) }, selectedWho: null, selectedWhat: null, selectedWhy: null, loading: false, submitting: false, error: null, onWho: vi.fn(), onWhat: vi.fn(), onWhy: vi.fn(), onSubmit: vi.fn() }

describe('PlayerFinalTheoryPanel', () => {
  it('renders the three structured Italian steps and requires all selections', () => {
    render(<PlayerFinalTheoryPanel {...props} />)
    expect(screen.getByRole('heading', { name: 'CHI? COSA? PERCHÉ?' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'CHI?' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'COSA?' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'PERCHÉ?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Conferma la teoria' })).toBeDisabled()
  })

  it('freezes the update action after the authoritative lock', () => {
    render(<PlayerFinalTheoryPanel {...props} theory={{ ...props.theory, revision: 1, locked: true }} selectedWho="liar" selectedWhat={blueprint.correctWhatChoiceId} selectedWhy={blueprint.correctWhyChoiceId} />)
    expect(screen.getByRole('button', { name: 'Aggiorna la teoria' })).toBeDisabled()
  })
})
