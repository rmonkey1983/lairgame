import { describe, expect, it } from 'vitest'
import { publishPersonalizedTruth } from './brain.personalized-truth-publication'
import type { AuthoritativeGamePackage } from './brain.authoritative-game-package'

const pkg = { gameId: 'g1', fingerprint: 'pkg:1', selectedCandidateRef: 'candidate:1', roleAssignmentRef: 'role:1', investigationPairRef: 'pair:1', fragmentGraphRef: 'graph:1', resilientEvidencePlanRef: 'plan:1', tableDistributionRef: 'dist:1', releasePlanRef: 'release:1', decisiveDimension: 'location', policyVersions: {}, immutable: true as const } as AuthoritativeGamePackage
const input = { gameId: 'g1', package: pkg, sourceScenarioVersionId: 'sv1', liarPlayerId: 'p1', facts: [{ id: 'f1', statement: 'fact' }], lies: [{ id: 'l1', statement: 'lie' }], controlledLie: { id: 'cl1', truthAtom: { atomId: 'a', key: 'location', value: 'Rome', valueType: 'STRING' as const, transformable: true }, falseAtom: { atomId: 'a', key: 'location', value: 'Milan', valueType: 'STRING' as const, transformable: true } }, lifecycle: 'READY' as const }
describe('personalized truth publication', () => {
  it('maps and locks a valid package', () => { const r = publishPersonalizedTruth(input); expect(r.status).toBe('PUBLISHED'); if (r.status === 'PUBLISHED') { expect(r.truth.sourceType).toBe('PERSONALIZED_PACKAGE'); expect(r.truth.status).toBe('LOCKED'); expect(r.packageFingerprint).toBe('pkg:1') } })
  it('is idempotent and rejects stale/conflicting inputs', () => { const first = publishPersonalizedTruth(input); expect(first.status).toBe('PUBLISHED'); if (first.status === 'PUBLISHED') expect(publishPersonalizedTruth({ ...input, existingTruth: first.truth }).status).toBe('ALREADY_PUBLISHED'); expect(publishPersonalizedTruth({ ...input, gameId: 'g2' }).status).toBe('FALLBACK_REQUIRED'); expect(publishPersonalizedTruth({ ...input, package: { ...pkg, status: 'FALLBACK_REQUIRED' } }).status).toBe('FALLBACK_REQUIRED') })
  it('rejects malformed personalized truth', () => { expect(publishPersonalizedTruth({ ...input, controlledLie: { ...input.controlledLie, falseAtom: { ...input.controlledLie.falseAtom, value: 'Rome' } } }).status).toBe('FALLBACK_REQUIRED') })
})
