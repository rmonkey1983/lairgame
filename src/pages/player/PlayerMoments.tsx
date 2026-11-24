import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Liar } from '../../components/common/Liar'
import { getGameAct } from '../../domain/game/game.acts'
import { buzz } from '../../lib/haptics'
import { gsap, motionOk, useGSAP } from '../../lib/motion'

const STILL_CURTAIN_MS = 1800

function Curtain({ phase, onDone }: { phase: string; onDone: () => void }) {
  const root = useRef<HTMLButtonElement>(null)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone }, [onDone])
  const act = getGameAct(phase)

  useEffect(() => {
    buzz([60, 60, 120])
    if (motionOk()) return undefined
    const timer = window.setTimeout(() => done.current(), STILL_CURTAIN_MS)
    return () => window.clearTimeout(timer)
  }, [])

  // The nose shoots across the red and cuts the curtain in two.
  useGSAP(() => {
    if (!motionOk()) return
    gsap.timeline({ onComplete: () => done.current() })
      .from('.curtain-half', { xPercent: 105, duration: 0.42, ease: 'power4.out', stagger: 0.05 })
      .from('.curtain-liar', { xPercent: 100, duration: 0.45, ease: 'back.out(1.4)' }, 0.25)
      .fromTo('.liar-nose', { svgOrigin: '0 0', scaleX: 0.01 }, { svgOrigin: '0 0', scaleX: 10, duration: 0.2, ease: 'power4.in' }, 0.75)
      .from('.curtain-name', { yPercent: 115, duration: 0.5, ease: 'power4.out' }, 0.92)
      .from('.curtain-line', { opacity: 0, duration: 0.3 }, 1.2)
      .to('.curtain-top', { yPercent: -102, duration: 0.5, ease: 'power3.in' }, 2.75)
      .to('.curtain-bottom, .curtain-liar', { yPercent: 102, duration: 0.5, ease: 'power3.in' }, 2.75)
  }, { scope: root })

  return <button ref={root} type="button" className="curtain" onClick={onDone} aria-label={`Atto ${act.numeral}: ${act.name}. Tocca per continuare`}>
    <span className="curtain-half curtain-top" aria-hidden="true"><span className="curtain-mask"><span className="curtain-name">{act.name}</span></span><span className="curtain-line">{act.line}</span></span>
    <span className="curtain-half curtain-bottom" aria-hidden="true" />
    <span className="curtain-liar" aria-hidden="true"><Liar nose={10} /></span>
  </button>
}

/** Announces a new act. Only plays when the phase changes while the Player is in session. */
export function ActCurtain({ phase }: { phase: string }) {
  const [shown, setShown] = useState<string | null>(null)
  const [previous, setPrevious] = useState(phase)
  if (phase !== previous) { setPrevious(phase); setShown(phase === 'lobby' ? null : phase) }
  return shown ? <Curtain key={shown} phase={shown} onDone={() => setShown(null)} /> : null
}

/** The red doorway from the poster, with someone waiting in it. */
export function Doorway({ nose = 1 }: { nose?: number }) {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(() => {
    if (!motionOk()) return
    // A lie every few seconds: the nose stretches, then pretends nothing happened.
    gsap.timeline({ repeat: -1, repeatDelay: 3.5, delay: 1.5 })
      .to('.liar-nose', { svgOrigin: '0 0', scaleX: nose * 1.35, duration: 0.5, ease: 'back.out(2)' })
      .to('.liar-nose', { svgOrigin: '0 0', scaleX: nose, duration: 1.1, ease: 'power2.inOut' }, '+=0.9')
  }, { scope: root, dependencies: [nose], revertOnUpdate: true })
  return <div ref={root} className="doorway" aria-hidden="true"><Liar nose={nose} /></div>
}

/** The door closes on the phone: it can lie on the table without leaking anything. */
export function TalkCover({ table, onOpen }: { table: number; onOpen: () => void }) {
  const root = useRef<HTMLButtonElement>(null)
  useEffect(() => { root.current?.focus({ preventScroll: true }) }, [])
  useGSAP(() => {
    if (!motionOk()) return
    gsap.timeline()
      .fromTo('.talk-door', { scaleX: 60 }, { scaleX: 1, duration: 0.7, ease: 'power4.inOut' })
      .from('.talk-words', { opacity: 0, duration: 0.4 }, 0.6)
      .to('.talk-door', { opacity: 0.35, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1 })
  }, { scope: root })
  return <button ref={root} type="button" className="talk-cover" onClick={onOpen}>
    <span className="talk-door" aria-hidden="true" />
    <span className="talk-words"><strong>Adesso parla.</strong><span>Tavolo {table}. Tocca per riaprire.</span></span>
  </button>
}

/** The truth waits for a deliberate gesture, so the table opens it together. */
export function RevealGate({ open, onOpen, children }: { open: boolean; onOpen: () => void; children: ReactNode }) {
  const root = useRef<HTMLElement>(null)
  const [running, setRunning] = useState(false)
  const { contextSafe } = useGSAP({ scope: root })
  const unveil = contextSafe(() => {
    if (running) return
    buzz([80, 400, 80, 400, 80, 400, 300])
    if (!motionOk()) { onOpen(); return }
    setRunning(true)
    gsap.timeline({ onComplete: onOpen })
      .to('.reveal-gate-words', { opacity: 0, duration: 0.25 })
      .to('.liar-nose', { svgOrigin: '0 0', scaleX: 1.2, duration: 0.35, ease: 'back.out(3)' }, 0.3)
      .to('.liar-nose', { svgOrigin: '0 0', scaleX: 2, duration: 0.35, ease: 'back.out(3)' }, 1.0)
      .to('.liar-nose', { svgOrigin: '0 0', scaleX: 2.9, duration: 0.35, ease: 'back.out(3)' }, 1.7)
      .to('.liar-nose', { svgOrigin: '0 0', scaleX: 14, duration: 0.3, ease: 'power4.in' }, 2.5)
      .to('.reveal-flash', { opacity: 1, duration: 0.08 }, 2.72)
  })
  if (open) return <div className="reveal-open">{children}</div>
  return <section ref={root} className="reveal-gate" aria-labelledby="reveal-gate-title" aria-busy={running}>
    <div className="reveal-gate-figure"><Liar nose={0.45} /></div>
    <div className="reveal-gate-words">
      <h2 id="reveal-gate-title">Qualcuno vi ha mentito per tutta la sera.</h2>
      <p>Aspettate il via della Regia, poi svelate insieme.</p>
      <button className="action" type="button" onClick={unveil}>Svela il Bugiardo</button>
    </div>
    <span className="reveal-flash" aria-hidden="true" />
  </section>
}
