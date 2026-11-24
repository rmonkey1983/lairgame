import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

import { createTest02AuthoritativeV2 } from '../src/domain/brain/test02-authoritative-v2.fixture'
import { provisionTest02AuthoritativeV2 } from '../src/infrastructure/brain/test02-authoritative-v2.provisioning'

const GAME_ID = 'a0000000-0000-0000-0000-000000000051'
const SCENARIO_VERSION_ID = 'e0000000-0000-0000-0000-000000000016'
const STAFF_ID = '40000000-0000-0000-0000-000000008390'
const STAFF_AUTH_ID = '00000000-0000-0000-0000-000000008390'
const PLAYER_IDS = ['8391', '8392', '8393', '8394', '8395', '8396', '8397', '8398'] as const
const PASSWORD = 'Isolated-TEST02!'

function runtimeConfig() {
  const runtime = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' })) as Record<string, string>
  const apiUrl = runtime.API_URL
  const port = new URL(apiUrl).port
  if (process.env.LIAR_ISOLATED_QA !== '1' || port === '54321') throw new Error('TEST02_ISOLATION_REQUIRED')
  return { apiUrl, publishableKey: runtime.PUBLISHABLE_KEY ?? runtime.ANON_KEY, secretKey: runtime.SECRET_KEY ?? runtime.SERVICE_ROLE_KEY }
}

async function ensureStaffUser(admin: ReturnType<typeof createClient>) {
  const id = STAFF_AUTH_ID
  const email = 'isolated-test02-staff@example.test'
  const existing = await admin.auth.admin.getUserById(id)
  if (!existing.error && existing.data.user) return
  const created = await admin.auth.admin.createUser({ id, email, password: PASSWORD, email_confirm: true, user_metadata: { isolated_fixture: true } })
  if (created.error) throw new Error(`TEST02_USER_CREATE_FAILED: ${created.error.message}`)
}

async function createAnonymousPlayerSession(apiUrl: string, publishableKey: string) {
  const client = createClient(apiUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const signedIn = await client.auth.signInAnonymously()
  if (signedIn.error || !signedIn.data.user || signedIn.data.user.is_anonymous !== true) {
    throw new Error(`TEST02_ANONYMOUS_PLAYER_FAILED: ${signedIn.error?.message ?? 'invalid anonymous user'}`)
  }
  return { userId: signedIn.data.user.id, session: signedIn.data.session }
}

export async function main() {
  const { apiUrl, publishableKey, secretKey } = runtimeConfig()
  const admin = createClient(apiUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const staff = createClient(apiUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })

  const game = await admin.from('games').select('id,code').eq('id', GAME_ID).eq('code', 'TEST02').maybeSingle()
  if (game.error || !game.data) throw new Error('TEST02_GAME_MISSING')
  const existingPlayers = await admin.from('players').select('id').eq('game_id', GAME_ID)
  const existingPackage = await admin.from('authoritative_game_packages').select('id').eq('game_id', GAME_ID).maybeSingle()
  const existingTruth = await admin.from('game_scenario_truth').select('id').eq('game_id', GAME_ID).maybeSingle()
  if (existingPlayers.data?.length || existingPackage.data || existingTruth.data) throw new Error('TEST02_ISOLATED_FIXTURE_NOT_EMPTY')

  await ensureStaffUser(admin)
  const playerSessions = await Promise.all(PLAYER_IDS.map(() => createAnonymousPlayerSession(apiUrl, publishableKey)))
  const staffRow = await admin.from('staff_members').upsert({ id: STAFF_ID, auth_user_id: STAFF_AUTH_ID, display_name: 'Isolated TEST02 Staff', active: true })
  if (staffRow.error) throw new Error(`TEST02_STAFF_FAILED: ${staffRow.error.message}`)

  const tables = await admin.from('game_tables').select('id,table_number').eq('game_id', GAME_ID).order('table_number')
  if (tables.error || !tables.data || tables.data.length < 2) throw new Error('TEST02_TABLES_MISSING')
  const players = PLAYER_IDS.map((suffix, index) => ({
    id: `20000000-0000-0000-0000-00000000${suffix}`,
    game_id: GAME_ID,
    auth_user_id: playerSessions[index]!.userId,
    table_id: tables.data[index < 4 ? 0 : 1]!.id,
    seat_number: index < 4 ? index + 1 : index - 3,
    nickname: `TEST02 ${index + 1}`,
  }))
  const roster = await admin.from('players').insert(players)
  if (roster.error) throw new Error(`TEST02_ROSTER_FAILED: ${roster.error.message}`)
  const archive = await admin.from('game_postgame_archives').insert({ game_id: GAME_ID, run_number: 1, snapshot: {} })
  if (archive.error) throw new Error(`TEST02_ARCHIVE_FAILED: ${archive.error.message}`)

  const signedIn = await staff.auth.signInWithPassword({ email: 'isolated-test02-staff@example.test', password: PASSWORD })
  if (signedIn.error) throw new Error(`TEST02_STAFF_LOGIN_FAILED: ${signedIn.error.message}`)
  const authority = createTest02AuthoritativeV2(GAME_ID, { liar: players[0]!.id, accomplice: players[1]!.id, scapegoat: players[2]!.id, investigator: players[3]!.id })
  await provisionTest02AuthoritativeV2({ client: staff as never, supabaseUrl: apiUrl, environment: 'development', qaEnabled: '1', gameId: GAME_ID, scenarioVersionId: SCENARIO_VERSION_ID, packageValue: authority.package, catalog: authority.catalog, missionBlueprint: authority.missionBlueprint })
  const manifestPath = process.env.LIAR_E2E_SESSION_MANIFEST ?? '/tmp/liar-system-test02-session-manifest.json'
  await writeFile(manifestPath, JSON.stringify({
    gameCode: 'TEST02',
    players: players.map((player, index) => ({
      index: index + 1,
      playerId: player.id,
      authUserId: player.auth_user_id,
      nickname: player.nickname,
      table: index < 4 ? 1 : 2,
      seat: index < 4 ? index + 1 : index - 3,
      session: playerSessions[index]!.session,
    })),
  }, null, 2), { mode: 0o600 })
  console.log('TEST02 isolated fixture ready')
  return { gameId: GAME_ID, playerAuthIds: playerSessions.map((player) => player.userId), manifestPath }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => { console.error(error); process.exit(1) })
}
