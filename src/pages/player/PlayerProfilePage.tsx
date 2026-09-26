import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageShell } from '../../components/common/PageShell'
import { getMyJoinState } from '../../domain/player/player.join'
import { loadMyPlayerQuickProfile, saveMyPlayerQuickProfile, type PlayerQuickProfile } from '../../domain/player/player.profile'

const participationOptions: ReadonlyArray<{ value: PlayerQuickProfile['participationLevel']; label: string; description: string }> = [
  { value: 'low', label: 'Osservo', description: 'Preferisco ascoltare e intervenire quando serve.' },
  { value: 'medium', label: 'Partecipo', description: 'Mi piace alternare ascolto e confronto.' },
  { value: 'high', label: 'Coinvolgo', description: 'Mi viene naturale fare domande e collegare persone.' },
]
const exposureOptions: ReadonlyArray<{ value: PlayerQuickProfile['exposureLevel']; label: string; description: string }> = [
  { value: 'low', label: 'Discreta', description: 'Preferisco contributi poco esposti.' },
  { value: 'medium', label: 'Serena', description: 'Posso parlare se il momento lo richiede.' },
  { value: 'high', label: 'Aperta', description: 'Mi va bene espormi e fare da raccordo.' },
]
const styleOptions: ReadonlyArray<{ value: PlayerQuickProfile['socialStyle']; label: string; description: string }> = [
  { value: 'observer', label: 'Osservatore', description: 'Prima ascolto, poi formulo una teoria.' },
  { value: 'balanced', label: 'Equilibrato', description: 'Mi muovo tra analisi e conversazione.' },
  { value: 'expressive', label: 'Espressivo', description: 'Rompo il ghiaccio e tengo vivo il dialogo.' },
]

function ChoiceGroup<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T | null; options: ReadonlyArray<{ value: T; label: string; description: string }>; onChange: (value: T) => void }) {
  return <fieldset className="profile-choice-group">
    <legend>{legend}</legend>
    <div className="profile-choice-list">{options.map((option) => <label key={option.value} className={`profile-choice ${value === option.value ? 'is-selected' : ''}`}>
      <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
      <span><strong>{option.label}</strong><small>{option.description}</small></span>
    </label>)}</div>
  </fieldset>
}

export default function PlayerProfilePage() {
  const { gameCode } = useParams()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<Partial<PlayerQuickProfile>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!gameCode) return () => { active = false }
    void Promise.all([getMyJoinState(gameCode), loadMyPlayerQuickProfile(gameCode)]).then(([join, saved]) => {
      if (!active) return
      if (!join.ok || !join.value) { setError(join.ok ? 'Entra nella partita prima di compilare il profilo.' : join.error.userMessage); setLoading(false); return }
      if (saved.ok && saved.value) setProfile({ participationLevel: saved.value.participationLevel, exposureLevel: saved.value.exposureLevel, socialStyle: saved.value.socialStyle })
      else if (!saved.ok) setError(saved.error.userMessage)
      setLoading(false)
    })
    return () => { active = false }
  }, [gameCode])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!gameCode || !profile.participationLevel || !profile.exposureLevel || !profile.socialStyle || submitting) return
    setSubmitting(true)
    setError(null)
    const result = await saveMyPlayerQuickProfile(gameCode, profile as PlayerQuickProfile)
    if (result.ok) navigate(`/play/${gameCode}/session`, { replace: true })
    else { setError(result.error.userMessage); setSubmitting(false) }
  }

  return <PageShell eyebrow="Quick profile" title="Come vuoi stare nel gioco?">
    <div className="max-w-xl">
      <p className="max-w-md text-lg leading-7 text-muted">Tre risposte veloci. Servono a proporti interazioni adatte a te, non a cambiarti ruolo.</p>
      {loading && <p className="mt-8 text-muted" role="status">Caricamento profilo…</p>}
      {!loading && error && !profile.participationLevel && <div className="mt-8"><p className="text-danger" role="alert">{error}</p><Link className="action action-secondary form-action mt-6 w-fit" to={`/play/${gameCode}`}>Torna al join</Link></div>}
      {!loading && (!error || profile.participationLevel) && <form className="profile-form mt-8" onSubmit={handleSubmit}>
        <ChoiceGroup legend="Quanto vuoi partecipare?" name="participation" value={profile.participationLevel ?? null} options={participationOptions} onChange={(value) => setProfile((current) => ({ ...current, participationLevel: value }))} />
        <ChoiceGroup legend="Quanto vuoi esporti?" name="exposure" value={profile.exposureLevel ?? null} options={exposureOptions} onChange={(value) => setProfile((current) => ({ ...current, exposureLevel: value }))} />
        <ChoiceGroup legend="Qual è il tuo stile?" name="social-style" value={profile.socialStyle ?? null} options={styleOptions} onChange={(value) => setProfile((current) => ({ ...current, socialStyle: value }))} />
        {error && <p className="text-danger" role="alert">{error}</p>}
        <button className="action form-action" type="submit" disabled={submitting || !profile.participationLevel || !profile.exposureLevel || !profile.socialStyle}>{submitting ? 'Salvataggio…' : 'Continua'}</button>
      </form>}
    </div>
  </PageShell>
}
