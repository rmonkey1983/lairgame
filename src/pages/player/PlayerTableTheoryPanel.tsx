import type { TableTheoryCandidate, TableTheoryCheckpoint, TableTheoryConfidence, TableTheoryEntry } from '../../domain/player/player.table-theory'
import { PlayerChoiceCard, SegmentedConfidence } from './PlayerVisualPrimitives'

type Props = {
  checkpoint: TableTheoryCheckpoint
  entries: readonly TableTheoryEntry[]
  candidates: readonly TableTheoryCandidate[]
  selectedPlayerId: string
  confidence: TableTheoryConfidence
  reason: string
  submitting: boolean
  error: string | null
  onPlayer: (value: string) => void
  onConfidence: (value: TableTheoryConfidence) => void
  onReason: (value: string) => void
  onSubmit: () => void
}

const confidenceLabels = { LOW: 'poco sicuri', MEDIUM: 'abbastanza sicuri', HIGH: 'molto sicuri' } as const

export default function PlayerTableTheoryPanel({ checkpoint, entries, candidates, selectedPlayerId, confidence, reason, submitting, error, onPlayer, onConfidence, onReason, onSubmit }: Props) {
  const latest = [...entries].filter((entry) => entry.checkpoint === checkpoint).sort((a, b) => b.revision - a.revision)[0]
  return <section className="player-primary-moment player-table-theory-screen" aria-labelledby={`table-theory-${checkpoint}`}>
    <p className="player-overline">Teoria del tavolo, {checkpoint === 'CHECKPOINT_1' ? '1 di 2' : '2 di 2'}</p>
    <h2 id={`table-theory-${checkpoint}`}>Chi vi convince meno?</h2>
    <p className="player-copy">Scegliete una teoria insieme.</p>
    {latest && <p className="mt-4 text-sm text-muted">Ultima teoria: {latest.suspectedPlayerName}, {confidenceLabels[latest.confidence]}, {latest.reason}</p>}
    <div className="mt-6 grid gap-4">
      <fieldset className="field"><legend>Sospetto</legend>
        <div className="player-choice-grid" role="group" aria-label="Sospetto del tavolo">
          {candidates.map((candidate) => <PlayerChoiceCard key={candidate.playerId} name={candidate.displayName} avatarPath={candidate.avatarPath} selected={selectedPlayerId === candidate.playerId} onSelect={() => onPlayer(candidate.playerId)} />)}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend >Confidenza</legend>
        <SegmentedConfidence name={`theory-confidence-${checkpoint}`} value={confidence} onChange={onConfidence} />
      </fieldset>
      <label className="field" htmlFor={`theory-reason-${checkpoint}`}>Perché, in breve
        <textarea id={`theory-reason-${checkpoint}`} className="form-input" maxLength={280} placeholder="Quale dettaglio vi ha fatto dubitare?" value={reason} onChange={(event) => onReason(event.target.value)} />
      </label>
      {error && <p className="text-danger" role="alert">{error}</p>}
      <button className="action" type="button" disabled={submitting || !selectedPlayerId || !reason.trim()} onClick={onSubmit}>{submitting ? 'Salvataggio…' : 'Salva teoria'}</button>
    </div>
  </section>
}
