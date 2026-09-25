import { describe, expect, it } from 'vitest'
import { S01_LA_BUSTA_APERTA } from './scenario.canonical'
import type { ScenarioInstance } from './scenario.types'
import { createScenarioAuthorityCandidate } from './scenario.authority-candidate'

function instance(overrides: Partial<ScenarioInstance> = {}): ScenarioInstance {
  const gameId = 'game-s01'
  const template = S01_LA_BUSTA_APERTA
  return {
    gameId,
    template,
    playerIds: ['player-liar', 'player-accomplice', 'player-scapegoat', 'player-investigator'],
    roleBindings: [
      { gameId, playerId: 'player-liar', role: 'LIAR' },
      { gameId, playerId: 'player-accomplice', role: 'ACCOMPLICE' },
      { gameId, playerId: 'player-scapegoat', role: 'SCAPEGOAT' },
      { gameId, playerId: 'player-investigator', role: 'INVESTIGATOR' },
    ],
    liarPlayerId: 'player-liar',
    accomplicePlayerId: 'player-accomplice',
    scapegoatPlayerId: 'player-scapegoat',
    truth: {
      facts: template.truthDefinition.facts,
      concealedActionFactId: template.truthDefinition.concealedActionFactId,
      actorPlayerId: 'player-liar',
      secret: template.hiddenSecret,
      gainedAdvantage: template.truthDefinition.gainedAdvantage,
      motive: template.liarMotive,
      reconstruction: { ...template.truthDefinition.reconstruction, who: { role: 'LIAR', playerId: 'player-liar' } },
    },
    immutable: true,
    ...overrides,
  }
}

function mapped(value: ScenarioInstance = instance()) {
  const result = createScenarioAuthorityCandidate(value)
  expect(result.valid).toBe(true)
  if (!result.valid) throw new Error(`Invalid fixture: ${result.violations.join(', ')}`)
  return result.candidate
}

describe('v0.66 BBL Scenario authority candidate', () => {
  it('maps S01 truth, source lineage, actual roles, and role-bound truth references without inventing package/evidence data', () => {
    const candidate = mapped()
    expect(candidate.state).toBe('CANDIDATE_ONLY')
    expect(candidate.source).toEqual({ type: 'BBL_SCENARIO', templateId: 'S01', templateVersion: 1 })
    expect(candidate.roleBindings).toEqual(expect.arrayContaining([
      { role: 'LIAR', playerId: 'player-liar' },
      { role: 'ACCOMPLICE', playerId: 'player-accomplice' },
      { role: 'SCAPEGOAT', playerId: 'player-scapegoat' },
    ]))
    expect(candidate.truth.facts.map((fact) => fact.factId)).toEqual([
      'F01_RESERVED_ENVELOPE_EXISTS', 'F02_ENVELOPE_MUST_REMAIN_CLOSED', 'F03_LIAR_OPENS_EARLY',
      'F04_LIAR_READS_CONTENT', 'F05_EARLY_GAME_INFORMATION_DEFINED', 'F06_LIAR_OBTAINS_ADVANTAGE',
      'F07_ENVELOPE_RETURNED', 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION',
      'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE',
    ])
    expect(candidate.truth.secret).toEqual({ type: 'UNAUTHORIZED_ACTION', action: 'OPENED_RESERVED_ENVELOPE', target: 'busta sigillata riservata' })
    expect(candidate.truth.motive.reason).toContain('Conservare il vantaggio informativo')
    expect(candidate.roleTruthRefs.accomplice).toEqual({ factIds: ['F03_LIAR_OPENS_EARLY'], secret: true })
    expect(candidate.roleTruthRefs.scapegoat).toMatchObject({ innocent: true, factRefs: expect.arrayContaining([{ type: 'SCENARIO_FACT', factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION' }]) })
    expect(candidate).not.toHaveProperty('evidence')
    expect(candidate).not.toHaveProperty('packageFingerprint')
    expect(candidate).not.toHaveProperty('fragmentGraphRef')
    expect(candidate).not.toHaveProperty('deliveryIds')
    expect(candidate).not.toHaveProperty('missions')
  })

  it('is deterministic and excludes presentation-only copy from authority identity', () => {
    const first = mapped()
    const second = mapped(instance({ template: { ...S01_LA_BUSTA_APERTA, title: 'Titolo editoriale aggiornato', premise: 'Copy introduttiva diversa.' } }))
    expect(second.scenarioFingerprint).toBe(first.scenarioFingerprint)
    expect(second).toEqual(first)
  })

  it('changes the fingerprint when the authoritative Secret changes', () => {
    const original = instance()
    const secret = { ...original.truth.secret, action: 'READ_RESERVED_ENVELOPE' }
    const changedTemplate = { ...original.template, hiddenSecret: secret }
    const changed = instance({ template: changedTemplate, truth: { ...original.truth, secret } })
    expect(mapped(changed).scenarioFingerprint).not.toBe(mapped(original).scenarioFingerprint)
  })

  it('changes the fingerprint when the authoritative motive changes', () => {
    const original = instance()
    const motive = { ...original.template.liarMotive, reason: 'Mantenere il vantaggio e non essere identificato.' }
    const changedTemplate = { ...original.template, liarMotive: motive }
    const changed = instance({ template: changedTemplate, truth: { ...original.truth, motive } })
    expect(mapped(changed).scenarioFingerprint).not.toBe(mapped(original).scenarioFingerprint)
  })

  it('rejects wrong-Game bindings, missing LIAR, and upstream fictional/script content', () => {
    const original = instance()
    expect(createScenarioAuthorityCandidate(instance({ roleBindings: original.roleBindings.map((binding, index) => index === 0 ? { ...binding, gameId: 'other-game' } : binding) })).valid).toBe(false)
    expect(createScenarioAuthorityCandidate(instance({ roleBindings: original.roleBindings.filter((binding) => binding.role !== 'LIAR') })).valid).toBe(false)
    const unsafeTemplate = { ...original.template, requiredLine: 'Say exactly: I opened the envelope.' }
    expect(createScenarioAuthorityCandidate(instance({ template: unsafeTemplate })).valid).toBe(false)
  })

  it('rejects truth semantics that diverge from the versioned template', () => {
    const original = instance()
    expect(createScenarioAuthorityCandidate(instance({ truth: { ...original.truth, gainedAdvantage: 'A different advantage.' } })).valid).toBe(false)
  })
})
