import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PlayerEvidenceDelivery } from '../../domain/brain/brain.player-evidence-delivery'
import type { PlayerEvidenceDeliveryEvent } from '../../domain/brain/brain.player-evidence-realtime'
import { createPlayerEvidenceRealtime } from '../../infrastructure/brain/player-evidence-realtime'
import { createPlayerEvidenceDeliveryPersistence } from '../../infrastructure/brain/player-evidence-delivery.persistence'
import { playerSupabaseClient } from '../../lib/supabase/player-client'
import { getMyJoinState } from '../../domain/player/player.join'
import type { PlayerSafeEvidenceContent } from '../../domain/brain/brain.player-safe-evidence-content'
import { createPlayerSafeEvidenceContentResolver } from '../../infrastructure/brain/player-safe-evidence-content.resolver'
import { LineIcon } from './PlayerVisualPrimitives'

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

export default function PlayerEvidencePanel({ gameId, gameCode, hidden = false, onNewEvidence }: { gameId: string; gameCode?: string; hidden?: boolean; onNewEvidence?: (evidence: { text: string; evidenceId: string; presentationKind?: PlayerSafeEvidenceContent['presentationKind'] }) => void }) {
  const shownPrompts = useRef(new Set<string>())
  const [cards, setCards] = useState<readonly EvidenceCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [connected, setConnected] = useState(false)
  const [newDeliveryId, setNewDeliveryId] = useState<string | null>(null)
  const [content, setContent] = useState<Readonly<Record<string, PlayerSafeEvidenceContent>>>({})
  const [contentErrors, setContentErrors] = useState<ReadonlySet<string>>(new Set())
  const persistence = useMemo(() => playerSupabaseClient ? createPlayerEvidenceDeliveryPersistence(playerSupabaseClient) : null, [])
  const resolver = useMemo(() => playerSupabaseClient ? createPlayerSafeEvidenceContentResolver(playerSupabaseClient) : null, [])

  const resolveCards = useCallback(async (deliveries: readonly Pick<PlayerEvidenceDelivery, 'evidenceId'>[], notify = false) => {
    if (!resolver) return
    const results = await Promise.all(deliveries.map(async (delivery) => {
      try { return await resolver.resolveMine(gameId, delivery.evidenceId) } catch { return null }
    }))
    const resolved = results.filter((item): item is PlayerSafeEvidenceContent => Boolean(item))
    setContent((current) => {
      const next = { ...current }
      results.forEach((item) => { if (item) next[item.evidenceId] = item })
      return next
    })
    setContentErrors((current) => {
      const next = new Set(current)
      deliveries.forEach((delivery, index) => { if (!results[index]) next.add(delivery.evidenceId); else next.delete(delivery.evidenceId) })
      return next
    })
    resolved.forEach((item) => {
      if (item.presentationKind === 'PROMPT') {
        if (shownPrompts.current.has(item.evidenceId)) return
        shownPrompts.current.add(item.evidenceId)
      } else if (!notify) return
      onNewEvidence?.({ text: item.text, evidenceId: item.evidenceId, presentationKind: item.presentationKind })
    })
  }, [gameId, onNewEvidence, resolver])

  const load = useCallback(async () => {
    if (!persistence) { setLoading(false); setError(true); return null }
    try {
      const deliveries = await persistence.listMine(gameId)
      setCards((current) => mergeCards(current, deliveries.map(deliveryCard)))
      void resolveCards(deliveries)
      setError(false)
      setLoading(false)
      const identity = await getMyJoinState(gameCode ?? gameId)
      return identity.ok && identity.value ? identity.value.player_id : null
    } catch {
      setError(true)
      setLoading(false)
      return null
    }
  }, [gameCode, gameId, persistence, resolveCards])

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
        void resolveCards([{ evidenceId: event.evidenceId }], true)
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

  const orderedCards = cards.filter((card) => content[card.evidenceId]?.presentationKind !== 'PROMPT').sort((a, b) => a.deliveredSequence - b.deliveredSequence || a.deliveryId.localeCompare(b.deliveryId))

  const countLabel = loading ? 'Caricamento…' : `${orderedCards.length} ${orderedCards.length === 1 ? 'indizio raccolto' : 'indizi raccolti'}`
  return <section hidden={hidden} className="player-evidence-panel player-evidence-history" aria-labelledby="player-evidence-title">
    <div className="player-evidence-trigger-row">
      <span className="player-evidence-archive-icon" aria-hidden="true"><LineIcon type="evidenceArchive" /></span>
      <div><p className="player-overline">Archivio personale</p><h2 id="player-evidence-title">I tuoi indizi</h2></div>
      {connected && <span className="player-evidence-live" aria-label="Indizi aggiornati in tempo reale">LIVE</span>}
      <button type="button" className="action action-secondary player-evidence-open" aria-label={countLabel} popoverTarget="player-evidence-drawer"><span className="player-evidence-count" aria-hidden="true">{orderedCards.length}</span><LineIcon type="chevron" size={18} /><span className="sr-only">{countLabel}</span></button>
    </div>
    <div id="player-evidence-drawer" popover="auto" className="player-evidence-drawer">
      <div className="player-evidence-sheet-handle" aria-hidden="true" /><div className="player-evidence-drawer-head"><h2>I tuoi indizi</h2><button type="button" className="action action-secondary" popoverTarget="player-evidence-drawer" popoverTargetAction="hide">Chiudi</button></div>
      {loading && <p className="mt-5 text-muted" role="status">Recupero degli indizi ufficiali…</p>}
      {!loading && error && <p className="mt-5 text-muted" role="alert">Gli indizi non sono disponibili in questo momento. Riprova tra poco.</p>}
      {!loading && !error && orderedCards.length === 0 && <p className="mt-5 text-muted">Nessun altro indizio raccolto</p>}
      {!loading && orderedCards.length > 0 && <ol className="mt-6 grid gap-3" aria-label="Indizi consegnati">{orderedCards.map((card, index) => <li key={card.deliveryId} className={`player-evidence-card ${newDeliveryId === card.deliveryId ? 'is-new' : ''}`}><span className="player-evidence-label">{content[card.evidenceId]?.presentationKind === 'DOUBT' ? 'Dubbio' : 'Indizio'}</span>{content[card.evidenceId] ? <p className="player-evidence-text">{content[card.evidenceId].text}</p> : contentErrors.has(card.evidenceId) ? <p className="player-evidence-unavailable" role="status">Contenuto non disponibile in questo momento.</p> : <p className="player-evidence-unavailable" role="status">Recupero del contenuto…</p>}<span className="sr-only">{card.evidenceId}</span>{newDeliveryId === card.deliveryId && <span className="player-evidence-badge">Nuovo</span>}{index === orderedCards.length - 1 && <span className="player-evidence-latest">Più recente</span>}</li>)}</ol>}
    </div>
  </section>
}
