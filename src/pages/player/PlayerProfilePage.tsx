import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageShell } from '../../components/common/PageShell'
import PlayerAppShell from './PlayerAppShell'
import { getMyJoinState } from '../../domain/player/player.join'
import { loadMyPlayerQuickProfile, saveMyPlayerQuickProfile, type PlayerQuickProfile } from '../../domain/player/player.profile'
import { loadMyPlayerAvatars } from '../../domain/player/player.avatar'
import type { PlayerJoinState } from '../../domain/player/player.join'
import PlayerAvatarStep from './PlayerAvatarStep'
import { profileProgress } from './profile-progress'
import { LineIcon, type PlayerIconName } from './PlayerVisualPrimitives'

type ProfileOption<T extends string> = { value: T; label: string; description: string; icon: PlayerIconName }

const participationOptions: ReadonlyArray<ProfileOption<PlayerQuickProfile['participationLevel']>> = [
  { value: 'low', label: 'Osservo', description: 'Preferisco ascoltare e intervenire quando serve.', icon: 'discovery' },
  { value: 'medium', label: 'Partecipo', description: 'Mi piace alternare ascolto e confronto.', icon: 'conversation' },
  { value: 'high', label: 'Mi espongo', description: 'Mi viene naturale parlare e coinvolgere gli altri.', icon: 'comparison' },
]
const exposureOptions: ReadonlyArray<ProfileOption<PlayerQuickProfile['exposureLevel']>> = [
  { value: 'low', label: 'Discreta', description: 'Preferisco contributi poco esposti.', icon: 'discovery' },
  { value: 'medium', label: 'Serena', description: 'Posso parlare se il momento lo richiede.', icon: 'conversation' },
  { value: 'high', label: 'Aperta', description: 'Mi va bene espormi e fare da raccordo.', icon: 'comparison' },
]
const styleOptions: ReadonlyArray<ProfileOption<PlayerQuickProfile['socialStyle']>> = [
  { value: 'observer', label: 'Osservatore', description: 'Prima ascolto, poi formulo una teoria.', icon: 'discovery' },
  { value: 'balanced', label: 'Equilibrato', description: 'Mi muovo tra analisi e conversazione.', icon: 'conversation' },
  { value: 'expressive', label: 'Espressivo', description: 'Rompo il ghiaccio e tengo vivo il dialogo.', icon: 'comparison' },
]

function ChoiceGroup<T extends string>({ name, value, options, labelledBy, onChange }: { name: string; value: T | null; options: ReadonlyArray<ProfileOption<T>>; labelledBy: string; onChange: (value: T) => void }) {
  return <fieldset className="profile-choice-group" aria-labelledby={labelledBy}>
    <div className="profile-choice-list">{options.map((option) => <label key={option.value} className={`profile-choice ${value === option.value ? 'is-selected' : ''}`}>
      <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
      <LineIcon type={option.icon} size={24} weight={value === option.value ? 'duotone' : 'regular'} />
      <span><strong>{option.label}</strong><small>{option.description}</small></span>
      {value === option.value && <LineIcon type="check" size={18} weight="fill" />}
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
  const [step, setStep] = useState(0)
  const [joinState, setJoinState] = useState<PlayerJoinState | null>(null)
  const [avatarPath, setAvatarPath] = useState<string | null>(null)
  const [avatarComplete, setAvatarComplete] = useState(false)
  // Each question is a new screen: on small phones it must start from the top, not where the last one was scrolled.
  useEffect(() => { window.scrollTo(0, 0) }, [step, avatarComplete])

  useEffect(() => {
    let active = true
    if (!gameCode) return () => { active = false }
    void Promise.all([getMyJoinState(gameCode), loadMyPlayerQuickProfile(gameCode), loadMyPlayerAvatars(gameCode)]).then(([join, saved, avatars]) => {
      if (!active) return
      if (!join.ok || !join.value) { setError(join.ok ? 'Entra nella partita prima di compilare il profilo.' : join.error.userMessage); setLoading(false); return }
      setJoinState(join.value)
      const ownAvatar = avatars.ok ? avatars.value.find((avatar) => avatar.playerId === join.value?.player_id) : null
      setAvatarPath(ownAvatar?.avatarPath ?? null)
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

  const steps = [
    <ChoiceGroup key="participation" labelledBy="profile-question-participation" name="participation" value={profile.participationLevel ?? null} options={participationOptions} onChange={(value) => setProfile((current) => ({ ...current, participationLevel: value }))} />,
    <ChoiceGroup key="exposure" labelledBy="profile-question-exposure" name="exposure" value={profile.exposureLevel ?? null} options={exposureOptions} onChange={(value) => setProfile((current) => ({ ...current, exposureLevel: value }))} />,
    <ChoiceGroup key="style" labelledBy="profile-question-style" name="social-style" value={profile.socialStyle ?? null} options={styleOptions} onChange={(value) => setProfile((current) => ({ ...current, socialStyle: value }))} />,
  ]
  const selected = [profile.participationLevel, profile.exposureLevel, profile.socialStyle][step]
  const advance = () => {
    if (!selected) return
    if (step < steps.length - 1) setStep((value) => value + 1)
  }

  const progress = profileProgress(avatarComplete, step, steps.length)
  return <PageShell title="Come vuoi stare nel gioco?" hideHeading>
    <PlayerAppShell phase={progress.label} progress={progress.progress} progressPercent={progress.percent} phaseMood="phase-profile" className="player-profile-app">
      {loading && <p className="mt-8 text-muted" role="status">Caricamento profilo…</p>}
      {!loading && error && !profile.participationLevel && <div className="mt-8"><p className="text-danger" role="alert">{error}</p><Link className="action action-secondary form-action mt-6 w-fit" to={`/play/${gameCode}`}>Torna al join</Link></div>}
      {!loading && joinState && !avatarComplete && <PlayerAvatarStep gameCode={gameCode!} join={joinState} initialAvatarPath={avatarPath} onComplete={(path) => { setAvatarPath(path); setAvatarComplete(true) }} />}
      {!loading && avatarComplete && (!error || profile.participationLevel) && <form className="profile-form player-profile-form" onSubmit={handleSubmit}>
        <h2 id={`profile-question-${['participation', 'exposure', 'style'][step]}`} className="player-profile-question">{['Come vuoi partecipare?', 'Quanto vuoi esporti?', 'Come vivi il tavolo?'][step]}</h2>
        <p className="player-profile-subtitle">Scegli quello che ti rappresenta di più.</p>
        {steps[step]}
        {error && <p className="text-danger" role="alert">{error}</p>}
        <button className="action" type={step === steps.length - 1 ? 'submit' : 'button'} onClick={step === steps.length - 1 ? undefined : advance} disabled={submitting || !selected || (step === steps.length - 1 && (!profile.participationLevel || !profile.exposureLevel || !profile.socialStyle))}>{step === steps.length - 1 ? (submitting ? 'Salvataggio…' : 'Entra nella serata') : 'Continua'}</button>
      </form>}
    </PlayerAppShell>
  </PageShell>
}
