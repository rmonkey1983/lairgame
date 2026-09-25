import { describe, expect, it } from 'vitest'
import { renderCanonicalPlayerEvidenceText, resolvePlayerSafeEvidenceContent } from './brain.player-safe-evidence-content'
import type { PlayerEvidenceDelivery } from './brain.player-evidence-delivery'

const delivery = (overrides: Partial<PlayerEvidenceDelivery> = {}): PlayerEvidenceDelivery => ({ id: 'd1', gameId: 'g1', playerId: 'p1', evidenceId: 'e1', projectionFingerprint: 'projection', deliveredSequence: 1, deliveredAt: '2026-09-17T10:00:00Z', fingerprint: 'delivery', immutable: true, ...overrides })
const source = (overrides = {}) => ({ gameId: 'g1', evidenceId: 'e1', text: 'Una testimonianza verificata riguarda un dettaglio della serata.', contentVersion: 'v1', immutable: true as const, ...overrides })

describe('v0.58 Player-safe evidence content', () => {
  it('renders a short deterministic Italian clue from canonical trusted atoms', () => {
    const fragment = { fragmentId: 'f', line: 'CORE' as const, strength: 'SOFT' as const, sourceAtomRefs: [{ kind: 'TRUSTED_ATOM' as const, line: 'CORE' as const, sourceId: 'source', atomId: 'occupation' }], semanticDimensions: ['occupation'], decisive: false, fingerprint: 'f' }
    expect(renderCanonicalPlayerEvidenceText({ fragment, atoms: [{ atomId: 'occupation', key: 'Occupazione', value: 'fornaio' }] })).toBe('Una testimonianza verificata riporta: Occupazione: fornaio.')
  })

  it('resolves only delivered same-player evidence and is deterministic', () => {
    const input = { gameId: 'g1', playerId: 'p1', delivery: delivery(), source: source() }
    const first = resolvePlayerSafeEvidenceContent(input); const second = resolvePlayerSafeEvidenceContent(input)
    expect(first).toEqual(second)
    expect(first.valid && Object.isFrozen(first.content)).toBe(true)
    if (first.valid) expect(Object.keys(first.content).sort()).toEqual(['contentVersion', 'evidenceId', 'fingerprint', 'gameId', 'immutable', 'playerId', 'policyVersion', 'text'].sort())
  })

  it('rejects missing, cross-player, cross-game, unknown, and malformed sources', () => {
    expect(resolvePlayerSafeEvidenceContent({ gameId: 'g1', playerId: 'p1', source: source() })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DELIVERY_REQUIRED']) })
    expect(resolvePlayerSafeEvidenceContent({ gameId: 'g1', playerId: 'p1', delivery: delivery({ playerId: 'p2' }), source: source() })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DELIVERY_PLAYER_MISMATCH']) })
    expect(resolvePlayerSafeEvidenceContent({ gameId: 'g1', playerId: 'p1', delivery: delivery({ gameId: 'g2' }), source: source() })).toMatchObject({ valid: false, violations: expect.arrayContaining(['DELIVERY_GAME_MISMATCH']) })
    expect(resolvePlayerSafeEvidenceContent({ gameId: 'g1', playerId: 'p1', delivery: delivery({ evidenceId: 'unknown' }), source: source() })).toMatchObject({ valid: false, violations: expect.arrayContaining(['SOURCE_EVIDENCE_MISMATCH']) })
    expect(resolvePlayerSafeEvidenceContent({ gameId: 'g1', playerId: 'p1', delivery: delivery(), source: source({ text: 'HARD CORE decisiveDimension truthFingerprint' }) })).toMatchObject({ valid: false, violations: expect.arrayContaining(['UNSAFE_CONTENT']) })
  })
})
