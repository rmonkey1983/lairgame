import { describe, expect, it } from 'vitest'
import { S01_LA_BUSTA_APERTA } from './scenario.canonical'
import { scenarioKnowledgeForRole, validateScenarioInstance, validateScenarioTemplate, type ScenarioInstance } from './scenario.types'

function validTemplate() {
  return {
    ...S01_LA_BUSTA_APERTA,
    scenarioTemplateId: 'GENERIC-1',
    title: 'Generic situation',
    premise: 'A reserved item exists before the game begins.',
    truthDefinition: {
      ...S01_LA_BUSTA_APERTA.truthDefinition,
      facts: S01_LA_BUSTA_APERTA.truthDefinition.facts.map((item) => item.source.type === 'STATIC_SCENARIO'
        ? { ...item, source: { ...item.source, templateId: 'GENERIC-1' } }
        : item),
    },
  }
}

function validInstance(gameId = 'game-1'): ScenarioInstance {
  const template = validTemplate()
  const truth = {
    facts: template.truthDefinition.facts,
    concealedActionFactId: template.truthDefinition.concealedActionFactId,
    actorPlayerId: 'p-liar',
    secret: template.hiddenSecret,
    gainedAdvantage: template.truthDefinition.gainedAdvantage,
    motive: template.liarMotive,
    reconstruction: { ...template.truthDefinition.reconstruction, who: { role: 'LIAR' as const, playerId: 'p-liar' } },
  }
  return {
    gameId,
    template,
    playerIds: ['p-liar', 'p-accomplice', 'p-scapegoat', 'p-investigator'],
    roleBindings: [
      { gameId, playerId: 'p-liar', role: 'LIAR' },
      { gameId, playerId: 'p-accomplice', role: 'ACCOMPLICE' },
      { gameId, playerId: 'p-scapegoat', role: 'SCAPEGOAT' },
      { gameId, playerId: 'p-investigator', role: 'INVESTIGATOR' },
    ],
    liarPlayerId: 'p-liar', accomplicePlayerId: 'p-accomplice', scapegoatPlayerId: 'p-scapegoat', truth, immutable: true,
  }
}

describe('scenario domain foundation', () => {
  it('accepts a valid generic template and the canonical S01 data fixture', () => {
    expect(validateScenarioTemplate(validTemplate())).toEqual([])
    expect(validateScenarioTemplate(S01_LA_BUSTA_APERTA)).toEqual([])
    expect(S01_LA_BUSTA_APERTA.hiddenSecret.action).toBe('OPENED_RESERVED_ENVELOPE')
    expect(S01_LA_BUSTA_APERTA.truthDefinition.facts.map(({ factId }) => factId)).toHaveLength(10)
    expect(S01_LA_BUSTA_APERTA.truthDefinition.facts.find(({ factId }) => factId === 'F05_EARLY_GAME_INFORMATION_DEFINED')?.value).toMatchObject({ type: 'INFORMATION_ADVANTAGE', advantageType: 'DISCUSSION_ORDER_HINT', reference: 'ROUND_1_OPENING' })
    expect(S01_LA_BUSTA_APERTA.truthDefinition.facts.find(({ factId }) => factId === 'F10_ACCESS_IS_DISTINGUISHABLE')?.source).toMatchObject({ type: 'SYSTEM_CONFIRMED_EVENT', confirmationRule: 'COMPARE_ACTOR_MATERIAL_AUTHORIZATION' })
    expect(Object.isFrozen(S01_LA_BUSTA_APERTA.truthDefinition.facts[2]?.value)).toBe(true)
  })

  it('rejects a distinction that does not compare the authorized and unauthorized actions', () => {
    const facts = S01_LA_BUSTA_APERTA.truthDefinition.facts.map((item) => item.factId === 'F10_ACCESS_IS_DISTINGUISHABLE'
      ? { ...item, value: { ...item.value, authorizedFactId: 'F03_LIAR_OPENS_EARLY' } as never }
      : item)
    expect(validateScenarioTemplate({ ...S01_LA_BUSTA_APERTA, truthDefinition: { ...S01_LA_BUSTA_APERTA.truthDefinition, facts } })).toContain('TRUTH_INVALID')
  })

  it('rejects missing secret and motive', () => {
    expect(validateScenarioTemplate({ ...validTemplate(), hiddenSecret: undefined } as never)).toContain('SECRET_INVALID')
    expect(validateScenarioTemplate({ ...validTemplate(), liarMotive: undefined } as never)).toContain('MOTIVE_INVALID')
  })

  it('rejects persona/script fields and unsafe/forced-performance content', () => {
    expect(validateScenarioTemplate({ ...validTemplate(), persona: 'You are a lawyer.' } as never)).toContain('UNSAFE_OR_PERFORMANCE_CONTENT')
    expect(validateScenarioTemplate({ ...validTemplate(), requiredAnswer: 'Say exactly: I did it.' } as never)).toContain('UNSAFE_OR_PERFORMANCE_CONTENT')
    expect(validateScenarioTemplate({ ...validTemplate(), premise: 'Pretend guilt and act suspicious.' })).toContain('UNSAFE_OR_PERFORMANCE_CONTENT')
  })

  it('requires an innocent scapegoat and bounds accomplice knowledge to declared facts', () => {
    expect(validateScenarioTemplate({ ...validTemplate(), scapegoatCondition: { ...validTemplate().scapegoatCondition, isInnocent: false } as never })).toContain('SCAPEGOAT_NOT_INNOCENT')
    expect(validateScenarioTemplate({ ...validTemplate(), accompliceKnowledge: { ...validTemplate().accompliceKnowledge, truthFactIds: ['UNKNOWN'] } })).toContain('ACCOMPLICE_KNOWLEDGE_INVALID')
  })

  it('binds truth and all special roles to one Game roster', () => {
    expect(validateScenarioInstance(validInstance())).toEqual([])
    const wrongGame = validInstance()
    const invalidBindings = wrongGame.roleBindings.map((binding) => ({ ...binding, gameId: 'other-game' }))
    expect(validateScenarioInstance({ ...wrongGame, roleBindings: invalidBindings })).toContain('ROLE_BINDING_INVALID')
    expect(validateScenarioInstance({ ...wrongGame, roleBindings: wrongGame.roleBindings.slice(0, 3) })).toContain('SPECIAL_ROLE_MISSING')
  })

  it('enforces distinct role information projections', () => {
    const instance = validInstance()
    expect(scenarioKnowledgeForRole(instance, 'LIAR')).toHaveProperty('secret')
    expect(scenarioKnowledgeForRole(instance, 'ACCOMPLICE')).toHaveProperty('liarPlayerId', 'p-liar')
    expect(scenarioKnowledgeForRole(instance, 'SCAPEGOAT')).toEqual({ circumstance: instance.template.scapegoatCondition.circumstance, innocent: true })
    const investigator = scenarioKnowledgeForRole(instance, 'INVESTIGATOR')
    expect(investigator).not.toHaveProperty('liarPlayerId')
    expect(investigator).not.toHaveProperty('secret')
    expect(investigator).not.toHaveProperty('truth')
  })
})
