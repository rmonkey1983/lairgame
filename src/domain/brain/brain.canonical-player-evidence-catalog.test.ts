import { describe, expect, it } from 'vitest'
import { createOperationalSimulationFixture } from './brain.operational-simulation'
import { createCanonicalPlayerEvidenceCatalog, validateCanonicalPlayerEvidenceCatalog } from './brain.canonical-player-evidence-catalog'

describe('v0.59A canonical Player evidence catalog', () => {
  it('materializes every canonical graph fragment deterministically', () => {
    const f = createOperationalSimulationFixture()
    const first = createCanonicalPlayerEvidenceCatalog({ gameId: f.gameId, pair: f.pair, graph: f.graph })
    const second = createCanonicalPlayerEvidenceCatalog({ gameId: f.gameId, pair: f.pair, graph: f.graph })
    expect(first).toEqual(second)
    expect(first.valid).toBe(true)
    if (!first.valid) return
    expect(first.catalog.entries.map((entry) => entry.evidenceId).sort()).toEqual(f.graph.fragments.map((fragment) => fragment.fragmentId).sort())
    expect(first.catalog.entries.every((entry) => entry.text.startsWith('Una testimonianza verificata riporta:'))).toBe(true)
    expect(first.catalog.entries.some((entry) => entry.text.includes('Occupazione: fornaio'))).toBe(true)
    expect(validateCanonicalPlayerEvidenceCatalog(first.catalog)).toEqual([])
    expect(first.catalog.entries.every((entry) => !/(CORE|DECOY|SHARED|HARD|SOFT|NOISE|decisiveDimension|controlledLie|liarPlayerId|truthFingerprint|fragmentGraphRef|sourceAtomRefs|metadata)/i.test(entry.text))).toBe(true)
  })

  it('keeps catalog and content fingerprints stable and rejects ownership or graph mutation', () => {
    const f = createOperationalSimulationFixture()
    const result = createCanonicalPlayerEvidenceCatalog({ gameId: f.gameId, pair: f.pair, graph: f.graph })
    expect(result.valid).toBe(true)
    if (!result.valid) return
    const entry = result.catalog.entries[0]!
    expect(entry.sourceFingerprint).toMatch(/^canonical-player-evidence-source:/)
    expect(entry.contentFingerprint).toMatch(/^canonical-player-evidence-content:/)
    expect(result.catalog.catalogFingerprint).toMatch(/^canonical-player-evidence-catalog:/)
    expect(createCanonicalPlayerEvidenceCatalog({ gameId: 'other-game', pair: f.pair, graph: f.graph })).toMatchObject({ valid: false, violations: expect.arrayContaining(['PAIR_GAME_MISMATCH', 'GRAPH_GAME_MISMATCH']) })
    expect(createCanonicalPlayerEvidenceCatalog({ gameId: f.gameId, pair: f.pair, graph: { ...f.graph, fingerprint: 'stale' } })).toMatchObject({ valid: false, violations: expect.arrayContaining(['GRAPH_INVALID']) })
  })
})
