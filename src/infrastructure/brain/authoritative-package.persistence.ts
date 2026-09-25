import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../lib/supabase/database.types'
import type { AuthoritativeGamePackage, AuthoritativeGamePackageResult } from '../../domain/brain/brain.authoritative-game-package'
import type { CanonicalPlayerEvidenceCatalog } from '../../domain/brain/brain.canonical-player-evidence-catalog'

type Client = SupabaseClient<Database>
type PersistedPackageRow = Readonly<Record<string, unknown>>
export type PersistedAuthoritativeGamePackage = Readonly<AuthoritativeGamePackage & { id: string; packageFingerprint: string; sequence: number; createdAt: string }>
export class AuthoritativePackagePersistenceError extends Error { readonly code: string; constructor(code: string, message: string) { super(message); this.code = code; this.name = 'AuthoritativePackagePersistenceError' } }
function requiredString(row: PersistedPackageRow, key: string): string { const value = row[key]; if (typeof value !== 'string' || value.trim() === '') throw new AuthoritativePackagePersistenceError('INVALID_PERSISTED_PACKAGE', `Missing ${key}`); return value }
function toDomain(row: PersistedPackageRow): PersistedAuthoritativeGamePackage {
  const id = requiredString(row, 'id'); const gameId = requiredString(row, 'game_id'); const packageFingerprint = requiredString(row, 'package_fingerprint')
  const sequence = row.sequence; if (!Number.isInteger(sequence) || (sequence as number) < 1) throw new AuthoritativePackagePersistenceError('INVALID_PERSISTED_PACKAGE', 'Invalid sequence')
  const status = requiredString(row, 'status'); if (status !== 'READY_FOR_PUBLICATION') throw new AuthoritativePackagePersistenceError('INVALID_PERSISTED_PACKAGE', 'Invalid status')
  const policyVersions = row.policy_versions; if (policyVersions === null || typeof policyVersions !== 'object' || Array.isArray(policyVersions)) throw new AuthoritativePackagePersistenceError('INVALID_PERSISTED_PACKAGE', 'Invalid policy versions')
  const catalog = row.evidence_catalog
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) throw new AuthoritativePackagePersistenceError('INVALID_PERSISTED_PACKAGE', 'Missing evidence catalog')
  const packageValue = Object.freeze({ id, gameId, packageFingerprint, selectedCandidateRef: requiredString(row, 'selected_candidate_ref'), roleAssignmentRef: requiredString(row, 'role_assignment_ref'), investigationPairRef: requiredString(row, 'investigation_pair_ref'), fragmentGraphRef: requiredString(row, 'fragment_graph_ref'), resilientEvidencePlanRef: requiredString(row, 'resilient_evidence_plan_ref'), tableDistributionRef: requiredString(row, 'table_distribution_ref'), releasePlanRef: requiredString(row, 'release_plan_ref'), evidenceCatalogFingerprint: requiredString(row, 'evidence_catalog_fingerprint'), evidenceCatalog: catalog as CanonicalPlayerEvidenceCatalog, decisiveDimension: requiredString(row, 'decisive_dimension'), policyVersions: Object.freeze({ ...(policyVersions as Record<string, string>) }), status: 'READY_FOR_PUBLICATION' as const, policyVersion: String((policyVersions as Record<string, unknown>).package ?? ''), fingerprint: packageFingerprint, immutable: true as const, sequence: sequence as number, createdAt: requiredString(row, 'created_at') })
  return packageValue
}
export interface AuthoritativePackagePersistence { save(result: AuthoritativeGamePackageResult): Promise<PersistedAuthoritativeGamePackage>; load(gameId: string): Promise<PersistedAuthoritativeGamePackage | null> }
export function createAuthoritativePackagePersistence(client: Client): AuthoritativePackagePersistence {
  return {
    async save(result) {
      if (result.status !== 'READY_FOR_PUBLICATION') throw new AuthoritativePackagePersistenceError('PACKAGE_NOT_READY', 'Only READY_FOR_PUBLICATION packages may persist')
      const p = result.package
      const { data, error } = await client.rpc('save_authoritative_game_package' as never, { game_id: p.gameId, package_fingerprint: p.fingerprint, selected_candidate_ref: p.selectedCandidateRef, role_assignment_ref: p.roleAssignmentRef, investigation_pair_ref: p.investigationPairRef, fragment_graph_ref: p.fragmentGraphRef, resilient_evidence_plan_ref: p.resilientEvidencePlanRef, table_distribution_ref: p.tableDistributionRef, release_plan_ref: p.releasePlanRef, decisive_dimension: p.decisiveDimension, policy_versions: p.policyVersions as unknown as Json, evidence_catalog: p.evidenceCatalog as unknown as Json } as never)
      if (error || !Array.isArray(data) || !data[0]) throw new AuthoritativePackagePersistenceError('PERSISTENCE_FAILED', error?.message ?? 'Empty persistence result')
      return toDomain(data[0] as unknown as PersistedPackageRow)
    },
    async load(gameId) {
      if (typeof gameId !== 'string' || gameId.trim() === '') throw new AuthoritativePackagePersistenceError('INVALID_GAME_ID', 'Game ID is required')
      const { data, error } = await client.rpc('load_authoritative_game_package' as never, { game_id: gameId } as never)
      if (error) throw new AuthoritativePackagePersistenceError('LOAD_FAILED', error.message)
      const rows = data as unknown as unknown[]
      if (!Array.isArray(rows) || rows.length === 0) return null
      return toDomain(rows[0] as PersistedPackageRow)
    },
  }
}
export { toDomain as toPersistedAuthoritativeGamePackage }
