import { describe, expect, it } from 'vitest'
import { createS01FinalTheoryBlueprintV2, evaluateFinalTheoryV2, validateFinalTheoryBlueprintV2 } from './brain.final-theory-v2'

describe('FinalTheoryBlueprintV2', () => {
  it('creates deterministic safe choices without exposing answer flags as player labels', () => {
    const first = createS01FinalTheoryBlueprintV2()
    const second = createS01FinalTheoryBlueprintV2()
    expect(first).toEqual(second)
    expect(validateFinalTheoryBlueprintV2(first)).toEqual([])
    expect(first.whatChoices).toHaveLength(4)
    expect(first.whyChoices).toHaveLength(4)
    expect(first.whatChoices.every((choice) => choice.label)).toBe(true)
  })

  it('evaluates WHO, WHAT and WHY independently', () => {
    const blueprint = createS01FinalTheoryBlueprintV2()
    expect(evaluateFinalTheoryV2({ whoPlayerId: 'liar', whatChoiceId: blueprint.correctWhatChoiceId, whyChoiceId: blueprint.correctWhyChoiceId }, 'liar', blueprint)).toMatchObject({ whoCorrect: true, whatCorrect: true, whyCorrect: true, dimensionsCorrect: 3 })
    expect(evaluateFinalTheoryV2({ whoPlayerId: 'other', whatChoiceId: blueprint.correctWhatChoiceId, whyChoiceId: 'wrong' }, 'liar', blueprint)).toMatchObject({ whoCorrect: false, whatCorrect: true, whyCorrect: false, dimensionsCorrect: 1 })
  })

  it('fails closed when a choice is removed or answer identity is changed', () => {
    const blueprint = createS01FinalTheoryBlueprintV2()
    expect(validateFinalTheoryBlueprintV2({ ...blueprint, whatChoices: blueprint.whatChoices.slice(0, 2) })).toContain('WHAT_CHOICES_INVALID')
    expect(validateFinalTheoryBlueprintV2({ ...blueprint, correctWhyChoiceId: 'unknown' })).toContain('WHY_ANSWER_INVALID')
  })
})
