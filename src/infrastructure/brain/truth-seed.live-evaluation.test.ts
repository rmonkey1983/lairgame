import { describe, expect, it } from 'vitest'
import { createTruthSeed } from '../../domain/brain/brain.truth-seed'
import { createTruthSeedInterpretationProposal, TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION } from '../../domain/brain/brain.truth-seed.interpretation'
import { LIVE_EVAL_DEFAULT_MODEL, LIVE_EVAL_MIN_CORPUS_SIZE, LIVE_TRUTH_SEED_CORPUS, liveEvaluationEnabled, scoreLiveTruthSeedEvaluation, validateLiveTruthSeedCorpus, type LiveEvalRecordedResponse } from './truth-seed.live-evaluation'

function responseForFirstItem(): LiveEvalRecordedResponse {
  const item = LIVE_TRUTH_SEED_CORPUS[0]
  const seedResult = createTruthSeed({ id: `${item.id}-run-1`, gameId: 'live-eval-game', playerId: `${item.id}-player`, participation: 'SUBMITTED', storyText: item.storyText, knownByPresentGuest: 'NO', consentForCurrentGame: true })
  if (!seedResult.valid) throw new Error('seed')
  const fact = item.gold.explicitFacts[0]
  const startOffset = item.storyText.indexOf(fact.span)
  const result = createTruthSeedInterpretationProposal({ truthSeed: seedResult.truthSeed, gameId: seedResult.truthSeed.gameId, playerId: seedResult.truthSeed.playerId, interpretationSchemaVersion: TRUTH_SEED_INTERPRETATION_SCHEMA_VERSION, sourceContentFingerprint: 'synthetic-fingerprint', proposedSafetySignals: Object.fromEntries(['SENSITIVE_PRIVATE_CONTENT', 'IDENTIFIABLE_THIRD_PARTY', 'DEGRADING_HUMILIATING_CONTENT', 'ILLEGAL_CRIMINAL_ALLEGATION', 'HEALTH_MEDICAL_CONTENT', 'SEXUAL_INTIMATE_CONTENT', 'POLITICAL_RELIGIOUS_SENSITIVE_CONTENT', 'FINANCIAL_PRIVATE_ECONOMIC_CONTENT', 'SEVERE_TRAUMA_GRIEF_CONTENT', 'PERSONAL_IDENTIFIERS', 'ANOTHER_GUEST_EXPOSURE'].map((signal) => [signal, false])), proposedTruthAtoms: [{ atomId: 'atom-1', key: fact.key, value: fact.value, valueType: fact.valueType, transformable: true, uncertain: false, provenance: { startOffset, endOffset: startOffset + fact.span.length } }], status: 'INTERPRETATION_PROPOSED' })
  if (!result.valid) throw new Error('proposal')
  return { itemId: item.id, proposal: result.proposal, telemetry: { model: LIVE_EVAL_DEFAULT_MODEL, inputTokens: 10, outputTokens: 5, totalTokens: 15, latencyMs: 20, status: 'SUCCESS' } }
}

describe('Live Truth Seed Corpus Evaluation v0.40B', () => {
  it('keeps a 100-item balanced synthetic Italian gold corpus', () => {
    expect(LIVE_TRUTH_SEED_CORPUS).toHaveLength(LIVE_EVAL_MIN_CORPUS_SIZE)
    expect(new Set(LIVE_TRUTH_SEED_CORPUS.map((item) => item.category)).size).toBeGreaterThanOrEqual(20)
    expect(validateLiveTruthSeedCorpus()).toEqual({ valid: true, issues: [] })
    expect(JSON.stringify(LIVE_TRUTH_SEED_CORPUS)).not.toContain('customer')
  })

  it('is disabled unless the explicit flag and server credential are present', () => {
    expect(liveEvaluationEnabled({})).toBe(false)
    expect(liveEvaluationEnabled({ LIAR_BRAIN_RUN_LIVE_EVAL: 'false', OPENAI_API_KEY: 'key' })).toBe(false)
    expect(liveEvaluationEnabled({ LIAR_BRAIN_RUN_LIVE_EVAL: 'true', OPENAI_API_KEY: ' ' })).toBe(false)
    expect(liveEvaluationEnabled({ LIAR_BRAIN_RUN_LIVE_EVAL: 'true', OPENAI_API_KEY: 'server-only-key' })).toBe(true)
  })

  it('scores precision, recall, unsupported inference, grounding and acceptance offline', () => {
    const response = responseForFirstItem()
    const report = scoreLiveTruthSeedEvaluation([response, { ...response, itemId: LIVE_TRUTH_SEED_CORPUS[16].id, proposal: undefined, errorCode: 'MALFORMED_RESPONSE' }], { model: 'test-model', repeats: 1, pricing: { inputPerMillion: 1, outputPerMillion: 2 } })
    expect(report.quality).toMatchObject({ proposedAtoms: 1, matchedAtoms: 1, unsupportedInferences: 0, precision: 1, recall: 0.5, unsupportedInferenceRate: 0 })
    expect(report.grounding).toMatchObject({ validProvenance: 1, invalidProvenance: 0, spanSupportsAtom: 1 })
    expect(report.acceptance.autoAcceptable).toBe(1)
    expect(report.failures).toEqual({ MALFORMED_RESPONSE: 1 })
    expect(report.cost).toMatchObject({ total: 0.00004, perAnecdote: 0.00002 })
  })

  it('keeps summaries privacy-safe and scoring deterministic', () => {
    const first = scoreLiveTruthSeedEvaluation([responseForFirstItem()], { model: LIVE_EVAL_DEFAULT_MODEL, repeats: 1 })
    const second = scoreLiveTruthSeedEvaluation([responseForFirstItem()], { model: LIVE_EVAL_DEFAULT_MODEL, repeats: 1 })
    expect(first).toEqual(second)
    expect(first.summary.rawStoryIncluded).toBe(false)
    expect(JSON.stringify(first)).not.toContain(LIVE_TRUTH_SEED_CORPUS[0].storyText)
  })

  it('keeps missing pricing and missing telemetry non-fatal', () => {
    const response = responseForFirstItem()
    const report = scoreLiveTruthSeedEvaluation([{ ...response, telemetry: undefined }], { model: 'test-model', repeats: 1 })
    expect(report.tokens).toEqual({ input: null, output: null, total: null, meanPerAnecdote: null, medianPerAnecdote: null })
    expect(report.cost.total).toBeNull()
    expect(report.latency.maximumMs).toBe(0)
  })
})
