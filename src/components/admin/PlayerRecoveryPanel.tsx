import { useCallback, useEffect, useState } from 'react'
import { approvePlayerRecovery, createPlayerRecoveryChallenge, listPlayerRecoveryRequests, rejectPlayerRecovery, type RecoveryChallenge, type RecoveryRequest } from '../../domain/session/staff.player-recovery'
import type { StaffGameRosterPlayer } from '../../domain/session/staff.game.read'

const statusLabels: Record<string, string> = { CHALLENGE_CREATED: 'Codice creato', REQUESTED: 'Da approvare', APPROVED: 'Recuperato', EXPIRED: 'Scaduto', REJECTED: 'Annullato' }

export function PlayerRecoveryPanel({ gameCode, roster }: { gameCode: string; roster: StaffGameRosterPlayer[] | null }) {
  const [selectedPlayerId, setSelectedPlayerId] = useState('')
  const [requests, setRequests] = useState<RecoveryRequest[]>([])
  const [challenge, setChallenge] = useState<RecoveryChallenge | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => { const result = await listPlayerRecoveryRequests(gameCode); if (result.ok) setRequests(result.value); else setError(result.error.userMessage) }, [gameCode])
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer) }, [load])
  // Recovery wake-ups reach the page as a roster refresh; the poll covers a missed broadcast.
  useEffect(() => { const poll = window.setInterval(() => void load(), 5000); return () => window.clearInterval(poll) }, [load])
  async function reject(requestId: string) {
    if (pending) return
    setPending(true); setError(null)
    const result = await rejectPlayerRecovery(requestId)
    if (!result.ok) setError(result.error.userMessage); else setChallenge((current) => current?.request_id === requestId ? null : current)
    await load(); setPending(false)
  }
  async function createChallenge() {
    if (!selectedPlayerId || pending) return
    setPending(true); setError(null); setChallenge(null)
    const result = await createPlayerRecoveryChallenge(gameCode, selectedPlayerId)
    if (result.ok) setChallenge(result.value); else setError(result.error.userMessage)
    await load(); setPending(false)
  }
  async function approve(requestId: string) {
    if (pending) return
    setPending(true); setError(null)
    const result = await approvePlayerRecovery(requestId)
    if (!result.ok) setError(result.error.userMessage)
    await load(); setPending(false)
  }
  return <section className="regia-command-panel mt-6" aria-labelledby="player-recovery-title">
    <header className="regia-command-panel-header"><h2 id="player-recovery-title">Recupero sicuro Player</h2><span>STAFF</span></header>
    <p className="regia-phase-note">Identifica il partecipante in presenza. Il codice dura 5 minuti, si lega a un solo nuovo dispositivo e richiede approvazione esplicita.</p>
    <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <label className="grid gap-2 text-sm font-semibold" htmlFor="recovery-player">Player da identificare
        <select id="recovery-player" value={selectedPlayerId} onChange={(event) => setSelectedPlayerId(event.target.value)}>
          <option value="">Seleziona un Player</option>
          {(roster ?? []).map((player) => <option key={player.player_id} value={player.player_id}>{player.nickname}, Tavolo {player.table_number}, posto {player.seat_number}</option>)}
        </select>
      </label>
      <button className="action action-secondary" type="button" disabled={!selectedPlayerId || pending} onClick={() => void createChallenge()}>{pending ? 'Attendi…' : 'Crea codice monouso'}</button>
    </div>
    {challenge && <div className="regia-recovery-code mt-4" role="status"><p className="regia-panel-label">Consegna questo codice solo al partecipante identificato</p><strong>{challenge.challenge_code}</strong><small>Scade alle {new Date(challenge.expires_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}. Non salvarlo in chat o report.</small></div>}
    {error && <p className="mt-3 text-danger" role="alert">{error}</p>}
    <div className="mt-6 grid gap-3">
      {requests.map((request) => <article className="regia-recovery-request" key={request.request_id}><div><strong>{request.nickname}</strong><span>Tavolo {request.table_number}, posto {request.seat_number}</span></div><div className="flex items-center gap-3"><em>{statusLabels[request.status] ?? request.status}</em>{request.status === 'REQUESTED' && <button className="action" type="button" disabled={pending} onClick={() => void approve(request.request_id)}>Approva recupero</button>}{(request.status === 'REQUESTED' || request.status === 'CHALLENGE_CREATED') && <button className="action action-secondary" type="button" disabled={pending} onClick={() => void reject(request.request_id)}>Annulla</button>}</div></article>)}
      {!requests.length && <p className="text-sm text-muted">Nessuna richiesta attiva.</p>}
    </div>
  </section>
}
