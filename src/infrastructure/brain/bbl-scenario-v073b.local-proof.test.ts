/// <reference types="node" />
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { createTest01AuthoritativeV2 } from '../../domain/brain/test01-authoritative-v2.fixture'
import { createS01FinalTheoryBlueprintV2 } from '../../domain/brain/brain.final-theory-v2'
import { createAuthoritativeV2Persistence } from './authoritative-v2.persistence'
import { releaseBblScenarioEvidence } from './bbl-scenario-runtime.persistence'

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const enabled = env.RUN_V073B_LOCAL_PROOF === '1'
const apiUrl = env.V073B_LOCAL_API_URL ?? 'http://127.0.0.1:54321'
const anonKey = env.V073B_LOCAL_ANON_KEY ?? ''
const serviceRoleKey = env.V073B_LOCAL_SERVICE_ROLE_KEY ?? ''
const staffEmail = env.STAFF_EMAIL ?? 'm73-v073b-staff@example.test'
const staffPassword = env.STAFF_PASSWORD ?? 'LocalProof-073B!'
const gameId = 'a0000000-0000-0000-0000-000000000050'
const scenarioVersionId = 'e0000000-0000-0000-0000-000000000015'

type PlayerSession = { client: SupabaseClient; id: string; table: number; seat: number }
type PlayerRow = { id: string; table_id: string; seat_number: number; nickname: string }
let missionSequence = 0

function localClient() { return createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } }) }
function adminClient() { return createClient(apiUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } }) }
async function freshPlayerClient(source: PlayerSession): Promise<SupabaseClient> {
  const sessionResult = await source.client.auth.getSession()
  if (sessionResult.error || !sessionResult.data.session) throw new Error('PLAYER_SESSION_NOT_AVAILABLE')
  const client = localClient()
  const restored = await client.auth.setSession(sessionResult.data.session)
  if (restored.error) throw new Error(`PLAYER_SESSION_RESTORE:${restored.error.message}`)
  return client
}
function commandId(label: string): `${string}-${string}-${string}-${string}-${string}` {
  return `00000000-0000-4000-8000-${label.padStart(12, '0')}`
}

function deterministicRoleOrder(rows: readonly PlayerRow[]): PlayerRow[] {
  return [...rows].sort((left, right) => {
    const leftKey = createHash('md5').update(left.id + gameId).digest('hex')
    const rightKey = createHash('md5').update(right.id + gameId).digest('hex')
    return leftKey.localeCompare(rightKey) || left.id.localeCompare(right.id)
  })
}

async function rpc(client: SupabaseClient, name: string, args: Record<string, unknown>) {
  const result = await client.rpc(name as never, args as never)
  if (result.error) throw new Error(`${name}:${result.error.message}`)
  return (result.data ?? []) as Record<string, unknown>[]
}

async function createRoster(): Promise<{ sessions: PlayerSession[]; rows: PlayerRow[] }> {
  const sessions: PlayerSession[] = []
  for (let index = 0; index < 30; index += 1) {
    const client = localClient()
    const signedIn = await client.auth.signInAnonymously()
    if (signedIn.error) throw new Error(`anonymous:${signedIn.error.message}`)
    const table = Math.floor(index / 6) + 1
    const seat = (index % 6) + 1
    const joined = await rpc(client, 'join_game', { p_game_code: 'TEST01', p_nickname: `QA Player ${index + 1}`, p_table_number: table, p_seat_number: seat })
    const playerId = joined[0]?.player_id
    if (typeof playerId !== 'string') throw new Error('JOIN_MISSING_PLAYER_ID')
    sessions.push({ client, id: playerId, table, seat })
  }
  const rowsResult = await adminClient().from('players').select('id,table_id,seat_number,nickname').eq('game_id', gameId).order('created_at')
  if (rowsResult.error) throw new Error(`roster:${rowsResult.error.message}`)
  return { sessions, rows: (rowsResult.data ?? []) as PlayerRow[] }
}

async function activateMission(staff: SupabaseClient, authority: ReturnType<typeof createTest01AuthoritativeV2>, roles: Record<string, unknown>[], rows: PlayerRow[], tables: { tableId: string; tableNumber: number }[], targetType: 'PLAYER' | 'TABLE', allowedPhase: 'PRESSURE' | 'DELIBERATION', preferredTypes: string[], label: string) {
  const runtimePhase = allowedPhase === 'PRESSURE' ? 'DOUBT' : 'FINAL_THEORY'
  const entry = authority.missionBlueprint.entries.find((candidate) => candidate.allowedPhase === allowedPhase && candidate.targetType === targetType && preferredTypes.includes(candidate.missionType) && roles.some((role) => role.player_id && candidate.eligibleRoles.includes(String(role.role).toUpperCase() as never)))
  if (!entry) throw new Error(`NO_${targetType}_DELIBERATION_MISSION`)
  const ownerRole = roles.find((role) => candidateRoleAllowed(entry.eligibleRoles, String(role.role)))
  const owner = rows.find((row) => row.id === ownerRole?.player_id)
  if (!owner) throw new Error('MISSION_OWNER_NOT_FOUND')
  const targetPlayer = rows.find((row) => row.id !== owner.id)
  const targetTable = tables.find((table) => table.tableId !== owner.table_id)
  const mission = { missionId: entry.semanticMissionId, type: entry.missionType, phase: runtimePhase, playerId: owner.id, ...(targetType === 'PLAYER' ? { targetPlayerId: targetPlayer?.id } : { targetTableId: targetTable?.tableId }) }
  missionSequence += 1
  const proposalId = `qa-v073b-${label}-${missionSequence}`
  const payload = { commandType: 'CHECK_PLAYER', scope: { type: 'PLAYER', playerId: owner.id }, missionProposal: mission }
  await rpc(staff, 'save_brain_regia_proposal', { session_id: gameId, proposal_id: proposalId, source_proposal_id: null, control_mode: 'SUGGEST', status: 'PENDING', command_type: 'CHECK_PLAYER', payload })
  await rpc(staff, 'approve_brain_regia_proposal', { session_id: gameId, proposal_id: proposalId })
  const execution = await rpc(staff, 'execute_approved_regia_proposal', { session_id: gameId, proposal_id: proposalId })
  if (execution[0]?.ok !== true) throw new Error(`MISSION_EXECUTION_FAILED:${String(execution[0]?.reason ?? 'UNKNOWN')}`)
  return { missionId: entry.semanticMissionId, owner, targetPlayer, targetTable, proposalId }
}

function candidateRoleAllowed(roles: readonly string[], role: string) {
  return roles.includes(role.toUpperCase())
}

describe.skipIf(!enabled)('v0.73B reproducible local S01 runtime proof', () => {
  const clients: PlayerSession[] = []
  const staff = enabled ? localClient() : undefined
  const admin = enabled ? adminClient() : undefined

  afterAll(async () => {
    await Promise.all(clients.map(({ client }) => client.auth.signOut()))
    await staff?.auth.signOut()
  })

  it('rebuilds TEST01, proves phased evidence and both mission target identities', async () => {
    if (!anonKey || !serviceRoleKey) throw new Error('V073B_LOCAL_ANON_AND_SERVICE_KEYS_REQUIRED')
    if (!staff || !admin) throw new Error('V073B_LOCAL_CLIENTS_REQUIRED')
    const roster = await createRoster()
    clients.push(...roster.sessions)
    expect(roster.rows).toHaveLength(30)

    const signedIn = await staff.auth.signInWithPassword({ email: staffEmail, password: staffPassword })
    expect(signedIn.error).toBeNull()

    const tableRows = await admin.from('game_tables').select('id,table_number').eq('game_id', gameId).order('table_number')
    expect(tableRows.error).toBeNull()
    const tables = (tableRows.data ?? []).map((row) => ({ tableId: String(row.id), tableNumber: Number(row.table_number) }))
    const roleOrder = deterministicRoleOrder(roster.rows)
    const authorityIds = { liar: roleOrder[0]!.id, accomplice: roleOrder[1]!.id, scapegoat: roleOrder[2]!.id, investigator: roleOrder[3]!.id }
    const authority = createTest01AuthoritativeV2(gameId, authorityIds)
    const persistence = createAuthoritativeV2Persistence(staff as never)
    const saved = await persistence.savePackage(gameId, scenarioVersionId, authority.package, authority.catalog, authority.missionBlueprint)
    const truth = await persistence.publishTruth(gameId, scenarioVersionId, authority.package)
    expect(saved.catalog.entries).toHaveLength(10)
    expect(saved.missionBlueprint.entries).toHaveLength(15)
    expect(truth.status).toBe('LOCKED')

    const started = await rpc(staff, 'transition_game_lifecycle', { game_code: 'TEST01', expected_lifecycle: 'checkin_open', target_lifecycle: 'live', command_id: commandId('1') })
    expect(started[0]?.lifecycle).toBe('live')
    await rpc(staff, 'assign_game_roles', { game_code: 'TEST01', command_id: commandId('2') })
    const roles = await rpc(staff, 'get_staff_game_roles', { game_code: 'TEST01' })
    expect(roles).toHaveLength(30)
    expect(roles.filter((row) => row.role === 'liar')).toHaveLength(1)
    expect(roles.filter((row) => row.role === 'accomplice')).toHaveLength(1)
    expect(roles.filter((row) => row.role === 'scapegoat')).toHaveLength(1)

    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'lobby', target_phase: 'role_reveal', command_id: commandId('3') })
    for (const session of roster.sessions) await rpc(session.client, 'acknowledge_my_role', { game_code: 'TEST01' })
    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'role_reveal', target_phase: 'briefing', command_id: commandId('4') })
    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'briefing', target_phase: 'discovery', command_id: commandId('5') })

    const discovery = await releaseBblScenarioEvidence('TEST01', commandId('6'), staff as never)
    expect(discovery.deliveredCount).toBeGreaterThan(0)
    const discoveryAgain = await releaseBblScenarioEvidence('TEST01', commandId('6'), staff as never)
    expect(discoveryAgain.deliveredCount).toBe(discovery.deliveredCount)
    const firstEvidence = await rpc(roster.sessions[0]!.client, 'load_my_player_evidence_deliveries', { game_id: gameId })
    expect(firstEvidence.length).toBeGreaterThan(0)
    const discoveryDeliveries = await admin.from('player_evidence_deliveries').select('evidence_id').eq('game_id', gameId)
    expect(new Set((discoveryDeliveries.data ?? []).map((row) => row.evidence_id)).size).toBeLessThan(10)
    const rawCatalog = await roster.sessions[0]!.client.from('game_evidence_content').select('*')
    expect(rawCatalog.error).not.toBeNull()
    expect((await roster.sessions[0]!.client.from('authoritative_game_packages').select('*')).error).not.toBeNull()
    expect((await roster.sessions[0]!.client.from('game_scenario_truth').select('*')).error).not.toBeNull()

    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'discovery', target_phase: 'comparison', command_id: commandId('7') })
    const comparison = await releaseBblScenarioEvidence('TEST01', commandId('8'), staff as never)
    expect(comparison.deliveredCount).toBeGreaterThanOrEqual(0)
    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'comparison', target_phase: 'pressure', command_id: commandId('9') })
    const pressure = await releaseBblScenarioEvidence('TEST01', commandId('10'), staff as never)
    expect(pressure.deliveredCount).toBeGreaterThanOrEqual(0)
    const pressureDeliveries = await admin.from('player_evidence_deliveries').select('evidence_id').eq('game_id', gameId)
    expect(new Set((pressureDeliveries.data ?? []).map((row) => row.evidence_id)).size).toBeLessThan(10)
    const playerMission = await activateMission(staff, authority, roles, roster.rows, tables, 'PLAYER', 'PRESSURE', ['INFLUENCE_PLAYER'], 'player-complete')
    const ownerSession = roster.sessions.find((session) => session.id === playerMission.owner.id)
    const targetSession = roster.sessions.find((session) => session.id === playerMission.targetPlayer?.id)
    expect(ownerSession).toBeDefined()
    expect((await rpc(ownerSession!.client, 'load_my_player_missions', { game_code: 'TEST01' })).some((row) => row.mission_id === playerMission.missionId)).toBe(true)
    expect((await rpc(targetSession!.client, 'load_my_player_missions', { game_code: 'TEST01' })).some((row) => row.mission_id === playerMission.missionId)).toBe(false)
    const completed = await rpc(staff, 'set_brain_mission_outcome', { game_code: 'TEST01', mission_id: playerMission.missionId, outcome: 'COMPLETED', reason_code: 'MC_CONFIRMED', command_id: commandId('14') })
    expect(completed[0]?.status).toBe('COMPLETED')

    const expiringMission = await activateMission(staff, authority, roles, roster.rows, tables, 'PLAYER', 'PRESSURE', ['PROTECT_PLAYER'], 'player-expire')
    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'pressure', target_phase: 'deliberation', command_id: commandId('11') })
    const expiredRows = await rpc(staff, 'load_staff_mission_outcomes', { game_code: 'TEST01' })
    expect(expiredRows.find((row) => row.mission_id === expiringMission.missionId)?.status).toBe('EXPIRED')
    expect(expiredRows.find((row) => row.mission_id === expiringMission.missionId)?.outcome_reason).toBe('PHASE_ENDED')

    const deliberation = await releaseBblScenarioEvidence('TEST01', commandId('13'), staff as never)
    expect(deliberation.deliveredCount).toBeGreaterThanOrEqual(0)

    const tableMission = await activateMission(staff, authority, roles, roster.rows, tables, 'TABLE', 'DELIBERATION', ['SHARE_INFORMATION'], 'table-complete')
    const tableOwnerSession = roster.sessions.find((session) => session.id === tableMission.owner.id)
    expect((await rpc(tableOwnerSession!.client, 'load_my_player_missions', { game_code: 'TEST01' })).find((row) => row.mission_id === tableMission.missionId)?.target_display_name).toMatch(/^Tavolo [1-5]$/)
    const tableMembers = roster.sessions.filter((session) => session.table === tableMission.targetTable?.tableNumber)
    for (const member of tableMembers) expect((await rpc(member.client, 'load_my_player_missions', { game_code: 'TEST01' })).some((row) => row.mission_id === tableMission.missionId)).toBe(false)
    const tableCompleted = await rpc(staff, 'set_brain_mission_outcome', { game_code: 'TEST01', mission_id: tableMission.missionId, outcome: 'COMPLETED', reason_code: 'MC_CONFIRMED', command_id: commandId('17') })
    expect(tableCompleted[0]?.status).toBe('COMPLETED')

    const finalTheoryBlueprint = createS01FinalTheoryBlueprintV2()
    const liarId = String(roles.find((row) => row.role === 'liar')?.player_id)
    const playerA = roster.sessions[0]!
    const playerB = roster.sessions[1]!
    const playerC = roster.sessions[2]!
    const wrongWho = roster.rows.find((row) => row.id !== liarId)!.id
    const wrongWhat = finalTheoryBlueprint.whatChoices.find((choice) => choice.id !== finalTheoryBlueprint.correctWhatChoiceId)!.id
    const wrongWhy = finalTheoryBlueprint.whyChoices.find((choice) => choice.id !== finalTheoryBlueprint.correctWhyChoiceId)!.id
    const correctWhat = finalTheoryBlueprint.correctWhatChoiceId
    const correctWhy = finalTheoryBlueprint.correctWhyChoiceId

    await expect(rpc(playerA.client, 'load_my_final_theory_v2', { game_code: 'TEST01' })).rejects.toThrow('FINAL_VOTE_PHASE_REQUIRED')
    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'deliberation', target_phase: 'final_vote', command_id: commandId('18') })

    const safeProjection = await rpc(playerA.client, 'load_my_final_theory_v2', { game_code: 'TEST01' })
    expect(safeProjection[0]?.who_choices).toHaveLength(30)
    expect(safeProjection[0]?.what_choices).toHaveLength(4)
    expect(safeProjection[0]?.why_choices).toHaveLength(4)
    expect(JSON.stringify(safeProjection)).not.toContain('canonicalAnswer')
    expect(JSON.stringify(safeProjection)).not.toContain('semanticMeaning')
    expect(JSON.stringify(safeProjection)).not.toContain('F03_LIAR_OPENS_EARLY')
    expect(JSON.stringify(safeProjection)).not.toContain('GAINED_UNFAIR_INFORMATION')
    expect(JSON.stringify(safeProjection)).not.toContain('finalTheoryBlueprint')

    const submittedA = await rpc(playerA.client, 'submit_final_theory_v2', { game_code: 'TEST01', who_player_id: liarId, what_choice_id: correctWhat, why_choice_id: correctWhy })
    expect(submittedA[0]?.revision).toBe(1)
    const ownA = await rpc(playerA.client, 'load_my_final_theory_v2', { game_code: 'TEST01' })
    expect(ownA[0]).toMatchObject({ who_player_id: liarId, what_choice_id: correctWhat, why_choice_id: correctWhy, revision: 1 })

    const submittedBInitial = await rpc(playerB.client, 'submit_final_theory_v2', { game_code: 'TEST01', who_player_id: liarId, what_choice_id: wrongWhat, why_choice_id: correctWhy })
    expect(submittedBInitial[0]?.revision).toBe(1)
    const ownBInitial = await rpc(playerB.client, 'load_my_final_theory_v2', { game_code: 'TEST01' })
    expect(ownBInitial[0]).toMatchObject({ who_player_id: liarId, what_choice_id: wrongWhat, why_choice_id: correctWhy, revision: 1 })
    const submittedBRevision = await rpc(playerB.client, 'submit_final_theory_v2', { game_code: 'TEST01', who_player_id: liarId, what_choice_id: correctWhat, why_choice_id: correctWhy })
    expect(submittedBRevision[0]?.revision).toBe(2)

    const submittedC = await rpc(playerC.client, 'submit_final_theory_v2', { game_code: 'TEST01', who_player_id: wrongWho, what_choice_id: correctWhat, why_choice_id: wrongWhy })
    expect(submittedC[0]?.revision).toBe(1)
    const playerD = roster.sessions[3]!
    for (const session of [playerA, playerB, playerC, playerD]) {
      expect((await rpc(session.client, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]).toMatchObject({ status: 'UNAVAILABLE' })
    }
    const progress = await rpc(staff, 'load_staff_final_vote_progress', { game_code: 'TEST01' })
    expect(progress[0]).toMatchObject({ submitted: 3, eligible: 30, locked: false })

    await expect(rpc(playerA.client, 'submit_final_theory_v2', { game_code: 'TEST01', who_player_id: 'ffffffff-ffff-ffff-ffff-ffffffffffff', what_choice_id: correctWhat, why_choice_id: correctWhy })).rejects.toThrow('INVALID_THEORY_WHO')
    await expect(rpc(playerA.client, 'load_staff_final_theory_v2_results', { game_code: 'TEST01' })).rejects.toThrow('STAFF_ACCESS_DENIED')
    expect((await playerA.client.from('game_final_theories_v2').select('*')).error).not.toBeNull()
    expect((await playerA.client.from('authoritative_game_packages').select('*')).error).not.toBeNull()
    expect((await localClient().rpc('load_my_final_theory_v2' as never, { game_code: 'TEST01' } as never)).error).not.toBeNull()

    const preLockResults = await rpc(staff, 'load_staff_final_theory_v2_results', { game_code: 'TEST01' })
    expect(preLockResults).toHaveLength(3)
    expect(preLockResults.find((row) => row.voter_player_id === playerA.id)).toMatchObject({ who_correct: true, what_correct: true, why_correct: true, dimensions_correct: 3, locked: false })
    expect(preLockResults.find((row) => row.voter_player_id === playerB.id)).toMatchObject({ who_correct: true, what_correct: true, why_correct: true, dimensions_correct: 3, locked: false })
    expect(preLockResults.find((row) => row.voter_player_id === playerC.id)).toMatchObject({ who_correct: false, what_correct: true, why_correct: false, dimensions_correct: 1, locked: false })

    await rpc(staff, 'transition_game_narrative_phase', { game_code: 'TEST01', expected_phase: 'final_vote', target_phase: 'reveal', command_id: commandId('19') })
    expect((await rpc(staff, 'load_staff_final_vote_progress', { game_code: 'TEST01' }))[0]).toMatchObject({ submitted: 3, eligible: 30, locked: true })
    const historyBeforeLockRetry = await admin.from('game_final_theory_v2_history').select('voter_player_id,revision').eq('game_id', gameId)
    expect(historyBeforeLockRetry.data).toHaveLength(4)
    for (const session of [playerA, playerB, playerC]) {
      await expect(rpc(session.client, 'submit_final_theory_v2', { game_code: 'TEST01', who_player_id: liarId, what_choice_id: correctWhat, why_choice_id: correctWhy })).rejects.toThrow('FINAL_VOTE_LOCKED')
    }
    const historyAfterLockRetry = await admin.from('game_final_theory_v2_history').select('voter_player_id,revision').eq('game_id', gameId)
    expect(historyAfterLockRetry.data).toHaveLength(4)
    const restoredB = await rpc(playerB.client, 'load_my_final_theory_v2', { game_code: 'TEST01' })
    expect(restoredB[0]).toMatchObject({ who_player_id: liarId, what_choice_id: correctWhat, why_choice_id: correctWhy, revision: 2, locked: true })
    const lockedResults = await rpc(staff, 'load_staff_final_theory_v2_results', { game_code: 'TEST01' })
    expect(lockedResults.find((row) => row.voter_player_id === playerA.id)?.dimensions_correct).toBe(3)
    expect(lockedResults.find((row) => row.voter_player_id === playerB.id)?.dimensions_correct).toBe(3)
    expect(lockedResults.find((row) => row.voter_player_id === playerC.id)?.dimensions_correct).toBe(1)

    const revealA = (await rpc(playerA.client, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]
    const revealB = (await rpc(playerB.client, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]
    const revealC = (await rpc(playerC.client, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]
    const revealD = (await rpc(playerD.client, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]
    for (const reveal of [revealA, revealB, revealC, revealD]) expect(reveal).toMatchObject({ status: 'AVAILABLE', source_kind: 'BBL_SCENARIO', scapegoat_is_innocent: true })
    expect(revealA).toMatchObject({ theory_submitted: true, theory_who_player_id: liarId, theory_what_choice_id: correctWhat, theory_why_choice_id: correctWhy, theory_who_correct: true, theory_what_correct: true, theory_why_correct: true, theory_dimensions_correct: 3 })
    expect(revealB).toMatchObject({ theory_submitted: true, theory_who_player_id: liarId, theory_what_choice_id: correctWhat, theory_why_choice_id: correctWhy, theory_who_correct: true, theory_what_correct: true, theory_why_correct: true, theory_dimensions_correct: 3 })
    expect(revealC).toMatchObject({ theory_submitted: true, theory_who_correct: false, theory_what_correct: true, theory_why_correct: false, theory_dimensions_correct: 1 })
    expect(revealD).toMatchObject({ liar_display_name: revealA?.liar_display_name, correct_what_label: revealA?.correct_what_label, correct_why_label: revealA?.correct_why_label, accomplice_display_name: revealA?.accomplice_display_name, scapegoat_display_name: revealA?.scapegoat_display_name, reveal_narrative: revealA?.reveal_narrative, scapegoat_explanation: revealA?.scapegoat_explanation, theory_submitted: false, theory_dimensions_correct: null })
    expect(JSON.stringify(revealA)).not.toMatch(/F0[1-9]|fingerprint|truth_snapshot|finalTheoryBlueprint|game_final_theories/)

    const roundTripA = await freshPlayerClient(playerA)
    const roundTripB = await freshPlayerClient(playerB)
    expect((await rpc(roundTripA, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]).toEqual(revealA)
    expect((await rpc(roundTripB, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]).toEqual(revealB)

    await rpc(staff, 'transition_game_lifecycle', { game_code: 'TEST01', expected_lifecycle: 'live', target_lifecycle: 'completed', command_id: commandId('20') })
    for (const [session, expected] of [[playerA, revealA], [playerB, revealB], [playerC, revealC], [playerD, revealD]] as const) {
      expect((await rpc(session.client, 'load_my_final_reveal', { game_code: 'TEST01' }))[0]).toEqual(expected)
    }

    const packageRows = await admin.from('authoritative_game_packages').select('id').eq('game_id', gameId)
    const truthRows = await admin.from('game_scenario_truth').select('id').eq('game_id', gameId)
    const deliveries = await admin.from('player_evidence_deliveries').select('id,evidence_id,player_id').eq('game_id', gameId)
    expect(packageRows.data).toHaveLength(1)
    expect(truthRows.data).toHaveLength(1)
    expect(deliveries.data?.length).toBeGreaterThan(0)
    expect(new Set((deliveries.data ?? []).map((row) => row.evidence_id)).size).toBe(10)
    expect(tables).toHaveLength(5)
    const playerTables = await admin.from('players').select('id,table_id').eq('game_id', gameId)
    const tableByPlayer = new Map((playerTables.data ?? []).map((row) => [row.id, row.table_id]))
    const distribution = Object.fromEntries(tables.map((table) => [table.tableNumber, (deliveries.data ?? []).filter((row) => tableByPlayer.get(row.player_id) === table.tableId).length]))
    console.log(`V073B_COUNTS ${JSON.stringify({ games: 1, players: roster.rows.length, tables: tables.length, packageV2: packageRows.data?.length ?? 0, catalogV2: saved.catalog.entries.length, truthV2: truthRows.data?.length ?? 0, evidenceDeliveries: deliveries.data?.length ?? 0, missions: { completed: 2, expired: 1 }, evidenceByTable: distribution })}`)
    console.log(`V074A_FINAL_THEORY ${JSON.stringify({ phase: 'reveal', projectionChoices: { who: (safeProjection[0]?.who_choices as unknown[] | undefined)?.length, what: (safeProjection[0]?.what_choices as unknown[] | undefined)?.length, why: (safeProjection[0]?.why_choices as unknown[] | undefined)?.length }, submitted: 3, eligible: 30, revisions: { playerA: 1, playerB: 2, playerC: 1 }, locked: true, results: { playerA: 3, playerB: 3, playerC: 1 } })}`)
  }, 120_000)
})
