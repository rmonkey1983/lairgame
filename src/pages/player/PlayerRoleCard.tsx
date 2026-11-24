import { useEffect, useRef, useState } from 'react'
import { Liar } from '../../components/common/Liar'
import { playerRoleGuides } from '../../domain/player/player.role-guide'
import type { PlayerFacingRole } from '../../domain/player/player.state'
import { buzz } from '../../lib/haptics'
import { gsap, motionOk, useGSAP } from '../../lib/motion'

const AUTO_COVER_MS = 20_000

/** The role is never on screen unless its owner turns the card; it covers itself again. */
export default function PlayerRoleCard({ role, partner, onSeen }: { role: PlayerFacingRole; partner: string | null; onSeen?: () => void }) {
  const [open, setOpen] = useState(false)
  const guide = playerRoleGuides[role]
  const root = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    if (!open || !motionOk()) return
    gsap.timeline()
      .fromTo('.role-card', { rotationY: -100, transformPerspective: 1100 }, { rotationY: 0, duration: 0.65, ease: 'back.out(1.3)' })
      .from('.role-reveal-name', { scale: 1.7, opacity: 0, rotation: -6, duration: 0.3, ease: 'power4.in' }, 0.35)
      .from('.role-card-partner, .role-card-goal, .role-card li', { opacity: 0, duration: 0.25, stagger: 0.09 }, 0.75)
  }, { scope: root, dependencies: [open] })

  useEffect(() => {
    if (!open) return undefined
    const cover = () => setOpen(false)
    const onHidden = () => { if (document.visibilityState === 'hidden') cover() }
    const timer = window.setTimeout(cover, AUTO_COVER_MS)
    document.addEventListener('visibilitychange', onHidden)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', onHidden) }
  }, [open])

  function turn() {
    if (!open) { buzz(40); onSeen?.() }
    setOpen((value) => !value)
  }

  if (!open) return <div ref={root}><button type="button" className="role-card is-covered" onClick={turn}>
    <Liar nose={0.6} />
    <span className="role-card-cta">Scopri il tuo ruolo</span>
    <span className="role-card-note">Copri lo schermo. È solo per te.</span>
  </button></div>

  return <div ref={root}><article className={`role-card is-open role-${role}`} aria-live="polite">
    <h2 id="role-reveal-title" className="role-reveal-name">{guide.name}</h2>
    {partner && <p className="role-card-partner">Il tuo partner è <strong>{partner}</strong>.</p>}
    <p className="role-card-goal">{guide.goal}</p>
    <ul>{guide.moves.map((move) => <li key={move}>{move}</li>)}</ul>
    <button type="button" className="text-button" onClick={turn}>Copri</button>
  </article></div>
}
