import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Liar } from '../../components/common/Liar'
import { QrCode } from '../../components/common/QrCode'
import { ActHeader } from '../../components/show/ActHeader'
import { Countdown } from '../../components/show/Countdown'
import { PulseBar } from '../../components/show/PulseBar'
import { useActCountdown } from '../../domain/game/act-countdown'
import { getGameAct, getGameActProgress } from '../../domain/game/game.acts'
import { loadStaffRoomPulse, type StaffRoomPulse } from '../../domain/game/game.pulse'
import { pickNarratorLine } from '../../domain/narrator/narrator.pick'
import { createStageAudio } from '../../lib/audio/stage-audio'
import { decideStageNarration } from './stage-narration'
import { getStaffFinalVoteProgress, getStaffGameOverview, getStaffGameRoles, getStaffTableScoringResults, getLiarUnveil, unveilLiar, type StaffFinalVoteProgress, type StaffGameOverview, type StaffTableScoringResult } from '../../domain/session/staff.game.read'
import { subscribeToStaffGameState } from '../../domain/session/staff.game.realtime'
import { gsap, motionOk, useGSAP } from '../../lib/motion'
import { textShape } from '../../lib/text-fit'

type SpokenMemory = { keys: Set<string>; lines: Set<string> }

/** Moments and lines already narrated this evening survive a reload of the room screen. */
function readSpoken(gameCode: string): SpokenMemory {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`liar-stage-spoken:${gameCode}`) ?? '{}') as { keys?: string[]; lines?: string[] }
    return { keys: new Set(saved.keys ?? []), lines: new Set(saved.lines ?? []) }
  } catch { return { keys: new Set(), lines: new Set() } }
}
function saveSpoken(gameCode: string, memory: SpokenMemory) {
  try { sessionStorage.setItem(`liar-stage-spoken:${gameCode}`, JSON.stringify({ keys: [...memory.keys], lines: [...memory.lines] })) } catch { /* private mode: narration may repeat after a reload */ }
}

function tableCaption(pulse: number | null, halfway: boolean): string {
  if (pulse === null) return ''
  if (pulse >= 0.8) return 'in fermento'
  if (pulse >= 0.4) return 'discute'
  if (pulse < 0.2 && halfway) return 'troppo silenzioso…'
  return ''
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
  const [pulse, setPulse] = useState<StaffRoomPulse | null>(null)
  const [caption, setCaption] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(false)
  const [audio] = useState(() => createStageAudio({ manifestUrl: '/audio/manifest.json' }))
  const previousPulse = useRef<StaffRoomPulse | null>(null)
  const spoken = useRef<SpokenMemory | null>(null)

  const unveiling = useRef(false)
  const liarShown = useRef(false)
  const refresh = useCallback(async () => {
    const r = await getStaffGameOverview(gameCode)
    if (!r.ok) { setError(r.error.userMessage); return null }
    setError(null)
    setOverview(r.value)
    const p = await loadStaffRoomPulse(gameCode)
    if (p.ok) setPulse(p.value)
    if (r.value.narrative_phase !== 'reveal') { liarShown.current = false; setLiar(null); setUnveilingNow(false); setResults([]) }
    // The go lives on the server: a reloaded or reopened room screen shows the Liar again instead of asking twice.
    if (r.value.narrative_phase === 'reveal' && !liarShown.current && !unveiling.current) {
      const go = await getLiarUnveil(gameCode)
      if (go.ok && go.value.unveiledAt) {
        const roles = await getStaffGameRoles(gameCode)
        const name = roles.ok ? roles.value.find((player) => player.role === 'liar')?.nickname : null
        if (name && !unveiling.current) { liarShown.current = true; setLiar(name) }
      }
    }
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

  const unveil = useCallback(async () => {
    if (unveiling.current) return
    unveiling.current = true
    // The go is recorded first: only then do the phones receive the Liar's identity.
    const go = await unveilLiar(gameCode)
    if (!go.ok) { unveiling.current = false; setError(go.error.userMessage); return }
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
    liarShown.current = true
    setLiar(name)
    unveiling.current = false
  }, [gameCode])

  const phase = overview?.narrative_phase ?? 'lobby'
  const act = getGameAct(phase)
  const clockInput = useMemo(() => pulse ? { phaseChangedAtMs: pulse.phaseChangedAtMs, serverOffsetMs: pulse.serverOffsetMs, minutes: getGameAct(pulse.phase).minutes } : null, [pulse])
  const countdown = useActCountdown(clockInput)
  const halfway = (countdown?.elapsedRatio ?? 0) >= 0.5
  const lastMinute = (countdown?.remainingSeconds ?? Infinity) <= 60
  const ranking = useMemo(() => results.filter((row) => row.score !== null).map((row) => ({ tableNumber: row.table_number, rank: row.rank })), [results])

  // The host speaks once per moment: decided from the room pulse, the clock and the published ranking.
  useEffect(() => {
    if (!pulse || !clockInput) return
    spoken.current ??= readSpoken(gameCode)
    const memory = spoken.current
    const clock = { remainingSeconds: lastMinute ? 0 : Infinity, label: '', overtime: false, elapsedRatio: halfway ? 1 : 0 }
    const decision = decideStageNarration(previousPulse.current, pulse, clock, memory.keys, ranking)
    if (!decision) { previousPulse.current = pulse; return }
    const picked = pickNarratorLine(decision.event, { phase: pulse.phase, tableNumber: decision.tableNumber }, memory.lines)
    memory.keys.add(decision.key)
    if (picked) memory.lines.add(picked.line.id)
    saveSpoken(gameCode, memory)
    if (!picked) return
    setCaption(picked.text)
    if (decision.cue) audio.playCue(decision.cue)
    void audio.speak(picked.line, decision.tableNumber)
  }, [audio, clockInput, gameCode, halfway, lastMinute, pulse, ranking])

  useEffect(() => { if (soundOn && pulse) audio.playMusic(pulse.phase) }, [audio, pulse?.phase, soundOn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!pulse) return; audio.setVolume(pulse.audio.volume); audio.setMuted(pulse.audio.muted) }, [audio, pulse?.audio.volume, pulse?.audio.muted]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => audio.dispose(), [audio])

  const turnSoundOn = useCallback(async () => {
    await audio.preload()
    setSoundOn(await audio.unlock())
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined)
  }, [audio])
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
    {soundOn ? <button className="stage-fullscreen" type="button" onClick={() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()) }}>Schermo intero</button>
      : <button className="stage-sound show-action" type="button" onClick={() => void turnSoundOn()}>Accendi il suono</button>}
    {error && <p className="stage-error" role="alert">{error}</p>}
    {!welcoming && !paused && <div className="stage-scene" aria-hidden="true"><Liar key={liar ? 'caught' : phase} nose={liar ? 0.1 : noseLength} /></div>}
    {paused ? <section className="stage-center"><h1>Pausa</h1><p className="stage-line">Non smettete di osservare.</p></section>
      : welcoming ? <section className="stage-welcome">
        <div><img src="/logo-ufficiale.png" width="720" height="288" alt="A Cena Con Il Bugiardo" /><h1>{act.name}</h1><p className="stage-line">{act.line}</p><p className="stage-count"><strong>{overview.player_count}</strong> a tavola</p></div>
        <div className="stage-qr"><QrCode value={joinUrl} label="QR per entrare nella partita" /><p>{joinUrl.replace(/^https?:\/\//, '')}</p></div>
      </section>
        : phase === 'reveal' ? <section className="stage-truth" aria-live="assertive">
          {liar ? <><p className="stage-line">Il Bugiardo era</p><h1 className="stage-liar" style={textShape(liar)}>{liar}</h1>{ranked.length > 0 && <ol className="stage-ranking">{ranked.map((row) => <li key={row.table_number} className={row.rank === 1 ? 'is-winner' : ''}><span>{row.rank ?? '-'}</span>Tavolo {row.table_number}<strong>{row.score ?? '-'}</strong><small>punti</small></li>)}</ol>}</>
            : <div className="stage-question"><h1>Qualcuno vi ha mentito.</h1><button className="action" type="button" disabled={unveilingNow} onClick={() => void unveil()}>Svela il Bugiardo</button></div>}
        </section>
          : <section className="stage-act" key={phase}>
            <div className="stage-act-top">
              <div><ActHeader phase={phase} /><h1><span>{act.line}</span></h1></div>
              {countdown && <Countdown countdown={countdown} caption={phase === 'final_vote' ? 'alla chiusura' : 'al prossimo atto'} size="xl" />}
            </div>
            {phase === 'final_vote' && votes && <p className="stage-count"><strong>{votes.submitted}</strong> voti su {votes.eligible}</p>}
            {pulse && pulse.tables.length > 0 && phase !== 'final_vote' && <ul className="stage-board">{pulse.tables.map((table) => <li key={table.tableNumber} className={`stage-table${table.pulse !== null && table.pulse >= 0.8 ? ' is-hot' : ''}${table.pulse !== null && table.pulse < 0.2 && halfway ? ' is-cold' : ''}`}><PulseBar label={`Tavolo ${table.tableNumber}`} value={table.pulse} caption={tableCaption(table.pulse, halfway) || undefined} /></li>)}</ul>}
          </section>}
    {caption && !paused && <p className="stage-say" aria-live="polite">«{caption}»</p>}
    <span className="stage-flash" aria-hidden="true" />
  </main>
}
