import { describe, expect, it } from 'vitest'
import { createPlayerEvidenceDeliveryEvent, orderAndDedupePlayerEvidenceEvents } from './brain.player-evidence-realtime'
const delivery = (id: string, player = 'p1', sequence = 1) => ({ id, gameId: 'g', playerId: player, evidenceId: `e-${id}`, projectionFingerprint: 'projection', deliveredSequence: sequence, deliveredAt: '2026-09-17T10:00:00.000Z', fingerprint: `delivery-${id}`, immutable: true as const })
describe('v0.56 Player evidence realtime transport', () => {
  it('projects persisted delivery into a reference-only event', () => { const event = createPlayerEvidenceDeliveryEvent(delivery('d1')); expect(event).toMatchObject({ gameId: 'g', playerId: 'p1', deliveryId: 'd1', evidenceId: 'e-d1', deliveredSequence: 1 }); expect(JSON.stringify(event)).not.toMatch(/projectionFingerprint|truth|liar|role|HARD|SOFT|NOISE|runtime|distribution|release/i) })
  it('deduplicates logical deliveries and orders by server sequence', () => { const events = [createPlayerEvidenceDeliveryEvent(delivery('d2','p1',2)), createPlayerEvidenceDeliveryEvent(delivery('d1','p1',1)), createPlayerEvidenceDeliveryEvent(delivery('d1','p1',1))]; expect(orderAndDedupePlayerEvidenceEvents(events).map(e => e.deliveryId)).toEqual(['d1','d2']) })
})
