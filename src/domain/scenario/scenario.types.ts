export type ScenarioStatus = 'draft' | 'published' | 'retired'
export type ScenarioVersion = Readonly<{ id: string; scenarioId: string; status: ScenarioStatus }>

export type ScenarioRole = 'LIAR' | 'ACCOMPLICE' | 'SCAPEGOAT' | 'INVESTIGATOR'
export type ScenarioSafetyClassification = 'GENERAL'

export type ScenarioFactSource = Readonly<
  | { type: 'STATIC_SCENARIO'; templateId: string; templateVersion: number }
  | { type: 'ROLE_BOUND_EVENT'; role: ScenarioRole; actionId: string }
  | { type: 'SYSTEM_CONFIRMED_EVENT'; eventType: string; confirmationRule: string }
  | { type: 'AUTHORIZED_GAME_CIRCUMSTANCE'; circumstanceId: string; role: ScenarioRole; actionId: string }
>

export type ScenarioFactValue = Readonly<
  | { type: 'ASSERTION'; value: true }
  | { type: 'ACTION'; actorRole: ScenarioRole; action: string; material: string; timing: string; authorization: 'AUTHORIZED' | 'UNAUTHORIZED' }
  | { type: 'INFORMATION_ADVANTAGE'; advantageType: string; reference: string; gameEffect: string }
  | { type: 'ACCESS_DISTINCTION'; unauthorizedFactId: string; authorizedFactId: string; distinguishingDimensions: readonly ['ACTOR', 'MATERIAL', 'AUTHORIZATION'] }
>

/** Canonical structured fact; statement is optional editorial copy, never its authority. */
export type ScenarioFact = Readonly<{
  factId: string
  kind: 'WORLD_STATE' | 'RULE' | 'ACTION' | 'INFORMATION' | 'DISTINCTION'
  semanticKey: string
  value: ScenarioFactValue
  source: ScenarioFactSource
  visibility: 'PUBLIC' | 'ROLE_PRIVATE' | 'INVESTIGATION'
  statement?: string
}>

export type ScenarioFactRef = Readonly<{ type: 'SCENARIO_FACT'; factId: string }>

export type ScenarioSecret = Readonly<{
  type: 'UNAUTHORIZED_ACTION'
  action: string
  target: string
}>

export type LiarMotive = Readonly<{
  type: 'GAINED_UNFAIR_INFORMATION'
  concealedSecretType: ScenarioSecret['type']
  reason: string
}>

export type ScenarioSecretReconstruction = Readonly<{
  type: 'SCENARIO_SECRET_RECONSTRUCTION'
  who: Readonly<{ role: 'LIAR'; playerId: string }>
  what: Readonly<{ fact: ScenarioFactRef; event: string }>
  why: Readonly<{ motiveType: LiarMotive['type']; explanation: string }>
}>

export type ScenarioTruthDefinition = Readonly<{
  facts: readonly ScenarioFact[]
  concealedActionFactId: string
  actorRole: 'LIAR'
  gainedAdvantage: string
  reconstruction: Readonly<Omit<ScenarioSecretReconstruction, 'who'>>
}>

export type AccompliceKnowledge = Readonly<{
  knowsLiarIdentity: true
  knowsSecret: boolean
  truthFactIds: readonly string[]
}>

export type ScapegoatCondition = Readonly<{
  circumstance: string
  isLegitimate: true
  isInnocent: true
  truthFactIds: readonly string[]
}>

/** Scenario content describes facts and knowledge, never character performance or dialogue. */
export type ScenarioTemplate = Readonly<{
  scenarioTemplateId: string
  version: number
  title: string
  premise: string
  truthDefinition: ScenarioTruthDefinition
  hiddenSecret: ScenarioSecret
  liarMotive: LiarMotive
  accompliceKnowledge: AccompliceKnowledge
  scapegoatCondition: ScapegoatCondition
  investigatorObjective: string
  requiredRoles: readonly ScenarioRole[]
  playerCount?: Readonly<{ min: number; max: number }>
  tableCount?: Readonly<{ min: number; max: number }>
  safetyClassification: ScenarioSafetyClassification
  tags: readonly string[]
}>

export type ScenarioTruth = Readonly<{
  facts: readonly ScenarioFact[]
  concealedActionFactId: string
  actorPlayerId: string
  secret: ScenarioSecret
  gainedAdvantage: string
  motive: LiarMotive
  reconstruction: ScenarioSecretReconstruction
}>

export type ScenarioRoleBinding = Readonly<{ gameId: string; playerId: string; role: ScenarioRole }>
export type ScenarioInstance = Readonly<{
  gameId: string
  template: ScenarioTemplate
  playerIds: readonly string[]
  roleBindings: readonly ScenarioRoleBinding[]
  liarPlayerId: string
  accomplicePlayerId: string
  scapegoatPlayerId: string
  truth: ScenarioTruth
  immutable: true
}>

export type ScenarioTemplateViolation =
  | 'IDENTITY_INVALID' | 'TRUTH_INVALID' | 'SECRET_INVALID' | 'MOTIVE_INVALID'
  | 'MOTIVE_SECRET_MISMATCH' | 'ACCOMPLICE_KNOWLEDGE_INVALID'
  | 'SCAPEGOAT_NOT_INNOCENT' | 'INVESTIGATOR_OBJECTIVE_INVALID'
  | 'REQUIRED_ROLES_INVALID' | 'COUNT_CONSTRAINT_INVALID' | 'SAFETY_CLASSIFICATION_INVALID'
  | 'UNSAFE_OR_PERFORMANCE_CONTENT'

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const specialRoles: readonly ScenarioRole[] = ['LIAR', 'ACCOMPLICE', 'SCAPEGOAT', 'INVESTIGATOR']
const forbiddenKeys = new Set(['persona', 'profession', 'biography', 'character', 'dialogue', 'exactdialogue', 'script', 'scriptedresponse', 'requiredanswer', 'requiredline', 'mandatoryphrase', 'actingdirection', 'emotionalperformance', 'pretendguilt'])
const unsafeContent = /\b(sexual|medical|health history|private finances|financial facts|real player crime|real-player allegation|crime involving a real player|humiliation|trauma|forced disclosure|family secret|relationship details|act suspicious|pretend guilt|scripted dialogue|mandatory phrase|emotional performance|say exactly|must say|you are [a-z]+,? (?:a|an) [0-9]+-year-old)\b/i

function hasForbiddenContent(value: unknown): boolean {
  if (typeof value === 'string') return unsafeContent.test(value)
  if (Array.isArray(value)) return value.some(hasForbiddenContent)
  if (value === null || typeof value !== 'object') return false
  return Object.entries(value).some(([key, nested]) => forbiddenKeys.has(key.replace(/[^a-z]/gi, '').toLowerCase()) || hasForbiddenContent(nested))
}

export function validateScenarioTemplate(template: ScenarioTemplate): readonly ScenarioTemplateViolation[] {
  const violations: ScenarioTemplateViolation[] = []
  if (!template || !nonEmpty(template.scenarioTemplateId) || !Number.isInteger(template.version) || template.version < 1 || !nonEmpty(template.title) || !nonEmpty(template.premise)) violations.push('IDENTITY_INVALID')
  const truth = template?.truthDefinition
  if (!truth || truth.actorRole !== 'LIAR' || !Array.isArray(truth.facts) || truth.facts.length === 0
    || truth.facts.some((fact) => !nonEmpty(fact?.factId) || !nonEmpty(fact?.semanticKey) || !fact?.value?.type || !fact?.source?.type || !['PUBLIC', 'ROLE_PRIVATE', 'INVESTIGATION'].includes(fact?.visibility))
    || new Set(truth.facts.map((fact) => fact.factId)).size !== truth.facts.length
    || !truth.facts.some((fact) => fact.factId === truth.concealedActionFactId && fact.value.type === 'ACTION' && fact.value.actorRole === 'LIAR' && fact.value.authorization === 'UNAUTHORIZED')
    || !nonEmpty(truth.gainedAdvantage) || !truth.reconstruction
    || truth.reconstruction.type !== 'SCENARIO_SECRET_RECONSTRUCTION'
    || truth.reconstruction.what.fact.type !== 'SCENARIO_FACT'
    || !nonEmpty(truth.reconstruction.what.event) || !nonEmpty(truth.reconstruction.why.explanation)
    || truth.reconstruction.why.motiveType !== template?.liarMotive?.type
    || !truth.facts.some((fact) => fact.factId === truth.reconstruction.what.fact.factId)) violations.push('TRUTH_INVALID')
  const byFactId = new Map((truth?.facts ?? []).map((fact) => [fact.factId, fact]))
  for (const fact of truth?.facts ?? []) {
    if (fact.source.type === 'STATIC_SCENARIO'
      && (fact.source.templateId !== template.scenarioTemplateId || fact.source.templateVersion !== template.version)) violations.push('TRUTH_INVALID')
    if (fact.source.type === 'ROLE_BOUND_EVENT'
      && (!nonEmpty(fact.source.actionId) || fact.value.type !== 'ACTION' || fact.value.actorRole !== fact.source.role)) violations.push('TRUTH_INVALID')
    if (fact.source.type === 'AUTHORIZED_GAME_CIRCUMSTANCE'
      && (!nonEmpty(fact.source.circumstanceId) || !nonEmpty(fact.source.actionId) || fact.value.type !== 'ACTION'
        || fact.value.actorRole !== fact.source.role || fact.value.authorization !== 'AUTHORIZED')) violations.push('TRUTH_INVALID')
    if (fact.source.type === 'SYSTEM_CONFIRMED_EVENT'
      && (!nonEmpty(fact.source.eventType) || !nonEmpty(fact.source.confirmationRule))) violations.push('TRUTH_INVALID')
    if (fact.value.type === 'ACCESS_DISTINCTION') {
      const unauthorized = byFactId.get(fact.value.unauthorizedFactId)?.value
      const authorized = byFactId.get(fact.value.authorizedFactId)?.value
      if (fact.source.type !== 'SYSTEM_CONFIRMED_EVENT' || unauthorized?.type !== 'ACTION' || authorized?.type !== 'ACTION'
        || unauthorized.authorization !== 'UNAUTHORIZED' || authorized.authorization !== 'AUTHORIZED'
        || unauthorized.actorRole === authorized.actorRole || unauthorized.material === authorized.material
        || JSON.stringify(fact.value.distinguishingDimensions) !== JSON.stringify(['ACTOR', 'MATERIAL', 'AUTHORIZATION'])) violations.push('TRUTH_INVALID')
    }
  }
  if (!template?.hiddenSecret || template.hiddenSecret.type !== 'UNAUTHORIZED_ACTION' || !nonEmpty(template.hiddenSecret.action) || !nonEmpty(template.hiddenSecret.target)) violations.push('SECRET_INVALID')
  if (!template?.liarMotive || template.liarMotive.type !== 'GAINED_UNFAIR_INFORMATION' || !nonEmpty(template.liarMotive.reason)) violations.push('MOTIVE_INVALID')
  else if (template.liarMotive.concealedSecretType !== template.hiddenSecret?.type) violations.push('MOTIVE_SECRET_MISMATCH')
  const factIds = new Set(truth?.facts?.map((fact) => fact.factId) ?? [])
  const accomplice = template?.accompliceKnowledge
  if (!accomplice || accomplice.knowsLiarIdentity !== true || !Array.isArray(accomplice.truthFactIds)
    || accomplice.truthFactIds.some((id) => !factIds.has(id))) violations.push('ACCOMPLICE_KNOWLEDGE_INVALID')
  if (!template?.scapegoatCondition || !nonEmpty(template.scapegoatCondition.circumstance)
    || template.scapegoatCondition.isLegitimate !== true || template.scapegoatCondition.isInnocent !== true
    || !Array.isArray(template.scapegoatCondition.truthFactIds) || template.scapegoatCondition.truthFactIds.length === 0
    || template.scapegoatCondition.truthFactIds.some((id) => !factIds.has(id))) violations.push('SCAPEGOAT_NOT_INNOCENT')
  if (!nonEmpty(template?.investigatorObjective)) violations.push('INVESTIGATOR_OBJECTIVE_INVALID')
  if (!Array.isArray(template?.requiredRoles) || specialRoles.some((role) => template.requiredRoles.filter((item) => item === role).length !== 1)) violations.push('REQUIRED_ROLES_INVALID')
  for (const count of [template?.playerCount, template?.tableCount]) if (count && (!Number.isInteger(count.min) || !Number.isInteger(count.max) || count.min < 1 || count.max < count.min)) violations.push('COUNT_CONSTRAINT_INVALID')
  if (template?.safetyClassification !== 'GENERAL') violations.push('SAFETY_CLASSIFICATION_INVALID')
  if (hasForbiddenContent(template)) violations.push('UNSAFE_OR_PERFORMANCE_CONTENT')
  return Object.freeze([...new Set(violations)])
}

export type ScenarioInstanceViolation = 'TEMPLATE_INVALID' | 'GAME_ID_INVALID' | 'ROSTER_INVALID' | 'ROLE_BINDING_INVALID' | 'SPECIAL_ROLE_MISSING' | 'TRUTH_BINDING_INVALID'

export function validateScenarioInstance(instance: ScenarioInstance): readonly ScenarioInstanceViolation[] {
  const violations: ScenarioInstanceViolation[] = []
  if (!instance || validateScenarioTemplate(instance.template).length) violations.push('TEMPLATE_INVALID')
  if (!nonEmpty(instance?.gameId) || instance?.immutable !== true) violations.push('GAME_ID_INVALID')
  const players = instance?.playerIds ?? []
  if (!Array.isArray(players) || players.length === 0 || players.some((id) => !nonEmpty(id)) || new Set(players).size !== players.length) violations.push('ROSTER_INVALID')
  const bindings = instance?.roleBindings ?? []
  if (!Array.isArray(bindings) || bindings.some((binding) => binding.gameId !== instance?.gameId || !players.includes(binding.playerId) || !specialRoles.includes(binding.role)) || new Set(bindings.map((binding) => binding.playerId)).size !== bindings.length) violations.push('ROLE_BINDING_INVALID')
  const byRole = (role: ScenarioRole) => bindings.filter((binding) => binding.role === role)
  if ((['LIAR', 'ACCOMPLICE', 'SCAPEGOAT'] as const).some((role) => byRole(role).length !== 1) || byRole('INVESTIGATOR').length < 1
    || byRole('LIAR')[0]?.playerId !== instance?.liarPlayerId
    || byRole('ACCOMPLICE')[0]?.playerId !== instance?.accomplicePlayerId
    || byRole('SCAPEGOAT')[0]?.playerId !== instance?.scapegoatPlayerId) violations.push('SPECIAL_ROLE_MISSING')
  if (!instance?.truth || instance.truth.actorPlayerId !== instance?.liarPlayerId || !players.includes(instance.truth.actorPlayerId)
    || !Array.isArray(instance.truth.facts) || instance.truth.facts.length === 0
    || instance.truth.concealedActionFactId !== instance?.template?.truthDefinition.concealedActionFactId
    || instance.truth.secret.type !== instance?.template?.hiddenSecret.type
    || instance.truth.secret.action !== instance?.template?.hiddenSecret.action
    || instance.truth.motive.type !== instance?.template?.liarMotive.type
    || instance.truth.motive.concealedSecretType !== instance.truth.secret.type
    || instance.truth.motive.reason !== instance?.template?.liarMotive.reason
    || instance.truth.gainedAdvantage !== instance?.template?.truthDefinition.gainedAdvantage
    || JSON.stringify([...instance.truth.facts].sort((a, b) => a.factId.localeCompare(b.factId))) !== JSON.stringify([...instance.template.truthDefinition.facts].sort((a, b) => a.factId.localeCompare(b.factId)))
    || !instance.truth.facts.some((fact) => fact.factId === instance.truth.concealedActionFactId)
    || instance.truth.reconstruction?.type !== 'SCENARIO_SECRET_RECONSTRUCTION'
    || instance.truth.reconstruction.who?.role !== 'LIAR'
    || instance.truth.reconstruction.who?.playerId !== instance.liarPlayerId
    || instance.truth.reconstruction.what?.fact?.factId !== instance.truth.concealedActionFactId
    || instance.truth.reconstruction.why?.motiveType !== instance.template.truthDefinition.reconstruction.why.motiveType
    || instance.truth.reconstruction.why?.explanation !== instance.template.truthDefinition.reconstruction.why.explanation
    || !instance.truth.facts.some((fact) => fact.factId === instance.truth.reconstruction.what?.fact?.factId)) violations.push('TRUTH_BINDING_INVALID')
  return Object.freeze([...new Set(violations)])
}

/** Player-facing role knowledge contract; no delivery or persistence is performed here. */
export function scenarioKnowledgeForRole(instance: ScenarioInstance, role: ScenarioRole): Readonly<Record<string, unknown>> {
  if (role === 'LIAR') return Object.freeze({ truth: instance.truth, secret: instance.truth.secret, motive: instance.truth.motive })
  if (role === 'ACCOMPLICE') return Object.freeze({ liarPlayerId: instance.liarPlayerId, secret: instance.template.accompliceKnowledge.knowsSecret ? instance.truth.secret : undefined, facts: Object.freeze(instance.truth.facts.filter((fact) => instance.template.accompliceKnowledge.truthFactIds.includes(fact.factId))) })
  if (role === 'SCAPEGOAT') return Object.freeze({ circumstance: instance.template.scapegoatCondition.circumstance, innocent: true })
  return Object.freeze({ objective: instance.template.investigatorObjective })
}
