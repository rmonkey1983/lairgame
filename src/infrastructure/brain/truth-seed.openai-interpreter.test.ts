import { describe, expect, it, vi } from 'vitest'
import { createTruthSeed } from '../../domain/brain/brain.truth-seed'
import { DEFAULT_TRUTH_SEED_INTERPRETER_MODEL, createOpenAITruthSeedInterpreter, TruthSeedInterpreterError, TRUTH_SEED_INTERPRETER_VERSION } from './truth-seed.openai-interpreter'

const seedResult = createTruthSeed({ id: 'seed-1', gameId: 'game-1', playerId: 'player-1', participation: 'SUBMITTED', storyText: 'I visited Rome.', knownByPresentGuest: 'NO', consentForCurrentGame: true })
if (!seedResult.valid) throw new Error('seed')
const seed = seedResult.truthSeed
const signalNames = ['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE']
const signals = Object.fromEntries(signalNames.map((name) => [name, false]))
const atom = { atomId: 'atom-1', key: 'place', value: 'Rome', valueType: 'STRING', transformable: true, uncertain: false, provenance: { startOffset: 10, endOffset: 14 } }
const baseOutput = { truthSeedId: 'seed-1', gameId: 'game-1', playerId: 'player-1', sourceContentFingerprint: '', status: 'INTERPRETATION_PROPOSED', issues: [], safetySignals: signals, atoms: [atom] }

type Override = (value: Record<string, unknown>, body: Record<string, unknown>) => Record<string, unknown>
function fetcherFor(override?: Override, responseStatus = 200, responseBody?: unknown) {
  return vi.fn(async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
    void url
    const request = JSON.parse(String(init?.body)) as { input: { content: string }[] }
    const fingerprint = request.input[1].content.match(/Source fingerprint: (sha256:[0-9a-f]+)/)?.[1] ?? ''
    const output = override ? override({ ...baseOutput, sourceContentFingerprint: fingerprint }, request as unknown as Record<string, unknown>) : { ...baseOutput, sourceContentFingerprint: fingerprint }
    return new Response(JSON.stringify(responseBody ?? { output_text: JSON.stringify(output) }), { status: responseStatus })
  })
}

describe('OpenAI Truth Seed Interpreter Adapter v0.36A', () => {
  it('maps valid structured output, safety signals and valid provenance', async () => {
    const fetcher = fetcherFor((value) => ({ ...value, safetySignals: { ...signals, HEALTH_MEDICAL_CONTENT: true }, atoms: [atom] }))
    const telemetry = vi.fn()
    const proposal = await createOpenAITruthSeedInterpreter({ apiKey: 'server-key', model: 'test-model', fetcher, onTelemetry: telemetry }).interpret({ truthSeed: seed })
    expect(proposal.interpretationSchemaVersion).toBe(TRUTH_SEED_INTERPRETER_VERSION)
    expect(proposal.proposedSafetySignals?.HEALTH_MEDICAL_CONTENT).toBe(true)
    expect(proposal.proposedTruthAtoms[0].provenance).toEqual({ startOffset: 10, endOffset: 14 })
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ model: 'test-model', status: 'SUCCESS' }))
  })

  it('supports zero atoms and uncertain atoms', async () => {
    const empty = await createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: fetcherFor((value) => ({ ...value, status: 'INSUFFICIENT_INFORMATION', atoms: [] })) }).interpret({ truthSeed: seed })
    expect(empty.status).toBe('INSUFFICIENT_INFORMATION'); expect(empty.proposedTruthAtoms).toEqual([])
    const uncertain = await createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: fetcherFor((value) => ({ ...value, atoms: [{ ...atom, uncertain: true }] })) }).interpret({ truthSeed: seed })
    expect(uncertain.proposedTruthAtoms[0].uncertain).toBe(true)
  })

  it('rejects malformed and domain-invalid output without retry', async () => {
    const malformed = fetcherFor(undefined, 200, { output_text: '{' })
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: malformed }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code: 'MALFORMED_RESPONSE' }); expect(malformed).toHaveBeenCalledTimes(1)
    const invalid = fetcherFor((value) => ({ ...value, atoms: [{ ...atom, provenance: { startOffset: 0, endOffset: 999 } }] }))
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: invalid }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code: 'INTERPRETATION_INVALID' })
    const forbidden = fetcherFor((value) => ({ ...value, scenarioTruth: { liarPlayerId: 'p1' } }))
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: forbidden }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code: 'MALFORMED_RESPONSE' })
  })

  it('rejects fingerprint and ownership mismatches', async () => {
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: fetcherFor((value) => ({ ...value, sourceContentFingerprint: 'sha256:wrong' })) }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code: 'SOURCE_FINGERPRINT_MISMATCH' })
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: fetcherFor((value) => ({ ...value, playerId: 'other' })) }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code: 'OWNERSHIP_MISMATCH' })
  })

  it.each([
    ['refusal', { status: 'refused' }, 'REFUSAL'], ['incomplete', { status: 'incomplete' }, 'INCOMPLETE_RESPONSE'],
  ] as const)('maps provider %s safely', async (_name, body, code) => {
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: fetcherFor(undefined, 200, body) }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code })
  })

  it('maps timeout, network, rate-limit and provider failures with sanitized telemetry', async () => {
    const story = seed.storyText as string
    const telemetry = vi.fn()
    const timeoutFetcher = vi.fn((_url: Parameters<typeof fetch>[0], init?: RequestInit) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))))
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', timeoutMs: 1, fetcher: timeoutFetcher, onTelemetry: telemetry }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code: 'TIMEOUT' })
    await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: vi.fn(async () => { throw new Error(story) }) }).interpret({ truthSeed: seed })).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    for (const status of [429, 500]) await expect(createOpenAITruthSeedInterpreter({ apiKey: 'key', model: 'model', fetcher: fetcherFor(undefined, status) }).interpret({ truthSeed: seed })).rejects.toBeInstanceOf(TruthSeedInterpreterError)
    expect(JSON.stringify(telemetry.mock.calls)).not.toContain(story)
  })

  it('records supplied token usage, latency and status, sends store false and uses configured/default model/version', async () => {
    const telemetry = vi.fn(); const fetcher = vi.fn(async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      void url
      const request = JSON.parse(String(init?.body)) as { input: { content: string }[] }
      const fingerprint = request.input[1].content.match(/Source fingerprint: (sha256:[0-9a-f]+)/)?.[1] ?? ''
      return new Response(JSON.stringify({ usage: { input_tokens: 3, output_tokens: 5, total_tokens: 8 }, output_text: JSON.stringify({ ...baseOutput, sourceContentFingerprint: fingerprint }) }), { status: 200 })
    })
    const result = createOpenAITruthSeedInterpreter({ apiKey: 'key', fetcher, onTelemetry: telemetry })
    await result.interpret({ truthSeed: seed })
    expect(fetcher).toHaveBeenCalledWith('https://api.openai.com/v1/responses', expect.objectContaining({ headers: expect.objectContaining({ authorization: 'Bearer key' }) }))
    const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body)); expect(body.model).toBe(DEFAULT_TRUTH_SEED_INTERPRETER_MODEL); expect(body.store).toBe(false); expect(body.text.format.name).toBe(TRUTH_SEED_INTERPRETER_VERSION); expect(body.text.format.type).toBe('json_schema'); expect(body.input[1].content).toContain(TRUTH_SEED_INTERPRETER_VERSION)
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 3, outputTokens: 5, totalTokens: 8, latencyMs: expect.any(Number), status: 'SUCCESS' }))
  })

  it('does not expose provider credentials or raw story in domain proposals/errors', async () => {
    const proposal = await createOpenAITruthSeedInterpreter({ apiKey: 'secret-key', model: 'model', fetcher: fetcherFor() }).interpret({ truthSeed: seed })
    expect(JSON.stringify(proposal)).not.toContain(storyText(seed)); expect(JSON.stringify(proposal)).not.toContain('secret-key')
  })
})

function storyText(value: typeof seed): string { return value.storyText as string }
