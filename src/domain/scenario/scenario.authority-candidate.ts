import { validateScenarioInstance, type ScenarioFact, type ScenarioInstance, type ScenarioRole, type ScenarioSecretReconstruction } from './scenario.types'

export const SCENARIO_AUTHORITY_CANDIDATE_SCHEMA = 'scenario-authority-candidate-v0.66'

export type ScenarioAuthorityCandidate = Readonly<{
  schemaVersion: typeof SCENARIO_AUTHORITY_CANDIDATE_SCHEMA
  state: 'CANDIDATE_ONLY'
  gameId: string
  source: Readonly<{ type: 'BBL_SCENARIO'; templateId: string; templateVersion: number }>
  roleBindings: readonly Readonly<{ role: ScenarioRole; playerId: string }>[]
  truth: Readonly<{
    facts: readonly ScenarioFact[]
    concealedActionFactId: string
    actorPlayerId: string
    secret: Readonly<{ type: string; action: string; target: string }>
    gainedAdvantage: string
    motive: Readonly<{ type: string; concealedSecretType: string; reason: string }>
    reconstruction: ScenarioSecretReconstruction
  }>
  roleTruthRefs: Readonly<{
    liar: Readonly<{ factIds: readonly string[]; secret: true; motive: true }>
    accomplice: Readonly<{ factIds: readonly string[]; secret: boolean }>
    scapegoat: Readonly<{ circumstance: string; innocent: true; factRefs: readonly Readonly<{ type: 'SCENARIO_FACT'; factId: string }>[] }>
  }>
  scenarioFingerprint: string
  immutable: true
}>

export type ScenarioAuthorityCandidateViolation =
  | 'SCENARIO_INSTANCE_INVALID'
  | 'TEMPLATE_TRUTH_MISMATCH'
  | 'ROLE_BINDING_MISMATCH'

export type ScenarioAuthorityCandidateResult = Readonly<
  | { valid: true; candidate: ScenarioAuthorityCandidate }
  | { valid: false; violations: readonly ScenarioAuthorityCandidateViolation[] }
>

const digest = (value: unknown): string => {
  const source = JSON.stringify(value)
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}

const freeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}

function matchesTemplateTruth(instance: ScenarioInstance): boolean {
  const { template, truth } = instance
  const expectedFacts = [...template.truthDefinition.facts].sort((a, b) => a.factId.localeCompare(b.factId))
  const actualFacts = [...truth.facts].sort((a, b) => a.factId.localeCompare(b.factId))
  return JSON.stringify(actualFacts) === JSON.stringify(expectedFacts)
    && truth.concealedActionFactId === template.truthDefinition.concealedActionFactId
    && truth.secret.type === template.hiddenSecret.type
    && truth.secret.action === template.hiddenSecret.action
    && truth.secret.target === template.hiddenSecret.target
    && truth.gainedAdvantage === template.truthDefinition.gainedAdvantage
    && truth.motive.type === template.liarMotive.type
    && truth.motive.concealedSecretType === template.liarMotive.concealedSecretType
    && truth.motive.reason === template.liarMotive.reason
    && JSON.stringify({ ...truth.reconstruction, who: undefined }) === JSON.stringify({ ...template.truthDefinition.reconstruction, who: undefined })
}

/**
 * Maps a validated BBL ScenarioInstance to a deterministic, non-persistable
 * publication candidate. It deliberately does not build GameScenarioTruth,
 * package/evidence references, or runtime state.
 */
export function createScenarioAuthorityCandidate(instance: ScenarioInstance): ScenarioAuthorityCandidateResult {
  const violations: ScenarioAuthorityCandidateViolation[] = []
  if (validateScenarioInstance(instance).length > 0) violations.push('SCENARIO_INSTANCE_INVALID')
  if (instance && !matchesTemplateTruth(instance)) violations.push('TEMPLATE_TRUTH_MISMATCH')

  const expectedSpecialBindings = [
    ['LIAR', instance?.liarPlayerId],
    ['ACCOMPLICE', instance?.accomplicePlayerId],
    ['SCAPEGOAT', instance?.scapegoatPlayerId],
  ] as const
  if (instance && expectedSpecialBindings.some(([role, playerId]) =>
    instance.roleBindings.filter((binding) => binding.role === role && binding.playerId === playerId && binding.gameId === instance.gameId).length !== 1,
  )) violations.push('ROLE_BINDING_MISMATCH')

  if (violations.length) return Object.freeze({ valid: false as const, violations: Object.freeze([...new Set(violations)]) })

  const roleBindings = [...instance.roleBindings]
    .map(({ role, playerId }) => Object.freeze({ role, playerId }))
    .sort((a, b) => a.role.localeCompare(b.role) || a.playerId.localeCompare(b.playerId))
  const facts = [...instance.truth.facts]
    .map((scenarioFact) => scenarioFact)
    .sort((a, b) => a.factId.localeCompare(b.factId))
  const factIds = facts.map(({ factId }) => factId)
  const accompliceFacts = [...instance.template.accompliceKnowledge.truthFactIds].sort()
  const source = Object.freeze({
    type: 'BBL_SCENARIO' as const,
    templateId: instance.template.scenarioTemplateId,
    templateVersion: instance.template.version,
  })
  const truth = Object.freeze({
    facts: Object.freeze(facts),
    concealedActionFactId: instance.truth.concealedActionFactId,
    actorPlayerId: instance.truth.actorPlayerId,
    secret: Object.freeze({ ...instance.truth.secret }),
    gainedAdvantage: instance.truth.gainedAdvantage,
    motive: Object.freeze({ ...instance.truth.motive }),
    reconstruction: Object.freeze({ ...instance.truth.reconstruction, who: Object.freeze({ ...instance.truth.reconstruction.who }), what: Object.freeze({ ...instance.truth.reconstruction.what, fact: Object.freeze({ ...instance.truth.reconstruction.what.fact }) }), why: Object.freeze({ ...instance.truth.reconstruction.why }) }),
  })
  const roleTruthRefs = Object.freeze({
    liar: Object.freeze({ factIds: Object.freeze(factIds), secret: true as const, motive: true as const }),
    accomplice: Object.freeze({ factIds: Object.freeze(accompliceFacts), secret: instance.template.accompliceKnowledge.knowsSecret }),
    scapegoat: Object.freeze({ circumstance: instance.template.scapegoatCondition.circumstance, innocent: true as const, factRefs: Object.freeze([...instance.template.scapegoatCondition.truthFactIds].sort().map((factId) => Object.freeze({ type: 'SCENARIO_FACT' as const, factId }))) }),
  })
  // Deliberately excludes title, premise, tags, and objective/presentation copy.
  const identity = {
    schemaVersion: SCENARIO_AUTHORITY_CANDIDATE_SCHEMA,
    gameId: instance.gameId,
    source,
    roleBindings,
    truth,
    roleTruthRefs,
  }
  const candidate = freeze({
    ...identity,
    state: 'CANDIDATE_ONLY' as const,
    scenarioFingerprint: `bbl-scenario-authority:${digest(identity)}`,
    immutable: true as const,
  }) as ScenarioAuthorityCandidate
  return Object.freeze({ valid: true as const, candidate })
}
