import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../lib/supabase/database.types'
import { buildGameScenarioTruthV2 } from '../../domain/brain/brain.authoritative-game-truth-v2'
import { validateAuthoritativeGamePackageV2, validateGameScenarioTruthV2, type AuthoritativeGamePackageV2, type GameScenarioTruthV2 } from '../../domain/brain/brain.authoritative-contract-v2'
import { validateCanonicalPlayerEvidenceCatalogV2, type CanonicalPlayerEvidenceCatalogV2 } from '../../domain/brain/brain.canonical-player-evidence-catalog-v2'
import { validateScenarioMissionBlueprint, type ScenarioMissionBlueprint } from '../../domain/scenario/scenario.mission-blueprint'

type Client = SupabaseClient<Database>
type Row = Readonly<Record<string, unknown>>
export class AuthoritativeV2PersistenceError extends Error { readonly code: string; constructor(code: string, message: string) { super(message); this.code = code; this.name = 'AuthoritativeV2PersistenceError' } }

export type PersistedV2Package = Readonly<{ id: string; gameId: string; packageFingerprint: string; status: 'READY_FOR_PUBLICATION'; scenarioVersionId: string; package: AuthoritativeGamePackageV2; catalog: CanonicalPlayerEvidenceCatalogV2; missionBlueprint: ScenarioMissionBlueprint; sequence: number; createdAt: string }>
export type PersistedV2Truth = Readonly<{ id: string; gameId: string; truthFingerprint: string; status: 'LOCKED'; truth: GameScenarioTruthV2; createdAt: string; lockedAt: string }>

function stringField(row: Row, key: string): string { const value = row[key]; if (typeof value !== 'string' || !value.trim()) throw new AuthoritativeV2PersistenceError('INVALID_PERSISTED_V2_ROW', key); return value }
function jsonField(row: Row, key: string): Record<string, unknown> { const value = row[key]; if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AuthoritativeV2PersistenceError('INVALID_PERSISTED_V2_ROW', key); return value as Record<string, unknown> }

function packageRow(row: Row): PersistedV2Package {
  const packageValue = jsonField(row, 'package_snapshot') as unknown as AuthoritativeGamePackageV2
  const catalog = jsonField(row, 'evidence_catalog') as unknown as CanonicalPlayerEvidenceCatalogV2
  const missionBlueprint = jsonField(row, 'mission_blueprint_snapshot') as unknown as ScenarioMissionBlueprint
  if (!validateAuthoritativeGamePackageV2(packageValue).valid || validateCanonicalPlayerEvidenceCatalogV2(catalog).length || validateScenarioMissionBlueprint(missionBlueprint).length) throw new AuthoritativeV2PersistenceError('INVALID_PERSISTED_V2_ROW', 'snapshot validation')
  const sequence = row.sequence
  if (!Number.isInteger(sequence) || (sequence as number) < 1) throw new AuthoritativeV2PersistenceError('INVALID_PERSISTED_V2_ROW', 'sequence')
  return Object.freeze({ id: stringField(row, 'id'), gameId: stringField(row, 'game_id'), packageFingerprint: stringField(row, 'package_fingerprint'), status: 'READY_FOR_PUBLICATION', scenarioVersionId: stringField(row, 'scenario_version_id'), package: packageValue, catalog, missionBlueprint, sequence: sequence as number, createdAt: stringField(row, 'created_at') })
}

function truthRow(row: Row): PersistedV2Truth {
  const truth = jsonField(row, 'truth_snapshot') as unknown as GameScenarioTruthV2
  if (!validateGameScenarioTruthV2(truth).valid) throw new AuthoritativeV2PersistenceError('INVALID_PERSISTED_V2_ROW', 'truth validation')
  return Object.freeze({ id: stringField(row, 'id'), gameId: stringField(row, 'game_id'), truthFingerprint: stringField(row, 'truth_fingerprint'), status: 'LOCKED', truth, createdAt: stringField(row, 'created_at'), lockedAt: stringField(row, 'locked_at') })
}

export interface AuthoritativeV2Persistence {
  savePackage(gameId: string, scenarioVersionId: string, packageValue: AuthoritativeGamePackageV2, catalog: CanonicalPlayerEvidenceCatalogV2, missionBlueprint: ScenarioMissionBlueprint): Promise<PersistedV2Package>
  publishTruth(gameId: string, scenarioVersionId: string, packageValue: AuthoritativeGamePackageV2): Promise<PersistedV2Truth>
}

export function createAuthoritativeV2Persistence(client: Client): AuthoritativeV2Persistence {
  return {
    async savePackage(gameId, scenarioVersionId, packageValue, catalog, missionBlueprint) {
      if (packageValue.gameId !== gameId || packageValue.sourceKind !== 'BBL_SCENARIO' || packageValue.status !== 'READY_FOR_PUBLICATION') throw new AuthoritativeV2PersistenceError('PACKAGE_NOT_READY', 'V2 package must be ready and game-scoped')
      const { data, error } = await client.rpc('save_authoritative_game_package_v2' as never, { game_id: gameId, scenario_version_id: scenarioVersionId, package_fingerprint: packageValue.fingerprint, package_snapshot: packageValue as unknown as Json, catalog_snapshot: catalog as unknown as Json, mission_blueprint_snapshot: missionBlueprint as unknown as Json } as never)
      if (error || !Array.isArray(data) || !data[0]) throw new AuthoritativeV2PersistenceError('V2_PACKAGE_SAVE_FAILED', error?.message ?? 'empty result')
      return packageRow(data[0] as unknown as Row)
    },
    async publishTruth(gameId, scenarioVersionId, packageValue) {
      const built = buildGameScenarioTruthV2(gameId, packageValue)
      if (!built.valid) throw new AuthoritativeV2PersistenceError('V2_TRUTH_NOT_READY', built.violations.join(','))
      const { data, error } = await client.rpc('publish_game_scenario_truth_v2' as never, { game_id: gameId, scenario_version_id: scenarioVersionId, package_fingerprint: packageValue.fingerprint, truth_fingerprint: built.truth.truthFingerprint, truth_snapshot: built.truth as unknown as Json } as never)
      if (error || !Array.isArray(data) || !data[0]) throw new AuthoritativeV2PersistenceError('V2_TRUTH_PUBLICATION_FAILED', error?.message ?? 'empty result')
      return truthRow(data[0] as unknown as Row)
    },
  }
}

export { packageRow as toPersistedV2Package, truthRow as toPersistedV2Truth }
