import type { TableTheoryCandidate, TableTheoryCheckpoint, TableTheoryConfidence, TableTheoryEntry, TableTheoryOptions } from '../../domain/player/player.table-theory'
import { PlayerChoiceCard, SegmentedConfidence } from './PlayerVisualPrimitives'

type Props = {
  checkpoint: TableTheoryCheckpoint
  entries: readonly TableTheoryEntry[]
  candidates: readonly TableTheoryCandidate[]
  options?: TableTheoryOptions | null
  selectedPlayerId: string
  confidence: TableTheoryConfidence
  reason: string
  selectedCentralLieId?: string | null
  selectedEvidenceIds?: readonly string[]
  submitting: boolean
  error: string | null
  onPlayer: (value: string) => void
  onConfidence: (value: TableTheoryConfidence) => void
  onReason: (value: string) => void
  onCentralLie?: (value: string) => void
  onEvidence?: (value: string) => void
  onSubmit: () => void
}

const confidenceLabels = { LOW: 'poco sicuri', MEDIUM: 'abbastanza sicuri', HIGH: 'molto sicuri' } as const
const MAX_EVIDENCE = 2
/** Scenario labels are full sentences; inside the summary they lose their closing full stop. */
const sentence = (text: string) => text.trim().replace(/[.\s]+$/, '')

export default function PlayerTableTheoryPanel({ checkpoint, entries, candidates, options, selectedPlayerId, confidence, reason, selectedCentralLieId = null, selectedEvidenceIds = [], submitting, error, onPlayer, onConfidence, onReason, onCentralLie, onEvidence, onSubmit }: Props) {
  const finalTheory = checkpoint === 'CHECKPOINT_2'
  const latest = [...entries].filter((entry) => entry.checkpoint === checkpoint).sort((a, b) => b.revision - a.revision)[0]
  const evidenceChoices = options?.evidenceChoices ?? []
  const evidenceLabel = (id: string) => evidenceChoices.find((choice) => choice.id === id)?.label ?? id
  const ready = Boolean(selectedPlayerId && reason.trim() && (!finalTheory || selectedCentralLieId))
  const missing = [!selectedPlayerId && 'scegliete un sospetto', finalTheory && !selectedCentralLieId && 'indicate la menzogna centrale', !reason.trim() && 'scrivete il perché'].filter(Boolean)
  return <section className="player-primary-moment player-table-theory-screen" aria-labelledby={`table-theory-${checkpoint}`}>
    <p className="player-overline">Teoria del tavolo, {finalTheory ? '2 di 2' : '1 di 2'}</p>
    <h2 id={`table-theory-${checkpoint}`}>{finalTheory ? 'La versione del tavolo.' : 'Chi vi convince meno?'}</h2>
    <p className="player-copy">{finalTheory ? 'Una risposta per tutto il tavolo: menzogna centrale e prove valgono punti per tutti voi.' : 'Scegliete una teoria insieme.'}</p>
    <div className="mt-6 grid gap-4">
      <fieldset className="field"><legend>Sospetto</legend>
        <div className="player-choice-grid" role="group" aria-label="Sospetto del tavolo">
          {candidates.map((candidate) => <PlayerChoiceCard key={candidate.playerId} name={candidate.displayName} avatarPath={candidate.avatarPath} selected={selectedPlayerId === candidate.playerId} onSelect={() => onPlayer(candidate.playerId)} />)}
        </div>
      </fieldset>
      {finalTheory && <fieldset className="player-final-scoring-group"><legend>Qual è la menzogna centrale?</legend>
        <div className="player-final-scoring-options" role="group" aria-label="Menzogna centrale">
          {(options?.centralLieChoices ?? []).map((choice) => <button key={choice.id} type="button" className={`player-final-scoring-choice ${selectedCentralLieId === choice.id ? 'is-selected' : ''}`} aria-pressed={selectedCentralLieId === choice.id} onClick={() => onCentralLie?.(choice.id)}>{choice.label}</button>)}
        </div>
      </fieldset>}
      {finalTheory && <fieldset className="player-final-scoring-group"><legend>Prove a sostegno, {selectedEvidenceIds.length}/{MAX_EVIDENCE}</legend>
        {evidenceChoices.length === 0
          ? <p className="text-sm text-muted">Al vostro tavolo non è ancora arrivata nessuna prova da citare.</p>
          : <div className="player-final-scoring-options" role="group" aria-label="Prove a sostegno">
            {evidenceChoices.map((choice) => {
              const selected = selectedEvidenceIds.includes(choice.id)
              return <button key={choice.id} type="button" className={`player-final-scoring-choice ${selected ? 'is-selected' : ''}`} aria-pressed={selected} disabled={!selected && selectedEvidenceIds.length >= MAX_EVIDENCE} onClick={() => onEvidence?.(choice.id)}>{choice.label}</button>
            })}
          </div>}
        <p className="mt-2 text-xs text-muted">Potete citare fino a due prove arrivate a chiunque del vostro tavolo.</p>
      </fieldset>}
      <fieldset className="grid gap-2">
        <legend >Confidenza</legend>
        <SegmentedConfidence name={`theory-confidence-${checkpoint}`} value={confidence} onChange={onConfidence} />
      </fieldset>
      <label className="field" htmlFor={`theory-reason-${checkpoint}`}>Perché, in breve
        <textarea id={`theory-reason-${checkpoint}`} className="form-input" maxLength={280} placeholder="Quale dettaglio vi ha fatto dubitare?" value={reason} onChange={(event) => onReason(event.target.value)} />
      </label>
      {error && <p className="text-danger" role="alert">{error}</p>}
      {latest && <p className="player-theory-saved" role="status"><strong>Teoria salvata</strong> {[latest.suspectedPlayerName, confidenceLabels[latest.confidence], latest.reason, latest.centralLieLabel && `menzogna: ${latest.centralLieLabel}`, latest.evidenceIds.length > 0 && `prove: ${latest.evidenceIds.map(evidenceLabel).map(sentence).join('; ')}`].filter(Boolean).map((part) => sentence(String(part))).join(' · ')}</p>}
      {!ready && !submitting && <p className="player-theory-missing">Per salvare: {missing.join(', ')}.</p>}
      <button className="action" type="button" disabled={submitting || !ready} onClick={onSubmit}>{submitting ? 'Salvataggio…' : latest ? 'Aggiorna teoria' : 'Salva teoria'}</button>
    </div>
  </section>
}
