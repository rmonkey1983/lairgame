import { useState } from 'react'
import type { PlayerFeedback, PlayerFeedbackInput } from '../../domain/player/player.feedback'

type Props = { existing: PlayerFeedback | null; submitting: boolean; error: string | null; onSubmit: (input: PlayerFeedbackInput) => void }
type ScoreField = 'fun' | 'involvement' | 'comfort' | 'recommendScore'

const questions: ReadonlyArray<{ label: string; field: ScoreField; values: readonly number[]; low: string; high: string }> = [
  { label: 'Divertimento', field: 'fun', values: [1, 2, 3, 4, 5], low: 'Poco', high: 'Molto' },
  { label: 'Coinvolgimento', field: 'involvement', values: [1, 2, 3, 4, 5], low: 'Poco', high: 'Molto' },
  { label: 'Ti sentivi a tuo agio?', field: 'comfort', values: [1, 2, 3, 4, 5], low: 'Poco', high: 'Molto' },
  { label: 'Lo consiglieresti?', field: 'recommendScore', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], low: 'No', high: 'Certo' },
]

export default function PlayerFeedbackPanel({ existing, submitting, error, onSubmit }: Props) {
  const [input, setInput] = useState<PlayerFeedbackInput>({ fun: existing?.fun ?? 0, involvement: existing?.involvement ?? 0, comfort: existing?.comfort ?? 0, recommendScore: existing?.recommendScore ?? -1, memorableMoment: existing?.memorableMoment ?? '' })
  const ready = input.fun > 0 && input.involvement > 0 && input.comfort > 0 && input.recommendScore >= 0
  if (existing) return <section className="player-primary-moment" aria-labelledby="feedback-title"><h2 id="feedback-title">Grazie. Questa volta ti crediamo.</h2><p className="text-success" role="status">Feedback ricevuto.</p></section>
  return <section className="player-primary-moment feedback" aria-labelledby="feedback-title">
    <h2 id="feedback-title">Com’è andata? Niente bugie.</h2>
    {questions.map(({ label, field, values, low, high }) => <fieldset key={field}><legend>{label}</legend>
      <div className={values.length > 5 ? 'score-row score-row-wide' : 'score-row'}>{values.map((value) => <label key={value} className={input[field] === value ? 'is-selected' : ''}><input className="sr-only" type="radio" name={field} checked={input[field] === value} onChange={() => setInput((current) => ({ ...current, [field]: value }))} />{value}</label>)}</div>
      <p className="score-ends" aria-hidden="true"><span>{low}</span><span>{high}</span></p>
    </fieldset>)}
    <label className="field" htmlFor="feedback-moment">Il momento che racconterai (facoltativo)
      <textarea id="feedback-moment" maxLength={500} rows={3} value={input.memorableMoment ?? ''} onChange={(event) => setInput((current) => ({ ...current, memorableMoment: event.target.value }))} />
    </label>
    {error && <p className="text-danger" role="alert">{error}</p>}
    <button className="action" type="button" disabled={submitting || !ready} onClick={() => onSubmit(input)}>{submitting ? 'Invio…' : 'Invia feedback'}</button>
  </section>
}
