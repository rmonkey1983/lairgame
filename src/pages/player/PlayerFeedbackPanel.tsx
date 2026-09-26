import { useState } from 'react'
import type { PlayerFeedback, PlayerFeedbackInput } from '../../domain/player/player.feedback'

type Props = { existing: PlayerFeedback | null; submitting: boolean; error: string | null; onSubmit: (input: PlayerFeedbackInput) => void }

export default function PlayerFeedbackPanel({ existing, submitting, error, onSubmit }: Props) {
  const [input, setInput] = useState<PlayerFeedbackInput>({ fun: existing?.fun ?? 0, involvement: existing?.involvement ?? 0, comfort: existing?.comfort ?? 0, recommendScore: existing?.recommendScore ?? -1, memorableMoment: existing?.memorableMoment ?? '' })
  const rating = (label: string, field: 'fun' | 'involvement' | 'comfort') => <fieldset className="grid gap-2"><legend className="text-sm font-semibold text-primary">{label}</legend><div className="flex flex-wrap gap-2">{[1, 2, 3, 4, 5].map((value) => <label key={value} className="action action-secondary cursor-pointer"><input className="mr-2" type="radio" name={field} checked={input[field] === value} onChange={() => setInput((current) => ({ ...current, [field]: value }))} />{value}</label>)}</div></fieldset>
  const ready = input.fun > 0 && input.involvement > 0 && input.comfort > 0 && input.recommendScore >= 0
  return <section className="player-primary-moment mt-10" aria-labelledby="feedback-title">
    <p className="player-overline">Dopo partita</p><h2 id="feedback-title" className="mt-3 text-2xl font-semibold text-primary">Com’è andata?</h2>
    {existing ? <p className="mt-3 text-success">Feedback ricevuto. Grazie.</p> : <div className="mt-6 grid gap-5">{rating('Divertimento', 'fun')}{rating('Coinvolgimento', 'involvement')}{rating('Comfort', 'comfort')}<label className="grid gap-2 text-sm font-semibold text-primary" htmlFor="feedback-recommend">Lo consiglieresti? (0–10)<input id="feedback-recommend" className="form-input" type="number" min="0" max="10" value={input.recommendScore < 0 ? '' : input.recommendScore} onChange={(event) => setInput((current) => ({ ...current, recommendScore: Number(event.target.value) }))} /></label><label className="grid gap-2 text-sm font-semibold text-primary" htmlFor="feedback-moment">Momento memorabile <textarea id="feedback-moment" className="form-input min-h-20" maxLength={500} value={input.memorableMoment ?? ''} onChange={(event) => setInput((current) => ({ ...current, memorableMoment: event.target.value }))} /></label>{error && <p className="text-danger" role="alert">{error}</p>}<button className="action w-fit" type="button" disabled={submitting || !ready} onClick={() => onSubmit(input)}>{submitting ? 'Invio…' : 'Invia feedback'}</button></div>}
  </section>
}
