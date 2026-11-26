import { execFileSync } from 'node:child_process'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { createTest02AuthoritativeV2 } from '../src/domain/brain/test02-authoritative-v2.fixture'
import { provisionTest02AuthoritativeV2 } from '../src/infrastructure/brain/test02-authoritative-v2.provisioning'

// Rebuilds the local TEST02 fixture that the pgTAP suite expects after `supabase db reset --local`:
// one Staff account, five anonymous Players (four at table 1, one at table 2) and the
// published authority (package, locked truth, evidence catalog). Local Supabase only.

const GAME_ID = 'a0000000-0000-0000-0000-000000000051'
const STAFF_EMAIL = 'test02-local-staff@example.test'
const STAFF_PASSWORD = 'LocalProof-TEST02!'
const PLAYER_COUNT = 5
const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } } as const

export type Test02FixtureResult = Readonly<{ status: 'CREATED' | 'ALREADY_READY'; playerIds: readonly string[] }>

function localRuntime() {
  const output = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const runtime = JSON.parse(output.slice(output.indexOf('{'))) as Record<string, string | undefined>
  const apiUrl = runtime.API_URL ?? ''
  const publishableKey = runtime.PUBLISHABLE_KEY ?? runtime.ANON_KEY
  const secretKey = runtime.SECRET_KEY ?? runtime.SERVICE_ROLE_KEY
  let host = ''
  try { host = new URL(apiUrl).hostname } catch { /* checked below */ }
  if (!['127.0.0.1', 'localhost'].includes(host)) throw new Error('TEST02_FIXTURE_LOCAL_ONLY')
  if (!publishableKey || !secretKey) throw new Error('SUPABASE_LOCAL_CONFIG_MISSING')
  return { apiUrl, publishableKey, secretKey }
}

async function ensureStaff(admin: SupabaseClient) {
  const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (listed.error) throw new Error(`TEST02_STAFF_LOOKUP_FAILED: ${listed.error.message}`)
  let user = listed.data.users.find((candidate) => candidate.email?.toLowerCase() === STAFF_EMAIL)
  if (!user) {
    const created = await admin.auth.admin.createUser({ email: STAFF_EMAIL, password: STAFF_PASSWORD, email_confirm: true })
    if (created.error || !created.data.user) throw new Error(`TEST02_STAFF_CREATE_FAILED: ${created.error?.message}`)
    user = created.data.user
  }
  const member = await admin.from('staff_members').upsert({ auth_user_id: user.id, display_name: 'TEST02 Local Staff', active: true }, { onConflict: 'auth_user_id' })
  if (member.error) throw new Error(`TEST02_STAFF_MEMBERSHIP_FAILED: ${member.error.message}`)
}

async function anonymousUserId(apiUrl: string, publishableKey: string): Promise<string> {
  const signedIn = await createClient(apiUrl, publishableKey, noSession).auth.signInAnonymously()
  if (signedIn.error || signedIn.data.user?.is_anonymous !== true) throw new Error(`TEST02_ANONYMOUS_PLAYER_FAILED: ${signedIn.error?.message ?? 'not anonymous'}`)
  return signedIn.data.user.id
}

export async function main(): Promise<Test02FixtureResult> {
  const { apiUrl, publishableKey, secretKey } = localRuntime()
  const admin = createClient(apiUrl, secretKey, noSession)

  const game = await admin.from('games').select('id').eq('id', GAME_ID).eq('code', 'TEST02').maybeSingle()
  if (game.error || !game.data) throw new Error('TEST02_GAME_MISSING: run `npx supabase db reset --local` first')

  await ensureStaff(admin)

  const existingPackage = await admin.from('authoritative_game_packages').select('id').eq('game_id', GAME_ID).maybeSingle()
  const roster = await admin.from('players').select('id').eq('game_id', GAME_ID).order('created_at')
  if (existingPackage.error || roster.error) throw new Error('TEST02_STATE_READ_FAILED')
  if (existingPackage.data && roster.data.length === PLAYER_COUNT) {
    return { status: 'ALREADY_READY', playerIds: roster.data.map((player) => player.id) }
  }
  if (existingPackage.data || roster.data.length > 0) {
    throw new Error('TEST02_FIXTURE_PARTIAL: reset the local DB with `npx supabase db reset --local`, then run again')
  }

  const tables = await admin.from('game_tables').select('id,table_number').eq('game_id', GAME_ID).order('table_number')
  if (tables.error || tables.data.length < 2) throw new Error('TEST02_TABLES_MISSING')

  const authIds: string[] = []
  for (let index = 0; index < PLAYER_COUNT; index += 1) authIds.push(await anonymousUserId(apiUrl, publishableKey))
  const players = authIds.map((authUserId, index) => ({
    id: `20000000-0000-0000-0000-00000000839${index + 1}`,
    game_id: GAME_ID,
    auth_user_id: authUserId,
    table_id: tables.data[index < 4 ? 0 : 1]!.id,
    seat_number: index < 4 ? index + 1 : 1,
    nickname: `TEST02 ${index + 1}`,
  }))
  const inserted = await admin.from('players').insert(players)
  if (inserted.error) throw new Error(`TEST02_ROSTER_FAILED: ${inserted.error.message}`)

  const staff = createClient(apiUrl, publishableKey, noSession)
  const signedIn = await staff.auth.signInWithPassword({ email: STAFF_EMAIL, password: STAFF_PASSWORD })
  if (signedIn.error) throw new Error(`TEST02_STAFF_LOGIN_FAILED: ${signedIn.error.message}`)

  const authority = createTest02AuthoritativeV2(GAME_ID, { liar: players[0]!.id, accomplice: players[1]!.id, scapegoat: players[2]!.id, investigator: players[3]!.id })
  await provisionTest02AuthoritativeV2({
    client: staff as never,
    supabaseUrl: apiUrl,
    environment: 'development',
    qaEnabled: '1',
    gameId: GAME_ID,
    scenarioVersionId: authority.scenarioVersionId,
    packageValue: authority.package,
    catalog: authority.catalog,
    missionBlueprint: authority.missionBlueprint,
  })
  return { status: 'CREATED', playerIds: players.map((player) => player.id) }
}
