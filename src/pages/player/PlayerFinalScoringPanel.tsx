import type { PlayerFinalScoringAnswer, PlayerFinalScoringChoice, PlayerFinalScoringOptions } from '../../domain/player/player.final-scoring'
import { SegmentedConfidence } from './PlayerVisualPrimitives'

type Props = Readonly<{
  options: PlayerFinalScoringOptions | null
  answer: PlayerFinalScoringAnswer | null
  selectedLiarId: string | null
  selectedCentralLieId: string | null
  selectedEvidenceIds: readonly string[]
  confidence: PlayerFinalScoringAnswer['confidence']
  loading: boolean
  submitting: boolean
  error: string | null
  onLiar: (id: string) => void
  onCentralLie: (id: string) => void
  onEvidence: (id: string) => void
  onConfidence: (confidence: Exclude<PlayerFinalScoringAnswer['confidence'], null>) => void
  onSubmit: () => void
}>

function ChoiceList({ label, choices, selected, onSelect, disabled = false }: { label: string; choices: readonly PlayerFinalScoringChoice[]; selected: string | null; onSelect: (id: string) => void; disabled?: boolean }) {
  return <fieldset className="player-final-scoring-group"><legend>{label}</legend><div className="player-final-scoring-options" role="group" aria-label={label}>{choices.map((choice) => <button key={choice.id} type="button" className={`player-final-scoring-choice ${selected === choice.id ? 'is-selected' : ''}`} aria-pressed={selected === choice.id} disabled={disabled} onClick={() => onSelect(choice.id)}>{choice.label}</button>)}</div></fieldset>
}

export default function PlayerFinalScoringPanel({ options, answer, selectedLiarId, selectedCentralLieId, selectedEvidenceIds, confidence, loading, submitting, error, onLiar, onCentralLie, onEvidence, onConfidence, onSubmit }: Props) {
  if (loading) return <section className="player-final-scoring" aria-labelledby="final-scoring-title"><p className="player-overline">Punteggio investigativo</p><h2 id="final-scoring-title" className="mt-3 text-3xl font-semibold text-primary">Ricostruisci l&apos;evento.</h2><p className="mt-5 text-muted" role="status">Caricamento opzioni sicure…</p></section>
  if (!options?.required) return null
  const locked = options.locked || answer?.locked === true || answer !== null
  const evidenceLabel = selectedEvidenceIds.length === 1 ? 'Evidenza canonica · 1/2' : `Evidenze canoniche · ${selectedEvidenceIds.length}/2`
  return <section className="player-final-scoring" aria-labelledby="final-scoring-title">
    <p className="player-overline">Punteggio investigativo</p>
    <h2 id="final-scoring-title" className="mt-3 text-3xl font-semibold text-primary">Ricostruisci l&apos;evento.</h2>
    <p className="player-final-vote-subtitle">Risposta privata. Il server calcola il punteggio dopo la chiusura.</p>
    <ChoiceList label="Chi è il Bugiardo?" choices={options.liarChoices} selected={selectedLiarId} onSelect={onLiar} disabled={locked} />
    <ChoiceList label="Qual è la menzogna centrale?" choices={options.centralLieChoices} selected={selectedCentralLieId} onSelect={onCentralLie} disabled={locked} />
    <fieldset className="player-final-scoring-group"><legend>{evidenceLabel}</legend><div className="player-final-scoring-options" role="group" aria-label="Evidenze canoniche">{options.evidenceChoices.map((choice) => <button key={choice.id} type="button" className={`player-final-scoring-choice ${selectedEvidenceIds.includes(choice.id) ? 'is-selected' : ''}`} aria-pressed={selectedEvidenceIds.includes(choice.id)} disabled={locked || (!selectedEvidenceIds.includes(choice.id) && selectedEvidenceIds.length >= 2)} onClick={() => onEvidence(choice.id)}>{choice.label}</button>)}</div><p className="mt-2 text-xs text-muted">Puoi selezionare fino a due evidenze tra quelle ricevute.</p></fieldset>
    <fieldset className="mt-6"><legend className="text-sm font-semibold text-primary">Quanto siete sicuri?</legend><SegmentedConfidence name="final-scoring-confidence" value={confidence} onChange={onConfidence} /></fieldset>
    <button className="action player-final-vote-submit" type="button" disabled={locked || !selectedLiarId || !selectedCentralLieId || !confidence || submitting} onClick={onSubmit}>{submitting ? 'Registrazione in corso…' : answer ? 'Risposta registrata' : 'Conferma risposta'}</button>
    {answer && <p className="player-final-vote-status mt-4" role="status">Risposta registrata · revisione {answer.revision}. Attendi la chiusura della Regia.</p>}
    {error && <p className="mt-4 text-danger" role="alert">{error}</p>}
  </section>
}
