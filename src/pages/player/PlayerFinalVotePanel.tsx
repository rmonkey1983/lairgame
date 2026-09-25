import type { PlayerFinalVote, PlayerFinalVoteCandidate } from '../../domain/player/player.final-vote'

type Props = Readonly<{
  candidates: readonly PlayerFinalVoteCandidate[]
  selectedTargetId: string | null
  submittedVote: PlayerFinalVote | null
  loading: boolean
  submitting: boolean
  error: string | null
  onSelect: (playerId: string) => void
  onSubmit: () => void
}>

export default function PlayerFinalVotePanel({ candidates, selectedTargetId, submittedVote, loading, submitting, error, onSelect, onSubmit }: Props) {
  const submittedName = submittedVote ? candidates.find((candidate) => candidate.player_id === submittedVote.target_player_id)?.display_name : null
  return <section className="player-final-vote" aria-labelledby="final-vote-title">
    <p className="player-overline">Voto finale</p>
    <h2 id="final-vote-title" className="mt-3 text-3xl font-semibold text-primary">Chi credi sia il Bugiardo?</h2>
    {loading && <p className="mt-5 text-muted" role="status">Caricamento candidati…</p>}
    {!loading && submittedVote && submittedName && <div className="player-final-vote-submitted" role="status"><p className="player-final-vote-status">Voto registrato</p><p className="mt-2 text-muted">La tua scelta:</p><strong>{submittedName}</strong><p className="mt-3 text-sm text-muted">Il voto resta modificabile finché la Regia non chiude la fase.</p></div>}
    {!loading && candidates.length > 0 && <><ul className="player-final-vote-list" aria-label="Candidati al voto finale">{candidates.map((candidate) => <li key={candidate.player_id}><button className={`player-final-vote-option ${selectedTargetId === candidate.player_id ? 'is-selected' : ''}`} type="button" aria-pressed={selectedTargetId === candidate.player_id} onClick={() => onSelect(candidate.player_id)}>{candidate.display_name}<span aria-hidden="true">{selectedTargetId === candidate.player_id ? '✓' : '＋'}</span></button></li>)}</ul><button className="action player-final-vote-submit" type="button" disabled={!selectedTargetId || submitting || selectedTargetId === submittedVote?.target_player_id} onClick={onSubmit}>{submitting ? 'Registrazione in corso…' : submittedVote ? 'Modifica il voto' : 'Conferma il voto'}</button></>}
    {!loading && !submittedVote && candidates.length === 0 && <p className="mt-5 text-muted" role="status">Nessun candidato disponibile in questo momento.</p>}
    {error && <p className="mt-4 text-danger" role="alert">{error}</p>}
  </section>
}
