import { ActHeader } from '../../components/show/ActHeader'
import { Countdown } from '../../components/show/Countdown'
import type { ActCountdown } from '../../domain/game/act-countdown'
import type { PlayerFinalVote, PlayerFinalVoteCandidate } from '../../domain/player/player.final-vote'
import { PlayerChoiceCard, SegmentedConfidence } from './PlayerVisualPrimitives'

type Props = Readonly<{
  candidates: readonly PlayerFinalVoteCandidate[]
  selectedTargetId: string | null
  confidence: PlayerFinalVote['confidence']
  submittedVote: PlayerFinalVote | null
  loading: boolean
  submitting: boolean
  error: string | null
  countdown?: ActCountdown | null
  onSelect: (playerId: string) => void
  onConfidence: (confidence: Exclude<PlayerFinalVote['confidence'], null>) => void
  onSubmit: () => void
}>

export default function PlayerFinalVotePanel({ candidates, selectedTargetId, confidence, submittedVote, loading, submitting, error, countdown, onSelect, onConfidence, onSubmit }: Props) {
  const submittedName = submittedVote ? candidates.find((candidate) => candidate.player_id === submittedVote.target_player_id)?.display_name : null
  const unchanged = selectedTargetId === submittedVote?.target_player_id && confidence === submittedVote?.confidence
  return <section className="player-final-vote" aria-labelledby="final-vote-title">
    <ActHeader phase="final_vote" />
    <h2 id="final-vote-title" className="show-title">Un nome.</h2>
    {countdown && <Countdown countdown={countdown} caption="alla chiusura" size="md" />}
    <p className="player-final-vote-subtitle">Chi è il Bugiardo?</p>
    {loading && <p className="mt-5 text-muted" role="status">Caricamento candidati…</p>}
    {!loading && submittedVote && submittedName && <div className="player-final-vote-submitted" role="status"><p className="player-final-vote-status">Voto registrato</p><p className="mt-2 text-muted">La tua scelta:</p><strong>{submittedName}</strong><p className="mt-3 text-sm text-muted">Il voto resta modificabile finché la Regia non chiude la fase.</p></div>}
    {!loading && candidates.length > 0 && <>
      <div className="player-choice-grid player-final-vote-grid" role="group" aria-label="Candidati al voto finale">
        {candidates.map((candidate) => <div key={candidate.player_id} className="show-candidate"><PlayerChoiceCard name={candidate.display_name} meta={candidate.table_number ? `tavolo ${candidate.table_number}` : undefined} avatarPath={candidate.avatar_path} selected={selectedTargetId === candidate.player_id} onSelect={() => onSelect(candidate.player_id)} /></div>)}
      </div>
      <fieldset className="mt-6"><legend >Quanto ti senti sicuro della scelta?</legend><SegmentedConfidence name="final-vote-confidence" value={confidence} onChange={onConfidence} /></fieldset>
      <button className="show-action player-final-vote-submit" type="button" disabled={!selectedTargetId || !confidence || submitting || unchanged} onClick={onSubmit}>{submitting ? 'Registrazione in corso…' : submittedVote ? 'Modifica il voto' : 'Conferma il voto'}</button>
    </>}
    {!loading && !submittedVote && candidates.length === 0 && <p className="mt-5 text-muted" role="status">Nessun candidato disponibile in questo momento.</p>}
    {error && <p className="mt-4 text-danger" role="alert">{error}</p>}
  </section>
}
