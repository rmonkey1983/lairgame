import type { TableTheoryCandidate, TableTheoryCheckpoint, TableTheoryConfidence, TableTheoryEntry } from '../../domain/player/player.table-theory'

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

export default function PlayerTableTheoryPanel({ checkpoint, entries, candidates, selectedPlayerId, confidence, reason, submitting, error, onPlayer, onConfidence, onReason, onSubmit }: Props) {
  const latest = [...entries].filter((entry) => entry.checkpoint === checkpoint).sort((a, b) => b.revision - a.revision)[0]
  return <section className="player-primary-moment mt-10" aria-labelledby={`table-theory-${checkpoint}`}>
    <p className="player-overline">Teoria del tavolo · {checkpoint === 'CHECKPOINT_1' ? 'primo confronto' : 'prima del voto'}</p>
    <h2 id={`table-theory-${checkpoint}`} className="mt-3 text-2xl font-semibold text-primary">Chi ti sembra più sospetto?</h2>
    <p className="mt-3 leading-7 text-text">Metti a fuoco un’ipotesi da portare nella conversazione. Puoi cambiarla: non è un punteggio.</p>
    {latest && <p className="mt-4 text-sm text-muted">Ultima teoria: {latest.suspectedPlayerName} · {latest.confidence} · {latest.reason}</p>}
    <div className="mt-6 grid gap-4">
      <label className="grid gap-2 text-sm font-semibold text-primary" htmlFor={`theory-player-${checkpoint}`}>Sospetto
        <select id={`theory-player-${checkpoint}`} className="form-input" value={selectedPlayerId} onChange={(event) => onPlayer(event.target.value)}>
          <option value="">Scegli una persona</option>
          {candidates.map((candidate) => <option key={candidate.playerId} value={candidate.playerId}>{candidate.displayName}</option>)}
        </select>
      </label>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold text-primary">Confidenza</legend>
        <div className="flex flex-wrap gap-2">{(['LOW', 'MEDIUM', 'HIGH'] as const).map((value) => <label key={value} className="action action-secondary cursor-pointer"><input className="mr-2" type="radio" name={`theory-confidence-${checkpoint}`} checked={confidence === value} onChange={() => onConfidence(value)} />{value}</label>)}</div>
      </fieldset>
      <label className="grid gap-2 text-sm font-semibold text-primary" htmlFor={`theory-reason-${checkpoint}`}>Perché, in breve
        <textarea id={`theory-reason-${checkpoint}`} className="form-input min-h-24" maxLength={280} value={reason} onChange={(event) => onReason(event.target.value)} />
      </label>
      {error && <p className="text-danger" role="alert">{error}</p>}
      <button className="action w-fit" type="button" disabled={submitting || !selectedPlayerId || !reason.trim()} onClick={onSubmit}>{submitting ? 'Salvataggio…' : 'Salva teoria'}</button>
    </div>
  </section>
}
