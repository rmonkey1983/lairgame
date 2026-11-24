import { describe, expect, it } from 'vitest'
import { main } from './provision-test02-isolated'

describe('isolated TEST02 canonical provisioning', () => {
  it.skipIf(process.env.RUN_ISOLATED_TEST02 !== '1')('provisions canonical package, truth and catalog through real Anonymous Auth', async () => {
    process.env.LIAR_ISOLATED_QA = '1'
    const result = await main()
    expect(result.playerAuthIds).toHaveLength(8)
    expect(new Set(result.playerAuthIds).size).toBe(8)
  }, 120_000)
})
