import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import PlayerRevealPanel from './PlayerRevealPanel'

afterEach(() => cleanup())

const reveal = {
  status: 'AVAILABLE' as const,
  liar_player_id: 'liar', liar_display_name: 'Marco',
  accomplice_player_id: 'accomplice', accomplice_display_name: 'Ada',
  scapegoat_player_id: 'scapegoat', scapegoat_display_name: 'Luca',
  controlled_lie_dimension: null, truthful_value: null, altered_value: null,
  vote_target_player_id: 'liar', vote_target_display_name: 'Marco', vote_is_correct: true,
  source_kind: 'BBL_SCENARIO' as const,
  correct_what_label: 'La busta riservata', correct_why_label: 'Ottenere un vantaggio',
  reveal_narrative: 'La verità della serata.', scapegoat_explanation: null,
  theory_submitted: false,
}

describe('PlayerRevealPanel', () => {
  it('shows Player-safe key evidence and confidence aggregate', () => {
    render(<PlayerRevealPanel
      reveal={reveal}
      keyEvidence={[{ evidenceId: 'e1', text: 'La busta è stata aperta prima del momento autorizzato.' }]}
      aggregates={{
        voteDistribution: [{ playerId: 'liar', displayName: 'Marco', votes: 3 }],
        confidenceDistribution: { LOW: 2, MEDIUM: 1, HIGH: 0 },
        theoryChanges: [{ tableNumber: 1, initialPlayerName: 'Marco', finalPlayerName: 'Luca', checkpoint: 'CHECKPOINT_1' }],
      }}
    />)
    expect(screen.getByRole('heading', { name: 'Indizi chiave' })).toBeInTheDocument()
    expect(screen.getByText('La busta è stata aperta prima del momento autorizzato.')).toBeInTheDocument()
    expect(screen.getByText('Poco sicuro: 2')).toBeInTheDocument()
    expect(screen.getByText('Il tavolo 1 è passato da Marco a Luca.')).toBeInTheDocument()
  })
})
