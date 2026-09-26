export const FINAL_THEORY_BLUEPRINT_V2 = 'final-theory-blueprint-v2'

export type FinalTheoryDimension = 'WHO' | 'WHAT' | 'WHY'
export type FinalTheoryChoice = Readonly<{
  id: string
  dimension: FinalTheoryDimension
  label: string
  semanticMeaning: string
  canonicalAnswer: boolean
}>

export type FinalTheoryBlueprintV2 = Readonly<{
  contractVersion: typeof FINAL_THEORY_BLUEPRINT_V2
  scenarioTemplateId: string
  scenarioTemplateVersion: number
  whatChoices: readonly FinalTheoryChoice[]
  whyChoices: readonly FinalTheoryChoice[]
  correctWhatChoiceId: string
  correctWhyChoiceId: string
  fingerprint: string
  immutable: true
}>

export type FinalTheoryV2 = Readonly<{
  gameId: string
  voterPlayerId: string
  whoPlayerId: string
  whatChoiceId: string
  whyChoiceId: string
  submittedAt: string
  revision: number
  locked: boolean
}>

export type FinalTheoryEvaluation = Readonly<{
  whoCorrect: boolean
  whatCorrect: boolean
  whyCorrect: boolean
  dimensionsCorrect: 0 | 1 | 2 | 3
}>

const stable = (value: unknown) => JSON.stringify(value)
function digest(value: unknown): string {
  const source = stable(value)
  let hash = 14695981039346656037n
  for (let index = 0; index < source.length; index += 1) {
    hash ^= BigInt(source.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return hash.toString(16).padStart(16, '0')
}

const choice = (id: string, dimension: FinalTheoryDimension, label: string, semanticMeaning: string, canonicalAnswer = false): FinalTheoryChoice => Object.freeze({ id, dimension, label, semanticMeaning, canonicalAnswer })

function createFinalTheoryBlueprintV2(scenarioTemplateId: string, whatChoices: readonly FinalTheoryChoice[], whyChoices: readonly FinalTheoryChoice[]): FinalTheoryBlueprintV2 {
  const identity = { contractVersion: FINAL_THEORY_BLUEPRINT_V2 as typeof FINAL_THEORY_BLUEPRINT_V2, scenarioTemplateId, scenarioTemplateVersion: 1, whatChoices, whyChoices, correctWhatChoiceId: whatChoices[0]!.id, correctWhyChoiceId: whyChoices[0]!.id }
  return Object.freeze({ ...identity, fingerprint: `final-theory-blueprint-v2:${digest(identity)}`, immutable: true })
}

export function createS01FinalTheoryBlueprintV2(): FinalTheoryBlueprintV2 {
  return createFinalTheoryBlueprintV2('S01', Object.freeze([
    choice('S01.WHAT.UNAUTHORIZED_ENVELOPE_OPENING', 'WHAT', 'È stata aperta la busta riservata prima del momento autorizzato.', 'OPEN_RESERVED_ENVELOPE_BEFORE_AUTHORIZED_MOMENT', true),
    choice('S01.WHAT.AUTHORIZED_BRIEFING_REVIEW', 'WHAT', 'È stata consultata una scheda BBL durante il briefing autorizzato.', 'REVIEW_AUTHORIZED_BRIEFING_CARD'),
    choice('S01.WHAT.DISCUSSION_ORDER_CHANGED', 'WHAT', 'È stato modificato l’ordine della discussione del Round 1.', 'CHANGE_DISCUSSION_ORDER'),
    choice('S01.WHAT.ENVELOPE_REMAINED_CLOSED', 'WHAT', 'La busta è rimasta chiusa fino al momento previsto.', 'KEEP_ENVELOPE_CLOSED'),
  ]), Object.freeze([
    choice('S01.WHY.INFORMATION_ADVANTAGE', 'WHY', 'Ottenere e conservare un vantaggio informativo per il Round 1.', 'GAIN_INFORMATION_ADVANTAGE', true),
    choice('S01.WHY.PROTECT_ANOTHER_PLAYER', 'WHY', 'Proteggere un altro partecipante durante la discussione.', 'PROTECT_ANOTHER_PLAYER'),
    choice('S01.WHY.FOLLOW_AUTHORIZED_SEQUENCE', 'WHY', 'Rispettare la sequenza autorizzata della serata.', 'FOLLOW_AUTHORIZED_SEQUENCE'),
    choice('S01.WHY.AVOID_DELAY', 'WHY', 'Evitare un ritardo nell’avvio della partita.', 'AVOID_START_DELAY'),
  ]))
}

export function createTest02FinalTheoryBlueprintV2(): FinalTheoryBlueprintV2 {
  return createFinalTheoryBlueprintV2('S02', Object.freeze([
    choice('S02.WHAT.BLACK_ENVELOPE_OPENED', 'WHAT', 'La busta nera è stata aperta e richiusa prima del dolce.', 'OPEN_BLACK_ENVELOPE_BEFORE_DESSERT', true),
    choice('S02.WHAT.DAVIDE_TAPE', 'WHAT', 'Il nastro è stato usato per riparare un foglio al tavolo.', 'REPAIR_PUBLIC_SHEET'),
    choice('S02.WHAT.NO_ACCESS', 'WHAT', 'La busta non è stata aperta prima del dolce.', 'NO_EARLY_ACCESS'),
    choice('S02.WHAT.UNKNOWN_EVENT', 'WHAT', 'È accaduto un evento non collegato alla busta.', 'UNRELATED_EVENT'),
  ]), Object.freeze([
    choice('S02.WHY_PROTECT_SURPRISE', 'WHY', 'Proteggere la sorpresa e rispettare la richiesta dell’organizzatore.', 'PROTECT_SURPRISE', true),
    choice('S02.WHY_CURIOSITY', 'WHY', 'Leggere per semplice curiosità.', 'CURIOSITY'),
    choice('S02.WHY_HELP_DAVIDE', 'WHY', 'Aiutare Davide a riparare il materiale.', 'HELP_DAVIDE'),
    choice('S02.WHY_NO_MOTIVE', 'WHY', 'Non c’era alcun motivo collegato alla busta.', 'NO_MOTIVE'),
  ]))
}

export function validateFinalTheoryBlueprintV2(blueprint: FinalTheoryBlueprintV2): readonly string[] {
  const errors: string[] = []
  if (blueprint?.contractVersion !== FINAL_THEORY_BLUEPRINT_V2) errors.push('INVALID_CONTRACT_VERSION')
  if (!blueprint?.scenarioTemplateId || blueprint?.scenarioTemplateVersion !== 1) errors.push('SCENARIO_MISMATCH')
  if (!Array.isArray(blueprint?.whatChoices) || blueprint.whatChoices.length < 3) errors.push('WHAT_CHOICES_INVALID')
  if (!Array.isArray(blueprint?.whyChoices) || blueprint.whyChoices.length < 3) errors.push('WHY_CHOICES_INVALID')
  const choices = [...(blueprint?.whatChoices ?? []), ...(blueprint?.whyChoices ?? [])]
  if (new Set(choices.map((item) => item.id)).size !== choices.length || choices.some((item) => !item.id || !item.label || !item.semanticMeaning)) errors.push('CHOICE_IDENTITY_INVALID')
  if (!choices.some((item) => item.id === blueprint?.correctWhatChoiceId && item.dimension === 'WHAT' && item.canonicalAnswer)) errors.push('WHAT_ANSWER_INVALID')
  if (!choices.some((item) => item.id === blueprint?.correctWhyChoiceId && item.dimension === 'WHY' && item.canonicalAnswer)) errors.push('WHY_ANSWER_INVALID')
  if (blueprint?.immutable !== true || !blueprint?.fingerprint) errors.push('IMMUTABILITY_INVALID')
  return Object.freeze(errors)
}

export function evaluateFinalTheoryV2(theory: Pick<FinalTheoryV2, 'whoPlayerId' | 'whatChoiceId' | 'whyChoiceId'>, liarPlayerId: string, blueprint: FinalTheoryBlueprintV2): FinalTheoryEvaluation {
  const whoCorrect = theory.whoPlayerId === liarPlayerId
  const whatCorrect = theory.whatChoiceId === blueprint.correctWhatChoiceId
  const whyCorrect = theory.whyChoiceId === blueprint.correctWhyChoiceId
  return Object.freeze({ whoCorrect, whatCorrect, whyCorrect, dimensionsCorrect: [whoCorrect, whatCorrect, whyCorrect].filter(Boolean).length as 0 | 1 | 2 | 3 })
}
