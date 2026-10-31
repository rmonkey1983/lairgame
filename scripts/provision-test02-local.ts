import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

import { createTest02AuthoritativeV2 } from '../src/domain/brain/test02-authoritative-v2.fixture'
import { provisionTest02AuthoritativeV2 } from '../src/infrastructure/brain/test02-authoritative-v2.provisioning'

const GAME_ID = 'a0000000-0000-0000-0000-000000000051'
const STAFF_EMAIL = 'test02-local-staff@example.test'
const STAFF_PASSWORD = 'LocalProof-TEST02!'

async function main() {
  const runtime = JSON.parse(
    execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }),
  )

  const apiUrl = runtime.API_URL as string
  const publishableKey = (runtime.PUBLISHABLE_KEY ?? runtime.ANON_KEY) as string
  const secretKey = (runtime.SECRET_KEY ?? runtime.SERVICE_ROLE_KEY) as string

  if (!apiUrl || !publishableKey || !secretKey) {
    throw new Error('SUPABASE_LOCAL_CONFIG_MISSING')
  }

  const staff = createClient(apiUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  const signedIn = await staff.auth.signInWithPassword({
    email: STAFF_EMAIL,
    password: STAFF_PASSWORD,
  })

  if (signedIn.error) {
    throw new Error(`STAFF_LOGIN_FAILED: ${signedIn.error.message}`)
  }

  const admin = createClient(apiUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  const roster = await admin
    .from('players')
    .select('id')
    .eq('game_id', GAME_ID)
    .order('created_at')

  if (roster.error) {
    throw new Error(`ROSTER_READ_FAILED: ${roster.error.message}`)
  }

  if (!roster.data || roster.data.length < 4) {
    throw new Error(`TEST02_ROSTER_INVALID: found ${roster.data?.length ?? 0} players`)
  }

  const ids = roster.data.map((player) => player.id)

  console.log(`TEST02 roster found: ${ids.length} players`)
  console.log(`LIAR       = ${ids[0]}`)
  console.log(`ACCOMPLICE = ${ids[1]}`)
  console.log(`SCAPEGOAT  = ${ids[2]}`)
  console.log(`INVESTIGATOR authority = ${ids[3]}`)

  const authority = createTest02AuthoritativeV2(GAME_ID, {
    liar: ids[0]!,
    accomplice: ids[1]!,
    scapegoat: ids[2]!,
    investigator: ids[3]!,
  })

  const result = await provisionTest02AuthoritativeV2({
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

  console.log('')
  console.log('✅ TEST02 READY')
  console.log(`Truth status: ${result.truthRow.truth.status}`)
  console.log(`Catalog entries: ${authority.catalog.entries.length}`)
  console.log(`Mission runtime definitions: ${authority.missionBlueprint.entries.length}`)
}

main().catch((error) => {
  console.error('')
  console.error('❌ TEST02 PROVISION FAILED')
  console.error(error)
  process.exit(1)
})
