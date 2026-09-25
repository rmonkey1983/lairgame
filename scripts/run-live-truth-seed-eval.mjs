import { createServer } from 'vite'
import { join } from 'node:path'

if (process.env.LIAR_BRAIN_RUN_LIVE_EVAL !== 'true' || !process.env.OPENAI_API_KEY?.trim()) {
  console.error('Live evaluation disabled. Set LIAR_BRAIN_RUN_LIVE_EVAL=true and OPENAI_API_KEY to opt in.')
  process.exit(0)
}

const parsePrice = (name) => {
  const value = process.env[name]
  if (value === undefined || value.trim() === '') return undefined
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`${name}_INVALID`)
  return parsed
}

const repeats = Number(process.env.LIAR_BRAIN_LIVE_EVAL_REPEATS ?? '1')
const model = process.env.LIAR_BRAIN_OPENAI_MODEL?.trim() || 'gpt-5.6-luna'
const inputPrice = parsePrice('LIAR_BRAIN_INPUT_PRICE_PER_MILLION')
const outputPrice = parsePrice('LIAR_BRAIN_OUTPUT_PRICE_PER_MILLION')
const pricing = inputPrice === undefined || outputPrice === undefined ? undefined : { inputPerMillion: inputPrice, outputPerMillion: outputPrice }
const telemetry = []
const server = await createServer({ logLevel: 'error' })
const projectRoot = process.cwd()
try {
  const [{ createOpenAITruthSeedInterpreter }, { runLiveTruthSeedEvaluation }] = await Promise.all([
    server.ssrLoadModule(join(projectRoot, 'src/infrastructure/brain/truth-seed.openai-interpreter.ts')),
    server.ssrLoadModule(join(projectRoot, 'src/infrastructure/brain/truth-seed.live-evaluation.ts')),
  ])
  const interpreter = createOpenAITruthSeedInterpreter({ apiKey: process.env.OPENAI_API_KEY, model, onTelemetry: (value) => telemetry.push(value) })
  const report = await runLiveTruthSeedEvaluation({ interpreter, model, repeats, pricing, telemetry: () => telemetry.shift() })
  console.log(JSON.stringify(report, null, 2))
} finally {
  await server.close()
}
