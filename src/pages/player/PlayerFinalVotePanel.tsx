import type { PlayerFinalVote, PlayerFinalVoteCandidate } from '../../domain/player/player.final-vote'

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
    <p className="player-overline">Voto finale</p>
    <h2 id="final-vote-title" className="mt-3 text-3xl font-semibold text-primary">Chi credi sia il Bugiardo?</h2>
    {loading && <p className="mt-5 text-muted" role="status">Caricamento candidati…</p>}
    {!loading && submittedVote && submittedName && <div className="player-final-vote-submitted" role="status"><p className="player-final-vote-status">Voto registrato</p><p className="mt-2 text-muted">La tua scelta:</p><strong>{submittedName}</strong><p className="mt-3 text-sm text-muted">Il voto resta modificabile finché la Regia non chiude la fase.</p></div>}
    {!loading && candidates.length > 0 && <><ul className="player-final-vote-list" aria-label="Candidati al voto finale">{candidates.map((candidate) => <li key={candidate.player_id}><button className={`player-final-vote-option ${selectedTargetId === candidate.player_id ? 'is-selected' : ''}`} type="button" aria-pressed={selectedTargetId === candidate.player_id} onClick={() => onSelect(candidate.player_id)}>{candidate.display_name}<span aria-hidden="true">{selectedTargetId === candidate.player_id ? '✓' : '＋'}</span></button></li>)}</ul><fieldset className="mt-6"><legend className="text-sm font-semibold text-primary">Quanto sei sicuro?</legend><div className="mt-3 grid gap-2 sm:grid-cols-3">{([['LOW', 'Poco sicuro'], ['MEDIUM', 'Abbastanza sicuro'], ['HIGH', 'Molto sicuro']] as const).map(([value, label]) => <label key={value} className="action action-secondary cursor-pointer"><input className="mr-2" type="radio" name="final-vote-confidence" value={value} checked={confidence === value} onChange={() => onConfidence(value)} />{label}</label>)}</div></fieldset><button className="action player-final-vote-submit" type="button" disabled={!selectedTargetId || !confidence || submitting || unchanged} onClick={onSubmit}>{submitting ? 'Registrazione in corso…' : submittedVote ? 'Modifica il voto' : 'Conferma il voto'}</button></>}
    {!loading && !submittedVote && candidates.length === 0 && <p className="mt-5 text-muted" role="status">Nessun candidato disponibile in questo momento.</p>}
    {error && <p className="mt-4 text-danger" role="alert">{error}</p>}
  </section>
}
