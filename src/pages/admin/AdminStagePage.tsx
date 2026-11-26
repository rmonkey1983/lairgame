import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useParams } from 'react-router-dom'
import { Liar } from '../../components/common/Liar'
import { QrCode } from '../../components/common/QrCode'
import { getGameAct, getGameActProgress } from '../../domain/game/game.acts'
import { getStaffFinalVoteProgress, getStaffGameOverview, getStaffGameRoles, getStaffTableScoringResults, type StaffFinalVoteProgress, type StaffGameOverview, type StaffTableScoringResult } from '../../domain/session/staff.game.read'
import { subscribeToStaffGameState } from '../../domain/session/staff.game.realtime'
import { gsap, motionOk, useGSAP } from '../../lib/motion'

const SEATS = 6

/** Nicknames go up to 40 characters: the stylesheet needs the shape of the name to keep it on one screen. */
function nameShape(name: string): CSSProperties {
  const words = name.trim().split(/\s+/)
  return { '--longest': Math.max(...words.map((word) => word.length)), '--words': words.length } as CSSProperties
}

/** Room screen for projector or TV: nothing secret is fetched until the Regia unveils the liar. */
export default function AdminStagePage() {
  const { gameCode = '' } = useParams()
  const [overview, setOverview] = useState<StaffGameOverview | null>(null)
  const [votes, setVotes] = useState<StaffFinalVoteProgress | null>(null)
  const [results, setResults] = useState<StaffTableScoringResult[]>([])
  const [liar, setLiar] = useState<string | null>(null)
  const [unveilingNow, setUnveilingNow] = useState(false)
  const root = useRef<HTMLElement>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const r = await getStaffGameOverview(gameCode)
    if (!r.ok) { setError(r.error.userMessage); return null }
    setError(null)
    setOverview(r.value)
    if (r.value.narrative_phase !== 'reveal') { setLiar(null); setUnveilingNow(false); setResults([]) }
    if (r.value.narrative_phase === 'final_vote') { const v = await getStaffFinalVoteProgress(gameCode); if (v.ok) setVotes(v.value) }
    if (r.value.narrative_phase === 'reveal') { const s = await getStaffTableScoringResults(gameCode); if (s.ok) setResults(s.value) }
    return r.value.id
  }, [gameCode])

  useEffect(() => {
    let active = true
    let stop: () => void = () => undefined
    let gameId: string | null = null
    const start = async () => {
      const id = await refresh()
      if (active && id && !gameId) { gameId = id; stop = subscribeToStaffGameState(id, () => { if (active) void refresh() }) }
    }
    void start()
    // Check-ins do not broadcast to this screen: a slow poll keeps seats and votes honest.
    const poll = window.setInterval(() => void start(), 5000)
    return () => { active = false; stop(); window.clearInterval(poll) }
  }, [refresh])

  const unveiling = useRef(false)
  const unveil = useCallback(async () => {
    if (unveiling.current) return
    unveiling.current = true
    const r = await getStaffGameRoles(gameCode)
    const name = r.ok ? r.value.find((player) => player.role === 'liar')?.nickname : null
    if (!name) { unveiling.current = false; setError(r.ok ? 'Il Bugiardo non risulta assegnato.' : r.error.userMessage); return }
    if (motionOk() && root.current) {
      setUnveilingNow(true)
      const q = gsap.utils.selector(root)
      await gsap.timeline()
        .to(q('.stage-question'), { opacity: 0, duration: 0.4 })
        .to(q('.liar-nose'), { svgOrigin: '0 0', scaleX: 1.6, duration: 0.45, ease: 'back.out(3)' }, 1)
        .to(q('.liar-nose'), { svgOrigin: '0 0', scaleX: 2.3, duration: 0.45, ease: 'back.out(3)' }, 2.2)
        .to(q('.liar-nose'), { svgOrigin: '0 0', scaleX: 3.1, duration: 0.45, ease: 'back.out(3)' }, 3.4)
        .to(q('.liar-nose'), { svgOrigin: '0 0', scaleX: 14, duration: 0.35, ease: 'power4.in' }, 5)
        .to(q('.stage-flash'), { opacity: 1, duration: 0.08 }, 5.3)
    }
    setUnveilingNow(false)
    setLiar(name)
    unveiling.current = false
  }, [gameCode])

  const phase = overview?.narrative_phase ?? 'lobby'
  const act = getGameAct(phase)
  const paused = overview?.lifecycle === 'paused'
  // The nose is the evening's clock: it grows with every act.
  const noseLength = phase === 'reveal' ? 0.9 : 0.3 + getGameActProgress(phase) / 55

  useGSAP(() => {
    if (!overview || !motionOk()) return
    gsap.timeline()
      .from('.stage-act h1 span', { yPercent: 110, duration: 0.8, ease: 'power4.out' })
      .from('.stage-act .stage-line, .stage-act .stage-count', { opacity: 0, duration: 0.5 }, 0.6)
      .from('.liar-nose', { svgOrigin: '0 0', scaleX: 0, duration: 0.9, ease: 'back.out(1.8)' }, 0.5)
  }, { scope: root, dependencies: [phase, paused, overview === null], revertOnUpdate: true })

  useGSAP(() => {
    if (!liar || !motionOk()) return
    gsap.timeline()
      .fromTo('.stage-flash', { opacity: 1 }, { opacity: 0, duration: 0.9, ease: 'power2.out' })
      .from('.stage-liar', { clipPath: 'inset(0 0 0 100%)', duration: 0.9, ease: 'power4.out' }, 0.2)
      .from('.stage-ranking li', { yPercent: 100, opacity: 0, duration: 0.4, stagger: 0.25, ease: 'power3.out' }, 1.8)
  }, { scope: root, dependencies: [liar] })

  if (!overview) return <main className="stage"><p role="status">{error ?? 'Apro il sipario…'}</p></main>

  const joinUrl = `${window.location.origin}/play/${encodeURIComponent(gameCode)}`
  const welcoming = phase === 'lobby'
  const ranked = results.filter((row) => row.score !== null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))

  return <main ref={root} className={`stage stage-${phase}`}>
    <button className="stage-fullscreen" type="button" onClick={() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()) }}>Schermo intero</button>
    {error && <p className="stage-error" role="alert">{error}</p>}
    {!welcoming && !paused && <div className="stage-scene" aria-hidden="true"><Liar key={liar ? 'caught' : phase} nose={liar ? 0.1 : noseLength} /></div>}
    {paused ? <section className="stage-center"><h1>Pausa</h1><p className="stage-line">Non smettete di osservare.</p></section>
      : welcoming ? <section className="stage-welcome">
        <div><img src="/logo-ufficiale.png" width="720" height="288" alt="A Cena Con Il Bugiardo" /><h1>{act.name}</h1><p className="stage-line">{act.line}</p><p className="stage-count"><strong>{overview.player_count}</strong> a tavola su {overview.table_count * SEATS}</p></div>
        <div className="stage-qr"><QrCode value={joinUrl} label="QR per entrare nella partita" /><p>{joinUrl.replace(/^https?:\/\//, '')}</p></div>
      </section>
        : phase === 'reveal' ? <section className="stage-truth" aria-live="assertive">
          {liar ? <><p className="stage-line">Il Bugiardo era</p><h1 className="stage-liar" style={nameShape(liar)}>{liar}</h1>{ranked.length > 0 && <ol className="stage-ranking">{ranked.map((row) => <li key={row.table_number} className={row.rank === 1 ? 'is-winner' : ''}><span>{row.rank ?? '-'}</span>Tavolo {row.table_number}<strong>{row.score ?? '-'}</strong></li>)}</ol>}</>
            : <div className="stage-question"><h1>Qualcuno vi ha mentito.</h1><button className="action" type="button" disabled={unveilingNow} onClick={() => void unveil()}>Svela il Bugiardo</button></div>}
        </section>
          : <section className="stage-act" key={phase}>
            <h1><span>{act.name}</span></h1><p className="stage-line">{act.line}</p>
            {phase === 'final_vote' && votes && <p className="stage-count"><strong>{votes.submitted}</strong> voti su {votes.eligible}</p>}
          </section>}
    <span className="stage-flash" aria-hidden="true" />
  </main>
}
