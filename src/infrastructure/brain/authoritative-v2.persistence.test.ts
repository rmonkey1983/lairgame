import { describe, expect, it } from 'vitest'
import { createTest01AuthoritativeV2 } from '../../domain/brain/test01-authoritative-v2.fixture'
import { createAuthoritativeV2Persistence, AuthoritativeV2PersistenceError } from './authoritative-v2.persistence'

describe('v0.71 V2 authority persistence boundary', () => {
  it('saves the complete package through the V2 RPC and publishes its derived truth', async () => {
    const authority = createTest01AuthoritativeV2('game-s01')
    const rows = {
      package: { id: 'package-1', game_id: 'game-s01', package_fingerprint: authority.package.fingerprint, scenario_version_id: 'scenario-1', package_snapshot: authority.package, evidence_catalog: authority.catalog, mission_blueprint_snapshot: authority.missionBlueprint, sequence: 1, created_at: '2026-01-01T00:00:00.000Z' },
      truth: { id: 'truth-1', game_id: 'game-s01', truth_fingerprint: 'truth-fingerprint', truth_snapshot: undefined as Record<string, unknown> | undefined, created_at: '2026-01-01T00:00:00.000Z', locked_at: '2026-01-01T00:00:00.000Z' },
    }
    const client = { rpc: async (name: string, args: Record<string, unknown>) => {
      if (name.includes('save')) return { data: [rows.package], error: null }
      const snapshot = args.truth_snapshot as Record<string, unknown>
      rows.truth.truth_snapshot = snapshot
      rows.truth.truth_fingerprint = String(snapshot.truthFingerprint)
      return { data: [rows.truth], error: null }
    } } as never
    const persistence = createAuthoritativeV2Persistence(client)
    const saved = await persistence.savePackage('game-s01', 'scenario-1', authority.package, authority.catalog, authority.missionBlueprint)
    const published = await persistence.publishTruth('game-s01', 'scenario-1', authority.package)
    expect(saved.packageFingerprint).toBe(authority.package.fingerprint)
    expect(saved.catalog.entries).toHaveLength(10)
    expect(saved.missionBlueprint.entries).toHaveLength(15)
    expect(published.truth.status).toBe('LOCKED')
    expect(published.truth.payload.facts).toHaveLength(10)
  })

  it('does not send a fallback package to the RPC boundary', async () => {
    const client = { rpc: async () => { throw new Error('must not call') } } as never
    const persistence = createAuthoritativeV2Persistence(client)
    const authority = createTest01AuthoritativeV2('game-s01')
    await expect(persistence.savePackage('other-game', 'scenario-1', authority.package, authority.catalog, authority.missionBlueprint)).rejects.toMatchObject({ code: 'PACKAGE_NOT_READY' } satisfies Partial<AuthoritativeV2PersistenceError>)
  })
})
