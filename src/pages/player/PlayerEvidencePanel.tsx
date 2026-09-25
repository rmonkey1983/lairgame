import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PlayerEvidenceDelivery } from '../../domain/brain/brain.player-evidence-delivery'
import type { PlayerEvidenceDeliveryEvent } from '../../domain/brain/brain.player-evidence-realtime'
import { createPlayerEvidenceRealtime } from '../../infrastructure/brain/player-evidence-realtime'
import { createPlayerEvidenceDeliveryPersistence } from '../../infrastructure/brain/player-evidence-delivery.persistence'
import { playerSupabaseClient } from '../../lib/supabase/player-client'
import { getMyJoinState } from '../../domain/player/player.join'
import type { PlayerSafeEvidenceContent } from '../../domain/brain/brain.player-safe-evidence-content'
import { createPlayerSafeEvidenceContentResolver } from '../../infrastructure/brain/player-safe-evidence-content.resolver'

type EvidenceCard = Readonly<{ deliveryId: string; evidenceId: string; deliveredSequence: number; deliveredAt: string }>

function deliveryCard(delivery: Pick<PlayerEvidenceDelivery, 'id' | 'evidenceId' | 'deliveredSequence' | 'deliveredAt'>): EvidenceCard {
  return { deliveryId: delivery.id, evidenceId: delivery.evidenceId, deliveredSequence: delivery.deliveredSequence, deliveredAt: delivery.deliveredAt }
}

function eventCard(event: PlayerEvidenceDeliveryEvent): EvidenceCard {
  return deliveryCard({ id: event.deliveryId, evidenceId: event.evidenceId, deliveredSequence: event.deliveredSequence, deliveredAt: event.deliveredAt })
}

function mergeCards(current: readonly EvidenceCard[], incoming: readonly EvidenceCard[]): readonly EvidenceCard[] {
  const byId = new Map(current.map((card) => [card.deliveryId, card]))
  incoming.forEach((card) => { if (!byId.has(card.deliveryId)) byId.set(card.deliveryId, card) })
  return [...byId.values()].sort((a, b) => a.deliveredSequence - b.deliveredSequence || a.deliveryId.localeCompare(b.deliveryId))
}

export default function PlayerEvidencePanel({ gameId }: { gameId: string }) {
  const [cards, setCards] = useState<readonly EvidenceCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [connected, setConnected] = useState(false)
  const [newDeliveryId, setNewDeliveryId] = useState<string | null>(null)
  const [content, setContent] = useState<Readonly<Record<string, PlayerSafeEvidenceContent>>>({})
  const [contentErrors, setContentErrors] = useState<ReadonlySet<string>>(new Set())
  const persistence = useMemo(() => playerSupabaseClient ? createPlayerEvidenceDeliveryPersistence(playerSupabaseClient) : null, [])
  const resolver = useMemo(() => playerSupabaseClient ? createPlayerSafeEvidenceContentResolver(playerSupabaseClient) : null, [])

  const resolveCards = useCallback(async (deliveries: readonly Pick<PlayerEvidenceDelivery, 'evidenceId'>[]) => {
    if (!resolver) return
    const results = await Promise.all(deliveries.map(async (delivery) => {
      try { return await resolver.resolveMine(gameId, delivery.evidenceId) } catch { return null }
    }))
    setContent((current) => {
      const next = { ...current }
      results.forEach((item) => { if (item) next[item.evidenceId] = item })
      return next
    })
    setContentErrors((current) => {
      const next = new Set(current)
      deliveries.forEach((delivery, index) => { if (!results[index]) next.add(delivery.evidenceId) })
      return next
    })
  }, [gameId, resolver])

  const load = useCallback(async () => {
    if (!persistence) { setLoading(false); setError(true); return null }
    try {
      const deliveries = await persistence.listMine(gameId)
      setCards((current) => mergeCards(current, deliveries.map(deliveryCard)))
      void resolveCards(deliveries)
      setError(false)
      setLoading(false)
      const identity = await getMyJoinState(gameId)
      return identity.ok && identity.value ? identity.value.player_id : null
    } catch {
      setError(true)
      setLoading(false)
      return null
    }
  }, [gameId, persistence, resolveCards])

  useEffect(() => {
    let active = true
    let transport: ReturnType<typeof createPlayerEvidenceRealtime> | undefined
    // The load callback synchronizes this view with the authoritative persistence boundary.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load().then((playerId) => {
      if (!active || !playerId || !playerSupabaseClient) return
      transport = createPlayerEvidenceRealtime(playerSupabaseClient, playerId, (event) => {
        if (!active || event.gameId !== gameId || !Number.isInteger(event.deliveredSequence) || event.deliveredSequence < 1) return
        setCards((current) => mergeCards(current, [eventCard(event)]))
        void resolveCards([{ evidenceId: event.evidenceId }])
        setNewDeliveryId(event.deliveryId)
        window.setTimeout(() => setNewDeliveryId((value) => value === event.deliveryId ? null : value), 2400)
      })
      transport.subscribe()
      setConnected(true)
    })
    const recover = () => { void load() }
    window.addEventListener('online', recover)
    window.addEventListener('focus', recover)
    return () => { active = false; transport?.stop(); window.removeEventListener('online', recover); window.removeEventListener('focus', recover) }
  }, [gameId, load, resolveCards])

  const orderedCards = [...cards].sort((a, b) => a.deliveredSequence - b.deliveredSequence || a.deliveryId.localeCompare(b.deliveryId))

  return <section className="player-evidence-panel" aria-labelledby="player-evidence-title">
    <div className="flex items-start justify-between gap-4">
      <div><p className="text-sm uppercase tracking-[0.16em] text-muted">Indizi raccolti</p><h2 id="player-evidence-title" className="mt-2 text-2xl font-semibold text-primary">{loading ? 'Caricamento…' : orderedCards.length > 0 ? `${orderedCards.length} ${orderedCards.length === 1 ? 'indizio raccolto' : 'indizi raccolti'}` : 'Nessun altro indizio raccolto'}</h2></div>
      {connected && <span className="player-evidence-live" aria-label="Indizi aggiornati in tempo reale">LIVE</span>}
    </div>
    {loading && <p className="mt-5 text-muted" role="status">Recupero degli indizi ufficiali…</p>}
    {!loading && error && <p className="mt-5 text-muted" role="alert">Gli indizi non sono disponibili in questo momento. Riprova tra poco.</p>}
    {!loading && !error && orderedCards.length === 0 && <p className="mt-5 text-muted">Il frammento del tavolo è mostrato sopra. Qui compariranno eventuali altri indizi raccolti.</p>}
    {!loading && orderedCards.length > 0 && <ol className="mt-6 grid gap-3" aria-label="Indizi consegnati">{orderedCards.map((card, index) => <li key={card.deliveryId} className={`player-evidence-card ${newDeliveryId === card.deliveryId ? 'is-new' : ''}`}><span className="player-evidence-label">Indizio</span>{content[card.evidenceId] ? <p className="player-evidence-text">{content[card.evidenceId].text}</p> : contentErrors.has(card.evidenceId) ? <p className="player-evidence-unavailable" role="status">Contenuto non disponibile in questo momento.</p> : <p className="player-evidence-unavailable" role="status">Recupero del contenuto…</p>}<span className="sr-only">{card.evidenceId}</span>{newDeliveryId === card.deliveryId && <span className="player-evidence-badge">Nuovo</span>}{index === orderedCards.length - 1 && <span className="player-evidence-latest">Più recente</span>}</li>)}</ol>}
  </section>
}
