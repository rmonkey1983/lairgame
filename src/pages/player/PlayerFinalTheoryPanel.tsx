import type { PlayerFinalTheoryV2 } from '../../domain/player/player.final-theory-v2'
import type { PlayerFinalVoteCandidate } from '../../domain/player/player.final-vote'

type Props = Readonly<{
  candidates: readonly PlayerFinalVoteCandidate[]
  theory: PlayerFinalTheoryV2 | null
  selectedWho: string | null
  selectedWhat: string | null
  selectedWhy: string | null
  loading: boolean
  submitting: boolean
  error: string | null
  onWho: (id: string) => void
  onWhat: (id: string) => void
  onWhy: (id: string) => void
  onSubmit: () => void
}>

function choices(items: readonly { id: string; label: string }[], selected: string | null, onSelect: (id: string) => void, label: string) {
  return <fieldset className="player-final-theory-group"><legend>{label}</legend><div className="player-final-theory-options">{items.map((item) => <button key={item.id} className={`player-final-theory-option ${selected === item.id ? 'is-selected' : ''}`} type="button" aria-pressed={selected === item.id} onClick={() => onSelect(item.id)}>{item.label}</button>)}</div></fieldset>
}

export default function PlayerFinalTheoryPanel({ candidates, theory, selectedWho, selectedWhat, selectedWhy, loading, submitting, error, onWho, onWhat, onWhy, onSubmit }: Props) {
  const whoChoices = theory?.whoChoices.length ? theory.whoChoices : candidates.map((candidate) => ({ id: candidate.player_id, label: candidate.display_name }))
  const whatChoices = theory?.whatChoices ?? []
  const whyChoices = theory?.whyChoices ?? []
  return <section className="player-final-vote player-final-theory" aria-labelledby="final-theory-title">
    <p className="player-overline">Ricostruzione finale</p>
    <h2 id="final-theory-title" className="mt-3 text-3xl font-semibold text-primary">CHI? COSA? PERCHÉ?</h2>
    {loading && <p className="mt-5 text-muted" role="status">Caricamento scelte…</p>}
    {!loading && <>
      {choices(whoChoices, selectedWho, onWho, 'CHI?')}
      {choices(whatChoices, selectedWhat, onWhat, 'COSA?')}
      {choices(whyChoices, selectedWhy, onWhy, 'PERCHÉ?')}
      <button className="action player-final-vote-submit" type="button" disabled={!selectedWho || !selectedWhat || !selectedWhy || submitting || theory?.locked === true} onClick={onSubmit}>{submitting ? 'Registrazione in corso…' : theory && theory.revision > 0 ? 'Aggiorna la teoria' : 'Conferma la teoria'}</button>
      {theory && theory.revision > 0 && <p className="player-final-vote-status mt-4" role="status">Teoria registrata · revisione {theory.revision}. {theory.locked ? 'Fase chiusa.' : 'Puoi modificarla prima della chiusura.'}</p>}
    </>}
    {error && <p className="mt-4 text-danger" role="alert">{error}</p>}
  </section>
}
