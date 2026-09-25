import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import PlayerRevealPanel from './PlayerRevealPanel'

const v2Reveal = {
  status: 'AVAILABLE' as const,
  liar_player_id: 'liar', liar_display_name: 'Geni',
  accomplice_player_id: 'accomplice', accomplice_display_name: 'Ada',
  scapegoat_player_id: 'scapegoat', scapegoat_display_name: 'Luca',
  controlled_lie_dimension: '', truthful_value: null, altered_value: null,
  vote_target_player_id: null, vote_target_display_name: null, vote_is_correct: null,
  source_kind: 'BBL_SCENARIO' as const,
  correct_what_label: 'È stata aperta la busta riservata.',
  correct_why_label: 'Ottenere un vantaggio informativo.',
  scapegoat_is_innocent: true,
  reveal_narrative: 'La busta è stata aperta prima del momento autorizzato.',
  scapegoat_explanation: 'Il Capro Espiatorio ha agito legittimamente.',
  theory_submitted: true,
  theory_who_player_id: 'liar', theory_who_display_name: 'Geni',
  theory_what_choice_id: 'what', theory_what_label: 'È stata aperta la busta riservata.',
  theory_why_choice_id: 'why', theory_why_label: 'Ottenere un vantaggio informativo.',
  theory_who_correct: true, theory_what_correct: true, theory_why_correct: false,
  theory_dimensions_correct: 2,
}

describe('PlayerRevealPanel', () => {
  afterEach(cleanup)

  it('renders the compact V2 truth and own theory result', () => {
    render(<PlayerRevealPanel reveal={v2Reveal} />)
    expect(screen.getByText('Verità')).toBeInTheDocument()
    expect(screen.getByText('È stata aperta la busta riservata.')).toBeInTheDocument()
    expect(screen.getByText('Complice: Ada')).toBeInTheDocument()
    expect(screen.getByText('PERCHÉ ✕ · Ottenere un vantaggio informativo.')).toBeInTheDocument()
    expect(screen.getByText('Hai ricostruito 2 su 3 elementi.')).toBeInTheDocument()
  })

  it('does not synthesize a theory for a Player who submitted nothing', () => {
    render(<PlayerRevealPanel reveal={{ ...v2Reveal, theory_submitted: false, theory_dimensions_correct: null }} />)
    expect(screen.getByText('Non hai inviato una teoria finale.')).toBeInTheDocument()
    expect(screen.queryByText(/Hai ricostruito/)).not.toBeInTheDocument()
  })
})
