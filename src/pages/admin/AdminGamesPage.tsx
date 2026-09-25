import { useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { RegiaShell } from '../../components/common/ExperienceShell'
import { signOutStaff, type StaffAccess } from '../../domain/session/staff.auth'
import { listStaffGames, type StaffGame } from '../../domain/session/staff.game.read'

export default function AdminGamesPage() {
  const access = useOutletContext<StaffAccess>()
  const navigate = useNavigate()
  const [games, setGames] = useState<StaffGame[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { void listStaffGames().then((result) => result.ok ? setGames(result.value) : setError(result.error.userMessage)) }, [])
  async function logout() { await signOutStaff(); navigate('/admin/login', { replace: true }) }
  return <RegiaShell><div className="staff-games"><div className="regia-page-heading"><div><p className="regia-kicker">Partite disponibili</p><h1>Regia</h1></div><p className="staff-lede text-sm text-muted">Accesso autorizzato{access.display_name ? ` · ${access.display_name}` : ''}.</p></div><div className="mt-8" aria-live="polite">{games === null && !error && <p role="status" className="text-muted">Caricamento partite…</p>}{error && <p role="alert" className="text-danger">{error}</p>}{games?.length === 0 && <p className="text-muted">Nessuna partita disponibile.</p>}{games && games.length > 0 && <ul className="staff-games-list" aria-label="Partite disponibili">{games.map((game) => <li key={game.game_id}><Link className="staff-game-card" to={`/admin/games/${encodeURIComponent(game.game_code)}`}><div className="staff-game-card-header"><span className="staff-game-code">{game.game_code}</span><span className="staff-game-event">{game.event_name}</span></div><dl className="staff-game-metadata"><div><dt>Lifecycle</dt><dd>{game.lifecycle}</dd></div><div><dt>Fase</dt><dd>{game.narrative_phase}</dd></div><div><dt>Tavoli</dt><dd>{game.table_count}</dd></div><div><dt>Partecipanti</dt><dd>{game.player_count} / 30</dd></div></dl><span className="staff-game-open">Apri Regia <span aria-hidden="true">→</span></span></Link></li>)}</ul>}</div><button className="action action-secondary staff-logout" type="button" onClick={() => void logout()}>Logout</button></div></RegiaShell>
}
