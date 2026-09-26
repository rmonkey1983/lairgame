import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../lib/supabase/database.types'
import type { AuthoritativeGamePackageV2 } from '../../domain/brain/brain.authoritative-contract-v2'
import type { CanonicalPlayerEvidenceCatalogV2 } from '../../domain/brain/brain.canonical-player-evidence-catalog-v2'
import type { ScenarioMissionBlueprint } from '../../domain/scenario/scenario.mission-blueprint'
import { createAuthoritativeV2Persistence } from './authoritative-v2.persistence'

export type Test02AuthoritativeV2ProvisionInput = Readonly<{
  client: SupabaseClient<Database>
  supabaseUrl: string
  environment: string | undefined
  qaEnabled: string | undefined
  gameId: string
  scenarioVersionId: string
  packageValue: AuthoritativeGamePackageV2
  catalog: CanonicalPlayerEvidenceCatalogV2
  missionBlueprint: ScenarioMissionBlueprint
}>

export async function provisionTest02AuthoritativeV2(input: Test02AuthoritativeV2ProvisionInput) {
  let host: string
  try { host = new URL(input.supabaseUrl).hostname } catch { throw new Error('TEST02_CANONICAL_QA_LOCAL_ONLY') }
  if (input.environment !== 'development' || input.qaEnabled !== '1' || !['localhost', '127.0.0.1'].includes(host)) throw new Error('TEST02_CANONICAL_QA_LOCAL_ONLY')
  if (input.packageValue.gameId !== input.gameId || input.packageValue.sourceKind !== 'BBL_SCENARIO' || input.packageValue.sourceLineage.sourceId !== 'S02') throw new Error('TEST02_V2_LINEAGE_INVALID')
  const persistence = createAuthoritativeV2Persistence(input.client)
  const packageRow = await persistence.savePackage(input.gameId, input.scenarioVersionId, input.packageValue, input.catalog, input.missionBlueprint)
  const truthRow = await persistence.publishTruth(input.gameId, input.scenarioVersionId, input.packageValue)
  return Object.freeze({ packageRow, truthRow })
}
