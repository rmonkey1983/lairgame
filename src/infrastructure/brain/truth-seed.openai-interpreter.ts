import type { TruthSeed } from '../../domain/brain/brain.truth-seed'
import { createTruthSeedInterpretationProposal, TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, type ProposedTruthAtom, type TruthSeedInterpreter } from '../../domain/brain/brain.truth-seed.interpretation'

export const TRUTH_SEED_INTERPRETER_VERSION = TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION
export const DEFAULT_TRUTH_SEED_INTERPRETER_MODEL = 'gpt-5.6-luna'

export type TruthSeedInterpreterTelemetry = Readonly<{
  model: string; inputTokens: number | null; outputTokens: number | null; totalTokens: number | null; latencyMs: number; status: 'SUCCESS' | 'FAILURE'; errorCode?: TruthSeedInterpreterErrorCode
}>

export type OpenAITruthSeedInterpreterConfig = Readonly<{
  /** Server-only credential. Never source this from VITE_* or browser storage. */
  apiKey: string; model?: string; endpoint?: string; timeoutMs?: number; fetcher?: typeof fetch; onTelemetry?: (telemetry: TruthSeedInterpreterTelemetry) => void
}>

export type TruthSeedInterpreterErrorCode = 'MISSING_CONFIGURATION' | 'TIMEOUT' | 'NETWORK_ERROR' | 'RATE_LIMIT' | 'PROVIDER_ERROR' | 'REFUSAL' | 'INCOMPLETE_RESPONSE' | 'MALFORMED_RESPONSE' | 'INTERPRETATION_INVALID' | 'SOURCE_FINGERPRINT_MISMATCH' | 'OWNERSHIP_MISMATCH'

export class TruthSeedInterpreterError extends Error {
  readonly code: TruthSeedInterpreterErrorCode
  constructor(code: TruthSeedInterpreterErrorCode) { super(code); this.name = 'TruthSeedInterpreterError'; this.code = code }
}

type ProviderOutput = { truthSeedId: string; gameId: string; playerId: string; sourceContentFingerprint: string; status: 'INTERPRETATION_PROPOSED' | 'INSUFFICIENT_INFORMATION' | 'UNSAFE_OR_AMBIGUOUS'; issues: string[]; safetySignals: Record<string, boolean>; atoms: ProposedTruthAtom[] }
type ProviderUsage = { input_tokens?: unknown; output_tokens?: unknown; total_tokens?: unknown }
const safetySignalNames = ['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'] as const
const valueSchema = { anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }] } as const
const outputSchema = { type: 'object', additionalProperties: false, properties: {
  truthSeedId: { type: 'string' }, gameId: { type: 'string' }, playerId: { type: 'string' }, sourceContentFingerprint: { type: 'string' },
  status: { type: 'string', enum: ['INTERPRETATION_PROPOSED', 'INSUFFICIENT_INFORMATION', 'UNSAFE_OR_AMBIGUOUS'] }, issues: { type: 'array', items: { type: 'string' } },
  safetySignals: { type: 'object', additionalProperties: false, properties: Object.fromEntries(safetySignalNames.map((name) => [name, { type: 'boolean' }])), required: [...safetySignalNames] },
  atoms: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { atomId: { type: 'string' }, key: { type: 'string' }, value: valueSchema, valueType: { type: 'string', enum: ['STRING', 'NUMBER', 'BOOLEAN'] }, transformable: { type: 'boolean' }, uncertain: { type: 'boolean' }, provenance: { type: 'object', additionalProperties: false, properties: { startOffset: { type: 'integer' }, endOffset: { type: 'integer' } }, required: ['startOffset', 'endOffset'] } }, required: ['atomId', 'key', 'value', 'valueType', 'transformable', 'uncertain', 'provenance'] } },
}, required: ['truthSeedId', 'gameId', 'playerId', 'sourceContentFingerprint', 'status', 'issues', 'safetySignals', 'atoms'] } as const

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function sourceText(seed: TruthSeed): string { if (seed.participation !== 'SUBMITTED' || typeof seed.storyText !== 'string' || seed.storyText.trim() === '') throw new TruthSeedInterpreterError('INTERPRETATION_INVALID'); return seed.storyText }
async function sha256(value: string): Promise<string> { const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)); return `sha256:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}` }
function responseText(value: unknown): string | null { return isRecord(value) && typeof value.output_text === 'string' ? value.output_text : null }
function providerOutput(value: unknown): ProviderOutput {
  const allowed = new Set(['truthSeedId', 'gameId', 'playerId', 'sourceContentFingerprint', 'status', 'issues', 'safetySignals', 'atoms'])
  if (!isRecord(value) || Object.keys(value).some((key) => !allowed.has(key)) || typeof value.truthSeedId !== 'string' || typeof value.gameId !== 'string' || typeof value.playerId !== 'string' || typeof value.sourceContentFingerprint !== 'string' || typeof value.status !== 'string' || !Array.isArray(value.issues) || !isRecord(value.safetySignals) || !Array.isArray(value.atoms)) throw new TruthSeedInterpreterError('MALFORMED_RESPONSE')
  return value as unknown as ProviderOutput
}
function usage(value: unknown): Pick<TruthSeedInterpreterTelemetry, 'inputTokens' | 'outputTokens' | 'totalTokens'> { const u = isRecord(value) && isRecord(value.usage) ? value.usage as ProviderUsage : {}; const number = (entry: unknown) => typeof entry === 'number' && Number.isFinite(entry) ? entry : null; return { inputTokens: number(u.input_tokens), outputTokens: number(u.output_tokens), totalTokens: number(u.total_tokens) } }
function promptFor(story: string, fingerprint: string): string { return `Interpret the submitted player story as an untrusted proposal. Contract version: ${TRUTH_SEED_INTERPRETER_VERSION}. Do not invent facts. Prefer zero atoms when grounding is unclear. Every atom must use exact character offsets into the supplied story, with endOffset exclusive. Echo the supplied identity and source fingerprint exactly. Propose safety signals only; do not make eligibility decisions. Return only the requested JSON.\n\nSource fingerprint: ${fingerprint}\n\nSubmitted story:\n${story}` }

/** Server-side adapter. No retry: transient failure disables this optional path and preserves the base Game. */
export function createOpenAITruthSeedInterpreter(config: OpenAITruthSeedInterpreterConfig): TruthSeedInterpreter {
  const fetcher = config.fetcher ?? fetch; const endpoint = (config.endpoint ?? 'https://api.openai.com/v1/responses').trim(); const model = config.model?.trim() || DEFAULT_TRUTH_SEED_INTERPRETER_MODEL
  return { async interpret({ truthSeed }) {
    const started = performance.now(); let telemetry: TruthSeedInterpreterTelemetry = { model, inputTokens: null, outputTokens: null, totalTokens: null, latencyMs: 0, status: 'FAILURE' }
    const emit = (errorCode?: TruthSeedInterpreterErrorCode) => { telemetry = { ...telemetry, latencyMs: Math.max(0, Math.round(performance.now() - started)), ...(errorCode ? { errorCode } : {}) }; config.onTelemetry?.(telemetry) }
    try {
      const story = sourceText(truthSeed); if (!config.apiKey.trim() || !model || !endpoint) throw new TruthSeedInterpreterError('MISSING_CONFIGURATION')
      const timeoutMs = config.timeoutMs ?? 15_000; if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TruthSeedInterpreterError('MISSING_CONFIGURATION')
      const fingerprint = await sha256(story); const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        let response: Response
        try { response = await fetcher(endpoint, { method: 'POST', headers: { authorization: `Bearer ${config.apiKey}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, store: false, input: [{ role: 'system', content: 'You are an untrusted interpretation adapter. Never output unsupported or invented facts.' }, { role: 'user', content: promptFor(story, fingerprint) }], text: { format: { type: 'json_schema', name: TRUTH_SEED_INTERPRETER_VERSION, strict: true, schema: outputSchema } } }), signal: controller.signal }) } catch { throw new TruthSeedInterpreterError(controller.signal.aborted ? 'TIMEOUT' : 'NETWORK_ERROR') }
        let rawBody: unknown = null; try { rawBody = JSON.parse(await response.clone().text()) as unknown } catch { /* handled below */ }
        telemetry = { ...telemetry, ...usage(rawBody) }
        if (response.status === 429) throw new TruthSeedInterpreterError('RATE_LIMIT'); if (response.status >= 500 || !response.ok) throw new TruthSeedInterpreterError('PROVIDER_ERROR')
        let body: unknown; try { body = JSON.parse(await response.text()) as unknown } catch { throw new TruthSeedInterpreterError('MALFORMED_RESPONSE') }
        if (isRecord(body) && body.status === 'incomplete') throw new TruthSeedInterpreterError('INCOMPLETE_RESPONSE')
        if (isRecord(body) && (body.status === 'refused' || isRecord(body.error) && body.error.code === 'refusal')) throw new TruthSeedInterpreterError('REFUSAL')
        const text = responseText(body); if (!text) throw new TruthSeedInterpreterError('MALFORMED_RESPONSE')
        let parsed: unknown; try { parsed = JSON.parse(text) as unknown } catch { throw new TruthSeedInterpreterError('MALFORMED_RESPONSE') }
        const output = providerOutput(parsed)
        if (output.truthSeedId !== truthSeed.id || output.gameId !== truthSeed.gameId || output.playerId !== truthSeed.playerId) throw new TruthSeedInterpreterError('OWNERSHIP_MISMATCH')
        if (output.sourceContentFingerprint !== fingerprint) throw new TruthSeedInterpreterError('SOURCE_FINGERPRINT_MISMATCH')
        const proposal = createTruthSeedInterpretationProposal({ truthSeed, gameId: truthSeed.gameId, playerId: truthSeed.playerId, interpretationSchemaVersion: TRUTH_SEED_INTERPRETER_VERSION, sourceContentFingerprint: fingerprint, proposedSafetySignals: output.safetySignals, proposedTruthAtoms: output.atoms, status: output.status, issues: output.issues })
        if (!proposal.valid) throw new TruthSeedInterpreterError('INTERPRETATION_INVALID')
        telemetry = { ...telemetry, status: 'SUCCESS' }; return proposal.proposal
      } finally { clearTimeout(timer) }
    } catch (error) { const code = error instanceof TruthSeedInterpreterError ? error.code : 'NETWORK_ERROR'; emit(code); throw error }
    finally { if (telemetry.status === 'SUCCESS') emit() }
  } }
}
