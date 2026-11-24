import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageShell } from '../../components/common/PageShell'
import { getMyJoinState, joinGame, validateJoinInput, type PlayerJoinState } from '../../domain/player/player.join'

export default function PlayerEntryPage() {
  const { gameCode } = useParams()
  const navigate = useNavigate()
  const [nickname, setNickname] = useState('')
  // Table cards carry ?t=<table>: the Player only types name and seat.
  const [search] = useSearchParams()
  const [tableNumber, setTableNumber] = useState(() => /^[1-9]\d?$/.test(search.get('t') ?? '') ? search.get('t')! : '')
  const [seatNumber, setSeatNumber] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [seated, setSeated] = useState<PlayerJoinState | null>(null)
  const [asNewPlayer, setAsNewPlayer] = useState(false)

  // This device may already hold a seat: offer it back instead of refusing a second join.
  useEffect(() => {
    let active = true
    if (gameCode) void getMyJoinState(gameCode.trim()).then((result) => { if (active && result.ok) setSeated(result.value) })
    return () => { active = false }
  }, [gameCode])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationError = validateJoinInput(gameCode, nickname, tableNumber, seatNumber)
    if (validationError) { setError(validationError); return }
    setError(null)
    setSubmitting(true)
    const joined = await joinGame({ gameCode: gameCode!.trim(), nickname: nickname.trim(), tableNumber: Number(tableNumber), seatNumber: Number(seatNumber), ...(asNewPlayer ? { asNewPlayer: true } : {}) })
    if (!joined.ok) { setError(joined.error.userMessage); setSubmitting(false); return }
    navigate(`/play/${gameCode!.trim()}/profile`)
  }

  if (seated && !asNewPlayer) return <PageShell title="Entra nella partita" hideHeading>
    <div className="entry">
      <h1>Sei già a tavola, {seated.nickname}.</h1>
      <p className="lede">Tavolo {seated.table_number}, posto {seated.seat_number}. Il tuo posto è ancora qui.</p>
      <div className="form">
        <button className="action" type="button" onClick={() => navigate(`/play/${gameCode!.trim()}/session`)}>Riprendi il posto</button>
        <button className="text-button" type="button" onClick={() => setAsNewPlayer(true)}>Non sono {seated.nickname}</button>
      </div>
    </div>
  </PageShell>

  return <PageShell title="Entra nella partita" hideHeading>
    <div className="entry">
      <h1>Prendi posto.</h1>
      <p className="lede">Il resto succede lontano dallo schermo.</p>
      {asNewPlayer && seated && <p className="player-hint">Questo telefono non sarà più {seated.nickname}. Per riavere quel posto servirà la Regia.</p>}
      <form className="form" onSubmit={handleSubmit}>
        <label className="field" htmlFor="nickname">Nickname
          <input id="nickname" autoComplete="nickname" maxLength={40} value={nickname} onChange={(event) => setNickname(event.target.value)} />
        </label>
        <div className="field-pair">
          <label className="field" htmlFor="table-number">Numero tavolo
            <input id="table-number" inputMode="numeric" type="number" min="1" value={tableNumber} onChange={(event) => setTableNumber(event.target.value)} />
          </label>
          <label className="field" htmlFor="seat-number">Numero posto
            <input id="seat-number" inputMode="numeric" type="number" min="1" max="6" value={seatNumber} onChange={(event) => setSeatNumber(event.target.value)} />
          </label>
        </div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <button className="action" type="submit" disabled={submitting}>{submitting ? 'Ingresso in corso…' : 'Entra nel gioco'}</button>
      </form>
      <p className="entry-recover"><Link to={`/play/${gameCode}/recover`}>Hai perso la sessione?</Link> Chiedi alla Regia il recupero del tuo posto.</p>
    </div>
  </PageShell>
}
