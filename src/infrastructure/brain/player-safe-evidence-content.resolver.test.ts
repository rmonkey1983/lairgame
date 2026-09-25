import { describe, expect, it, vi } from 'vitest'
import { createPlayerSafeEvidenceContentResolver, PlayerSafeEvidenceContentResolverError } from './player-safe-evidence-content.resolver'

function client(response: Readonly<{ data?: unknown; error?: { message: string } | null }>) {
  return { rpc: vi.fn().mockResolvedValue({ data: response.data ?? [], error: response.error ?? null }) } as never
}

describe('player-safe evidence resolver', () => {
  it('returns only the safe RPC projection', async () => {
    const c = client({ data: [{ game_id: 'g1', player_id: 'p1', evidence_id: 'e1', text: 'Occupazione: fornaio.', content_version: 'canonical-player-evidence-catalog-v0.59a.1', fingerprint: 'player-evidence-content:abc' }] })
    const result = await createPlayerSafeEvidenceContentResolver(c).resolveMine('g1', 'e1')
    expect(result).toEqual({ gameId: 'g1', playerId: 'p1', evidenceId: 'e1', text: 'Occupazione: fornaio.', contentVersion: 'canonical-player-evidence-catalog-v0.59a.1', fingerprint: 'player-evidence-content:abc', immutable: true })
    expect(JSON.stringify(result)).not.toMatch(/sourceFingerprint|catalogFingerprint|fragmentGraph|CORE|DECOY|HARD|SOFT|NOISE|decisiveDimension|liar|accomplice/i)
  })

  it('maps missing catalog content to the compact unavailable state', async () => {
    const resolver = createPlayerSafeEvidenceContentResolver(client({ error: { message: 'CONTENT_UNAVAILABLE' } }))
    await expect(resolver.resolveMine('g1', 'e1')).rejects.toMatchObject({ code: 'CONTENT_UNAVAILABLE' } satisfies Partial<PlayerSafeEvidenceContentResolverError>)
  })

  it('does not turn undelivered or cross-game requests into content', async () => {
    const resolver = createPlayerSafeEvidenceContentResolver(client({ error: { message: 'PLAYER_EVIDENCE_NOT_DELIVERED' } }))
    await expect(resolver.resolveMine('other-game', 'e1')).rejects.toMatchObject({ code: 'EVIDENCE_NOT_AUTHORIZED' } satisfies Partial<PlayerSafeEvidenceContentResolverError>)
  })
})
