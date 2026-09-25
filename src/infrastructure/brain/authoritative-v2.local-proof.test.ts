import { describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { createTest01AuthoritativeV2 } from '../../domain/brain/test01-authoritative-v2.fixture'
import { bootstrapBblScenarioRuntime } from '../../domain/brain/brain.live-runtime-bootstrap'
import { createAuthoritativeV2Persistence } from './authoritative-v2.persistence'

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const enabled = env.RUN_V071_LOCAL_PROOF === '1'
const apiUrl = env.V071_LOCAL_API_URL ?? 'http://127.0.0.1:54321'
const anonKey = env.V071_LOCAL_ANON_KEY ?? ''
const staffEmail = env.V071_LOCAL_STAFF_EMAIL ?? 'm10-v071-staff@example.test'
const staffPassword = env.V071_LOCAL_STAFF_PASSWORD ?? 'LocalProof-071!'
const gameId = 'a0000000-0000-0000-0000-000000000050'
const scenarioVersionId = 'e0000000-0000-0000-0000-000000000015'

describe.skipIf(!enabled)('v0.71 local S01 publication proof', () => {
  it('persists, round-trips, retries and protects the single V2 authority', async () => {
    const staff = createClient(apiUrl, anonKey, { auth: { persistSession: false } })
    const signedIn = await staff.auth.signInWithPassword({ email: staffEmail, password: staffPassword })
    expect(signedIn.error).toBeNull()
    const service = createClient(apiUrl, env.V071_LOCAL_SERVICE_ROLE_KEY ?? '', { auth: { persistSession: false } })
    const roster = await service.from('players').select('id').eq('game_id', gameId).order('created_at')
    expect(roster.error).toBeNull()
    expect(roster.data).toHaveLength(4)
    const ids = roster.data!.map((player) => player.id)
    const authority = createTest01AuthoritativeV2(gameId, { liar: ids[0]!, accomplice: ids[1]!, scapegoat: ids[2]!, investigator: ids[3]! })
    const persistence = createAuthoritativeV2Persistence(staff as never)

    const firstPackage = await persistence.savePackage(gameId, scenarioVersionId, authority.package, authority.catalog, authority.missionBlueprint)
    const secondPackage = await persistence.savePackage(gameId, scenarioVersionId, authority.package, authority.catalog, authority.missionBlueprint)
    const firstTruth = await persistence.publishTruth(gameId, scenarioVersionId, authority.package)
    const secondTruth = await persistence.publishTruth(gameId, scenarioVersionId, authority.package)

    expect(firstPackage.id).toBe(secondPackage.id)
    expect(firstPackage.catalog.entries).toHaveLength(10)
    expect(firstPackage.missionBlueprint.entries).toHaveLength(15)
    expect(firstTruth.truthFingerprint).toBe(secondTruth.truthFingerprint)
    expect(firstTruth.truth.status).toBe('LOCKED')
    expect(firstTruth.truth.payload.facts.filter((fact): fact is Extract<typeof fact, { factId: string }> => 'factId' in fact).map((fact) => fact.factId)).toHaveLength(10)

    const concurrentPackages = await Promise.all([
      persistence.savePackage(gameId, scenarioVersionId, authority.package, authority.catalog, authority.missionBlueprint),
      persistence.savePackage(gameId, scenarioVersionId, authority.package, authority.catalog, authority.missionBlueprint),
    ])
    const concurrentTruths = await Promise.all([
      persistence.publishTruth(gameId, scenarioVersionId, authority.package),
      persistence.publishTruth(gameId, scenarioVersionId, authority.package),
    ])
    expect(concurrentPackages[0].id).toBe(concurrentPackages[1].id)
    expect(concurrentTruths[0].truthFingerprint).toBe(concurrentTruths[1].truthFingerprint)

    const started = await staff.rpc('transition_game_lifecycle', {
      game_code: 'TEST01',
      expected_lifecycle: 'checkin_open',
      target_lifecycle: 'live',
      command_id: crypto.randomUUID(),
    })
    expect(started.error).toBeNull()
    expect(started.data?.[0]?.lifecycle).toBe('live')
    const reloadedRuntime = bootstrapBblScenarioRuntime({ gameId, lifecycle: 'LIVE', narrativePhase: 'lobby', package: firstPackage.package, truth: firstTruth.truth })
    expect(reloadedRuntime.valid).toBe(true)

    const conflicting = { ...authority.package, fingerprint: `${authority.package.fingerprint}-conflict` }
    await expect(persistence.savePackage(gameId, scenarioVersionId, conflicting, authority.catalog, authority.missionBlueprint)).rejects.toMatchObject({ code: 'V2_PACKAGE_SAVE_FAILED' })

    const packageRows = await service.from('authoritative_game_packages').select('id,contract_version,source_kind,status,package_fingerprint,mission_blueprint_snapshot,evidence_catalog')
    const evidenceRows = await service.from('game_evidence_content').select('game_id,evidence_id,content_version,release_phase,text,source_lineage').eq('game_id', gameId)
    const truthRows = await service.from('game_scenario_truth').select('id,schema_version,source_type,status,truth_fingerprint,truth_snapshot').eq('game_id', gameId)
    expect(packageRows.error).toBeNull()
    expect(evidenceRows.error).toBeNull()
    expect(truthRows.error).toBeNull()
    expect(packageRows.data).toHaveLength(1)
    expect(evidenceRows.data).toHaveLength(10)
    expect(truthRows.data).toHaveLength(1)
    expect(packageRows.data?.[0]).toMatchObject({ contract_version: 'authoritative-game-package-v2', source_kind: 'BBL_SCENARIO', status: 'READY_FOR_PUBLICATION', package_fingerprint: authority.package.fingerprint })
    expect(truthRows.data?.[0]).toMatchObject({ schema_version: 'game-scenario-truth-v2', source_type: 'BBL_SCENARIO', status: 'LOCKED', truth_fingerprint: firstTruth.truthFingerprint })

    const rawRead = await staff.from('authoritative_game_packages').select('*')
    expect(rawRead.data === null || rawRead.data?.length === 0).toBe(true)
    expect(rawRead.error).not.toBeNull()
  })
})
