import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../lib/supabase/database.types'
import { publishPersonalizedTruth } from '../../domain/brain/brain.personalized-truth-publication'
import { createAuthoritativePackagePersistence } from './authoritative-package.persistence'
import { createTest01CanonicalQaAuthority, isLocalQaTarget, type Test01CanonicalQaAuthorityInput } from '../../domain/brain/test01-canonical-qa.fixture'

export const TEST01_CANONICAL_QA_ENABLED = 'TEST01_CANONICAL_QA_ENABLED'

export type Test01CanonicalQaProvisionInput = Readonly<{
  client: SupabaseClient<Database>
  supabaseUrl: string
  environment: string | undefined
  qaEnabled: string | undefined
  fixture: Test01CanonicalQaAuthorityInput
}> 

export type Test01CanonicalQaProvisionResult = Readonly<{
  authority: ReturnType<typeof createTest01CanonicalQaAuthority>
  persistedPackage: Awaited<ReturnType<ReturnType<typeof createAuthoritativePackagePersistence>['save']>>
  truthFingerprint: string
  packageFingerprint: string
  status: 'LOCKED'
}>

function assertLocalQa(input: Test01CanonicalQaProvisionInput): void {
  if (input.environment !== 'development' || !isLocalQaTarget(input.supabaseUrl, input.qaEnabled, 'TEST01')) {
    throw new Error('TEST01_CANONICAL_QA_LOCAL_ONLY')
  }
  if (input.fixture.gameId.trim() === '' || input.fixture.players.length === 0) throw new Error('TEST01_CANONICAL_QA_ROSTER_REQUIRED')
}

/**
 * Local-only authority provisioning. The database is mutated only through the
 * existing package/truth RPCs; this function never inserts authority rows.
 */
export async function provisionTest01CanonicalQa(input: Test01CanonicalQaProvisionInput): Promise<Test01CanonicalQaProvisionResult> {
  assertLocalQa(input)
  const authority = createTest01CanonicalQaAuthority(input.fixture)
  if (authority.packageResult.status !== 'READY_FOR_PUBLICATION') throw new Error(`TEST01_CANONICAL_QA_PACKAGE_NOT_READY:${authority.packageResult.reasons.join(',')}`)

  const packagePersistence = createAuthoritativePackagePersistence(input.client)
  const persistedPackage = await packagePersistence.save(authority.packageResult)
  const publication = publishPersonalizedTruth({
    gameId: authority.gameId,
    package: authority.packageResult.package,
    sourceScenarioVersionId: authority.scenarioVersionId,
    liarPlayerId: authority.liarPlayerId,
    facts: authority.pair.coreLine.trustedFacts.map((fact) => ({ id: fact.atomId, statement: `${fact.key}:${String(fact.value)}` })),
    lies: [{ id: authority.controlledLie.id, statement: `${authority.controlledLie.truthAtom.key}:${String(authority.controlledLie.falseAtom.value)}` }],
    controlledLie: authority.controlledLie,
    lifecycle: 'CHECKIN_OPEN',
  })
  if (publication.status !== 'PUBLISHED' && publication.status !== 'ALREADY_PUBLISHED') throw new Error(`TEST01_CANONICAL_QA_TRUTH_NOT_PUBLISHED:${publication.reasons.join(',')}`)
  const truthFingerprint = publication.truthFingerprint
  const truth = publication.status === 'PUBLISHED' ? publication.truth : null
  if (!truth) throw new Error('TEST01_CANONICAL_QA_TRUTH_RELOAD_REQUIRED')
  const save = await input.client.rpc('save_game_scenario_truth' as never, {
    game_id: authority.gameId,
    schema_version: truth.schemaVersion,
    source_type: truth.sourceType,
    source_scenario_version_id: authority.scenarioVersionId,
    liar_player_id: authority.liarPlayerId,
    source_package_fingerprint: authority.packageResult.package.fingerprint,
    decisive_dimension: truth.decisiveDimension,
    truth_fingerprint: truth.truthFingerprint,
    truth_snapshot: truth as unknown as Json,
  } as never)
  if (save.error) throw new Error(`TEST01_CANONICAL_QA_TRUTH_SAVE_FAILED:${save.error.message}`)
  const lock = await input.client.rpc('lock_game_scenario_truth' as never, { game_id: authority.gameId, truth_fingerprint: truthFingerprint } as never)
  if (lock.error) throw new Error(`TEST01_CANONICAL_QA_TRUTH_LOCK_FAILED:${lock.error.message}`)
  return { authority, persistedPackage, truthFingerprint, packageFingerprint: persistedPackage.packageFingerprint, status: 'LOCKED' }
}
