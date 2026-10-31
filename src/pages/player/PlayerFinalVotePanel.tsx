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
  onSelect: (playerId: string) => void
  onConfidence: (confidence: Exclude<PlayerFinalVote['confidence'], null>) => void
  onSubmit: () => void
}>

export default function PlayerFinalVotePanel({ candidates, selectedTargetId, confidence, submittedVote, loading, submitting, error, onSelect, onConfidence, onSubmit }: Props) {
  const submittedName = submittedVote ? candidates.find((candidate) => candidate.player_id === submittedVote.target_player_id)?.display_name : null
  const unchanged = selectedTargetId === submittedVote?.target_player_id && confidence === submittedVote?.confidence
  return <section className="player-final-vote" aria-labelledby="final-vote-title">
    <p className="player-overline">Decisione finale</p>
    <h2 id="final-vote-title" className="mt-3 text-3xl font-semibold text-primary">È il momento.</h2>
    <p className="player-final-vote-subtitle">Chi è il Bugiardo?</p>
    {loading && <p className="mt-5 text-muted" role="status">Caricamento candidati…</p>}
    {!loading && submittedVote && submittedName && <div className="player-final-vote-submitted" role="status"><p className="player-final-vote-status">Voto registrato</p><p className="mt-2 text-muted">La tua scelta:</p><strong>{submittedName}</strong><p className="mt-3 text-sm text-muted">Il voto resta modificabile finché la Regia non chiude la fase.</p></div>}
    {!loading && candidates.length > 0 && <><div className="player-choice-grid player-final-vote-grid" role="group" aria-label="Candidati al voto finale">{candidates.map((candidate) => <PlayerChoiceCard key={candidate.player_id} name={candidate.display_name} avatarPath={candidate.avatar_path} selected={selectedTargetId === candidate.player_id} onSelect={() => onSelect(candidate.player_id)} />)}</div><fieldset className="mt-6"><legend className="text-sm font-semibold text-primary">Quanto siete sicuri?</legend><SegmentedConfidence name="final-vote-confidence" value={confidence} onChange={onConfidence} /></fieldset><button className="action player-final-vote-submit" type="button" disabled={!selectedTargetId || !confidence || submitting || unchanged} onClick={onSubmit}>{submitting ? 'Registrazione in corso…' : submittedVote ? 'Modifica il voto' : 'Blocca il voto'}</button></>}
    {!loading && !submittedVote && candidates.length === 0 && <p className="mt-5 text-muted" role="status">Nessun candidato disponibile in questo momento.</p>}
    {error && <p className="mt-4 text-danger" role="alert">{error}</p>}
  </section>
}
