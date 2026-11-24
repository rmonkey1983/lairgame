import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageShell } from '../../components/common/PageShell'
import { getMyJoinState } from '../../domain/player/player.join'
import { requestPlayerRecovery } from '../../domain/player/player.recovery'

export default function PlayerRecoveryPage() {
  const { gameCode } = useParams()
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  // The new device cannot receive game broadcasts before approval, so it polls its own join state.
  useEffect(() => {
    if (!message || !gameCode) return
    const poll = window.setInterval(() => { void getMyJoinState(gameCode).then((result) => { if (result.ok && result.value) navigate(`/play/${gameCode}/session`, { replace: true }) }) }, 3000)
    return () => window.clearInterval(poll)
  }, [gameCode, message, navigate])
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setMessage(null); setPending(true)
    const result = await requestPlayerRecovery(gameCode ?? '', code)
    if (result.ok) setMessage('Richiesta inviata. Attendi la conferma della Regia su questo dispositivo.')
    else setError(result.error.userMessage)
    setPending(false)
  }
  return <PageShell title="Riprendi il tuo posto">
    <div className="entry">
      <p className="text-text">La Regia deve identificarti di persona e autorizzare il recupero. Non condividere token o credenziali.</p>
      <form className="form" onSubmit={handleSubmit}>
        <label className="field" htmlFor="recovery-code">Codice monouso della Regia
          <input id="recovery-code" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required minLength={12} autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX" />
        </label>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {message && <><p role="status" className="text-success">{message}</p><Link className="text-sm text-primary underline-offset-4" to={`/play/${gameCode}/session`}>Apri la partita dopo l’approvazione</Link></>}
        <button className="action" type="submit" disabled={pending}>{pending ? 'Invio…' : 'Invia richiesta alla Regia'}</button>
      </form>
      <Link className="mt-6 inline-block text-sm text-primary underline-offset-4" to={`/play/${gameCode}`}>Torna all’ingresso</Link>
    </div>
  </PageShell>
}
