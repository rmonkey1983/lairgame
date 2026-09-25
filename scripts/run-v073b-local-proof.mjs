import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const defaults = {
  STAFF_EMAIL: 'm73-v073b-staff@example.test',
  STAFF_PASSWORD: 'LocalProof-073B!',
  STAFF_DISPLAY_NAME: 'v0.73B Local QA Staff',
}

const status = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { cwd: repoRoot, encoding: 'utf8' }))
const env = {
  ...process.env,
  ...Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, process.env[key]?.trim() || value])),
  RUN_V073B_LOCAL_PROOF: '1',
  V073B_LOCAL_API_URL: process.env.V073B_LOCAL_API_URL || 'http://127.0.0.1:54321',
  V073B_LOCAL_ANON_KEY: process.env.V073B_LOCAL_ANON_KEY || status.ANON_KEY,
  V073B_LOCAL_SERVICE_ROLE_KEY: process.env.V073B_LOCAL_SERVICE_ROLE_KEY || status.SERVICE_ROLE_KEY,
}

execFileSync('node', ['scripts/create-local-staff.mjs'], { cwd: repoRoot, env, stdio: 'inherit' })
execFileSync('npx', ['vitest', 'run', 'src/infrastructure/brain/bbl-scenario-v073b.local-proof.test.ts'], { cwd: repoRoot, env, stdio: 'inherit' })
