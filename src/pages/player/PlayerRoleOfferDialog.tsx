import { useEffect, useRef, useState } from 'react'
import type { MyRoleOffer } from '../../domain/player/player.role-selection'

export default function PlayerRoleOfferDialog({ offer, serverOffsetMs, pending, error, onDecision }: { offer: MyRoleOffer; serverOffsetMs: number; pending: boolean; error: string | null; onDecision: (decision: 'ACCEPT' | 'DECLINE') => void }) {
  const [now, setNow] = useState(() => Date.now() + serverOffsetMs)
  const acceptRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { acceptRef.current?.focus() }, [offer.offer_id])
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now() + serverOffsetMs), 250)
    return () => window.clearInterval(tick)
  }, [serverOffsetMs])
  const seconds = Math.max(0, Math.ceil((new Date(offer.expires_at).getTime() - now) / 1000))
  const role = offer.role === 'liar' ? 'Bugiardo' : 'Complice'
  if (offer.status !== 'PENDING') return <section className="role-offer-dialog" role="status" aria-live="polite"><h2>{offer.status === 'ACCEPTED' ? 'Hai accettato. Attendi la Regia.' : 'In attesa dell’inizio.'}</h2></section>
  return <section className="role-offer-dialog" role="dialog" aria-modal="true" aria-labelledby="role-offer-title" aria-describedby="role-offer-description">
    <p className="player-overline">Proposta privata</p>
    <h2 id="role-offer-title">Ti proponiamo il ruolo segreto del {role}. Accetti?</h2>
    <p id="role-offer-description">Puoi rifiutare senza fornire motivazioni. La proposta scade tra <strong>{seconds} secondi</strong>.</p>
    <div className="role-offer-actions">
      <button ref={acceptRef} className="action" type="button" disabled={pending || seconds === 0} onClick={() => onDecision('ACCEPT')}>Accetto</button>
      <button className="action action-secondary" type="button" disabled={pending || seconds === 0} onClick={() => onDecision('DECLINE')}>Rifiuto</button>
    </div>
    {error && <p role="alert" className="text-danger">{error}</p>}
  </section>
}
