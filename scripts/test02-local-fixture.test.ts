import { describe, expect, it } from 'vitest'
import { main } from './test02-local-fixture'

// Runs only through `npm run qa:test02-fixture`: it writes to the local Supabase database.
describe('local TEST02 fixture', () => {
  it.skipIf(process.env.RUN_TEST02_LOCAL_FIXTURE !== '1')('provisions staff, five players and the TEST02 authority', async () => {
    const result = await main()
    console.info(`TEST02 fixture ${result.status}: ${result.playerIds.length} players`)
    expect(result.playerIds).toHaveLength(5)
  }, 120_000)
})
