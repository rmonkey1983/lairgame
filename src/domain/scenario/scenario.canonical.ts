import type { ScenarioFact, ScenarioTemplate } from './scenario.types'

const staticSource = Object.freeze({ type: 'STATIC_SCENARIO' as const, templateId: 'S01', templateVersion: 1 })
function freezeFact(value: ScenarioFact): ScenarioFact {
  const freezeNested = (item: unknown): unknown => {
    if (item && typeof item === 'object' && !Object.isFrozen(item)) {
      Object.values(item).forEach(freezeNested)
      Object.freeze(item)
    }
    return item
  }
  return freezeNested(value) as ScenarioFact
}

const s01Facts: readonly ScenarioFact[] = Object.freeze([
  freezeFact({ factId: 'F01_RESERVED_ENVELOPE_EXISTS', kind: 'WORLD_STATE', semanticKey: 'BBL.RESERVED_ENVELOPE.EXISTS', value: { type: 'ASSERTION', value: true }, source: staticSource, visibility: 'INVESTIGATION', statement: 'Una busta BBL riservata esiste prima della partita.' }),
  freezeFact({ factId: 'F02_ENVELOPE_MUST_REMAIN_CLOSED', kind: 'RULE', semanticKey: 'BBL.RESERVED_ENVELOPE.AUTHORIZED_MOMENT', value: { type: 'ASSERTION', value: true }, source: staticSource, visibility: 'INVESTIGATION', statement: 'La busta deve restare chiusa fino al momento autorizzato.' }),
  freezeFact({ factId: 'F03_LIAR_OPENS_EARLY', kind: 'ACTION', semanticKey: 'BBL.RESERVED_ENVELOPE.OPEN', value: { type: 'ACTION', actorRole: 'LIAR', action: 'OPEN', material: 'BBL_RESERVED_ENVELOPE', timing: 'BEFORE_AUTHORIZED_MOMENT', authorization: 'UNAUTHORIZED' }, source: { type: 'ROLE_BOUND_EVENT', role: 'LIAR', actionId: 'OPEN_RESERVED_ENVELOPE' }, visibility: 'INVESTIGATION', statement: 'Il LIAR apre la busta prima del momento autorizzato.' }),
  freezeFact({ factId: 'F04_LIAR_READS_CONTENT', kind: 'ACTION', semanticKey: 'BBL.RESERVED_ENVELOPE.READ', value: { type: 'ACTION', actorRole: 'LIAR', action: 'READ', material: 'BBL_RESERVED_ENVELOPE_CONTENTS', timing: 'BEFORE_AUTHORIZED_MOMENT', authorization: 'UNAUTHORIZED' }, source: { type: 'ROLE_BOUND_EVENT', role: 'LIAR', actionId: 'READ_RESERVED_ENVELOPE' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F05_EARLY_GAME_INFORMATION_DEFINED', kind: 'INFORMATION', semanticKey: 'GAME.INFORMATION_ADVANTAGE', value: { type: 'INFORMATION_ADVANTAGE', advantageType: 'DISCUSSION_ORDER_HINT', reference: 'ROUND_1_OPENING', gameEffect: 'Consente di preparare in anticipo il primo contributo alla discussione.' }, source: staticSource, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F06_LIAR_OBTAINS_ADVANTAGE', kind: 'ACTION', semanticKey: 'GAME.INFORMATION_ADVANTAGE.OBTAINED', value: { type: 'ACTION', actorRole: 'LIAR', action: 'OBTAIN_INFORMATION', material: 'BBL_RESERVED_ENVELOPE_CONTENTS', timing: 'BEFORE_PUBLIC_RELEASE', authorization: 'UNAUTHORIZED' }, source: { type: 'ROLE_BOUND_EVENT', role: 'LIAR', actionId: 'OBTAIN_EARLY_INFORMATION' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F07_ENVELOPE_RETURNED', kind: 'ACTION', semanticKey: 'BBL.RESERVED_ENVELOPE.RETURN', value: { type: 'ACTION', actorRole: 'LIAR', action: 'RETURN_TO_EXPECTED_STATE', material: 'BBL_RESERVED_ENVELOPE', timing: 'AFTER_ACCESS', authorization: 'UNAUTHORIZED' }, source: { type: 'ROLE_BOUND_EVENT', role: 'LIAR', actionId: 'RETURN_RESERVED_ENVELOPE' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', kind: 'ACTION', semanticKey: 'BBL.SEPARATE_MATERIAL.INTERACTION', value: { type: 'ACTION', actorRole: 'SCAPEGOAT', action: 'RECEIVE_AND_REVIEW', material: 'BBL_AUTHORIZED_BRIEFING_CARD', timing: 'AUTHORIZED_GAME_WINDOW', authorization: 'AUTHORIZED' }, source: { type: 'AUTHORIZED_GAME_CIRCUMSTANCE', circumstanceId: 'S01_SCAPEGOAT_BRIEFING', role: 'SCAPEGOAT', actionId: 'RECEIVE_AUTHORIZED_BRIEFING' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', kind: 'DISTINCTION', semanticKey: 'S01.SCAPEGOAT.NOT_UNAUTHORIZED_OPENING', value: { type: 'ASSERTION', value: true }, source: staticSource, visibility: 'INVESTIGATION', statement: 'L’interazione autorizzata dello SCAPEGOAT non è l’apertura non autorizzata della busta.' }),
  freezeFact({ factId: 'F10_ACCESS_IS_DISTINGUISHABLE', kind: 'DISTINCTION', semanticKey: 'S01.ACCESS.AUTHORITY_DISTINCTION', value: { type: 'ACCESS_DISTINCTION', unauthorizedFactId: 'F03_LIAR_OPENS_EARLY', authorizedFactId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', distinguishingDimensions: ['ACTOR', 'MATERIAL', 'AUTHORIZATION'] }, source: { type: 'SYSTEM_CONFIRMED_EVENT', eventType: 'S01_MATERIAL_ACCESS_COMPARISON', confirmationRule: 'COMPARE_ACTOR_MATERIAL_AUTHORIZATION' }, visibility: 'INVESTIGATION' }),
])

/** Canonical S01 facts and investigation target; facts are structured authority, not dialogue. */
export const S01_LA_BUSTA_APERTA: ScenarioTemplate = Object.freeze({
  scenarioTemplateId: 'S01',
  version: 1,
  title: 'La busta aperta',
  premise: 'Prima dell’inizio ufficiale è presente una busta sigillata e riservata.',
  truthDefinition: Object.freeze({
    facts: s01Facts,
    concealedActionFactId: 'F03_LIAR_OPENS_EARLY',
    actorRole: 'LIAR',
    gainedAdvantage: 'Un anticipo deterministico sull’ordine di apertura della discussione del Round 1.',
    reconstruction: Object.freeze({ type: 'SCENARIO_SECRET_RECONSTRUCTION' as const, what: Object.freeze({ fact: Object.freeze({ type: 'SCENARIO_FACT' as const, factId: 'F03_LIAR_OPENS_EARLY' }), event: 'OPEN_RESERVED_ENVELOPE' }), why: Object.freeze({ motiveType: 'GAINED_UNFAIR_INFORMATION' as const, explanation: 'Conservare il vantaggio informativo ottenuto prima del momento autorizzato.' }) }),
  }),
  hiddenSecret: Object.freeze({ type: 'UNAUTHORIZED_ACTION', action: 'OPENED_RESERVED_ENVELOPE', target: 'busta sigillata riservata' }),
  liarMotive: Object.freeze({ type: 'GAINED_UNFAIR_INFORMATION', concealedSecretType: 'UNAUTHORIZED_ACTION', reason: 'Conservare il vantaggio informativo ed evitare di essere identificato.' }),
  accompliceKnowledge: Object.freeze({ knowsLiarIdentity: true, knowsSecret: true, truthFactIds: Object.freeze(['F03_LIAR_OPENS_EARLY']) }),
  scapegoatCondition: Object.freeze({ circumstance: 'Riceve e consulta legittimamente una scheda BBL di briefing distinta dalla busta riservata.', isLegitimate: true, isInnocent: true, truthFactIds: Object.freeze(['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE']) }),
  investigatorObjective: 'Ricostruire chi ha agito, che cosa è stato nascosto e perché.',
  requiredRoles: Object.freeze(['LIAR', 'ACCOMPLICE', 'SCAPEGOAT', 'INVESTIGATOR'] as const),
  safetyClassification: 'GENERAL',
  tags: Object.freeze(['informazione', 'indagine']),
})

const s02StaticSource = Object.freeze({ type: 'STATIC_SCENARIO' as const, templateId: 'S02', templateVersion: 1 })
const s02Facts: readonly ScenarioFact[] = Object.freeze([
  freezeFact({ factId: 'F01_RESERVED_ENVELOPE_EXISTS', kind: 'WORLD_STATE', semanticKey: 'ACCLB.BLACK_ENVELOPE.EXISTS', value: { type: 'ASSERTION', value: true }, source: s02StaticSource, visibility: 'INVESTIGATION', statement: 'La busta nera era presente prima del dolce.' }),
  freezeFact({ factId: 'F02_ENVELOPE_NOT_VISIBLE_WINDOW', kind: 'RULE', semanticKey: 'ACCLB.BLACK_ENVELOPE.NOT_VISIBLE_WINDOW', value: { type: 'ASSERTION', value: true }, source: s02StaticSource, visibility: 'INVESTIGATION', statement: 'La busta non è stata visibile tra le 20:16 e le 20:21.' }),
  freezeFact({ factId: 'F03_LIAR_OPENS_EARLY', kind: 'ACTION', semanticKey: 'ACCLB.BLACK_ENVELOPE.OPEN', value: { type: 'ACTION', actorRole: 'LIAR', action: 'OPEN_AND_RESEAL', material: 'ACCLB_BLACK_ENVELOPE', timing: '20:16_TO_20:21', authorization: 'UNAUTHORIZED' }, source: { type: 'ROLE_BOUND_EVENT', role: 'LIAR', actionId: 'OPEN_BLACK_ENVELOPE' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F04_LIAR_PRIOR_ORGANIZER_CONTACT', kind: 'INFORMATION', semanticKey: 'ACCLB.ORGANIZER.PRIOR_CONTACT', value: { type: 'INFORMATION_ADVANTAGE', advantageType: 'SURPRISE_PROTECTION', reference: 'ORGANIZER_MESSAGE', gameEffect: 'Protects the planned surprise.' }, source: s02StaticSource, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F05_ORGANIZER_MESSAGE_EXISTS', kind: 'INFORMATION', semanticKey: 'ACCLB.ORGANIZER.MESSAGE_EXISTS', value: { type: 'ASSERTION', value: true }, source: s02StaticSource, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F06_LIAR_RECEIVES_INSTRUCTION', kind: 'ACTION', semanticKey: 'ACCLB.ORGANIZER.INSTRUCTION_RECEIVED', value: { type: 'ACTION', actorRole: 'LIAR', action: 'RECEIVE_INSTRUCTION', material: 'ORGANIZER_MESSAGE', timing: 'BEFORE_DINNER', authorization: 'AUTHORIZED' }, source: { type: 'ROLE_BOUND_EVENT', role: 'LIAR', actionId: 'RECEIVE_ORGANIZER_MESSAGE' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F07_ENVELOPE_RESEALED', kind: 'ACTION', semanticKey: 'ACCLB.BLACK_ENVELOPE.RESEALED', value: { type: 'ACTION', actorRole: 'LIAR', action: 'RESEAL', material: 'ACCLB_BLACK_ENVELOPE', timing: 'AFTER_ACCESS', authorization: 'UNAUTHORIZED' }, source: { type: 'ROLE_BOUND_EVENT', role: 'LIAR', actionId: 'RESEAL_BLACK_ENVELOPE' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', kind: 'ACTION', semanticKey: 'ACCLB.TAPE.PUBLIC_REPAIR', value: { type: 'ACTION', actorRole: 'SCAPEGOAT', action: 'REPAIR', material: 'MENU_SHEET', timing: '20:11_PUBLIC', authorization: 'AUTHORIZED' }, source: { type: 'AUTHORIZED_GAME_CIRCUMSTANCE', circumstanceId: 'S02_PUBLIC_MENU_REPAIR', role: 'SCAPEGOAT', actionId: 'REPAIR_MENU_SHEET' }, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', kind: 'DISTINCTION', semanticKey: 'S02.SCAPEGOAT.PUBLIC_REPAIR', value: { type: 'ASSERTION', value: true }, source: s02StaticSource, visibility: 'INVESTIGATION' }),
  freezeFact({ factId: 'F10_ACCESS_IS_DISTINGUISHABLE', kind: 'DISTINCTION', semanticKey: 'S02.ACCESS.AUTHORITY_DISTINCTION', value: { type: 'ACCESS_DISTINCTION', unauthorizedFactId: 'F03_LIAR_OPENS_EARLY', authorizedFactId: 'F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', distinguishingDimensions: ['ACTOR', 'MATERIAL', 'AUTHORIZATION'] }, source: { type: 'SYSTEM_CONFIRMED_EVENT', eventType: 'S02_ACCESS_COMPARISON', confirmationRule: 'COMPARE_ACTOR_MATERIAL_AUTHORIZATION' }, visibility: 'INVESTIGATION' }),
])

export const S02_LA_BUSTA_NERA: ScenarioTemplate = Object.freeze({
  scenarioTemplateId: 'S02', version: 1, title: 'La busta nera', premise: 'Una busta nera sigillata non doveva essere aperta prima del dolce.',
  truthDefinition: Object.freeze({ facts: s02Facts, concealedActionFactId: 'F03_LIAR_OPENS_EARLY', actorRole: 'LIAR', gainedAdvantage: 'Proteggere la sorpresa seguendo una richiesta ricevuta prima della cena.', reconstruction: Object.freeze({ type: 'SCENARIO_SECRET_RECONSTRUCTION' as const, what: Object.freeze({ fact: Object.freeze({ type: 'SCENARIO_FACT' as const, factId: 'F03_LIAR_OPENS_EARLY' }), event: 'OPEN_AND_RESEAL_BLACK_ENVELOPE' }), why: Object.freeze({ motiveType: 'GAINED_UNFAIR_INFORMATION' as const, explanation: 'Proteggere la sorpresa e mantenere riservata la richiesta dell’organizzatore.' }) }) }),
  hiddenSecret: Object.freeze({ type: 'UNAUTHORIZED_ACTION', action: 'OPENED_AND_RESEALED_BLACK_ENVELOPE', target: 'busta nera sigillata' }),
  liarMotive: Object.freeze({ type: 'GAINED_UNFAIR_INFORMATION', concealedSecretType: 'UNAUTHORIZED_ACTION', reason: 'Proteggere la sorpresa e rispettare la richiesta dell’organizzatore.' }),
  accompliceKnowledge: Object.freeze({ knowsLiarIdentity: true, knowsSecret: false, truthFactIds: Object.freeze(['F04_LIAR_PRIOR_ORGANIZER_CONTACT']) }),
  scapegoatCondition: Object.freeze({ circumstance: 'Chiede del nastro alle 20:11 e ripara pubblicamente un menu o un foglio danneggiato.', isLegitimate: true, isInnocent: true, truthFactIds: Object.freeze(['F08_SCAPEGOAT_AUTHORIZED_MATERIAL_INTERACTION', 'F09_SCAPEGOAT_ACTION_IS_NOT_SECRET', 'F10_ACCESS_IS_DISTINGUISHABLE']) }),
  investigatorObjective: 'Ricostruire chi ha aperto la busta, che cosa è accaduto e quale motivo lo spiega.', requiredRoles: Object.freeze(['LIAR', 'ACCOMPLICE', 'SCAPEGOAT', 'INVESTIGATOR'] as const), playerCount: { min: 4, max: 30 }, tableCount: { min: 2, max: 5 }, safetyClassification: 'GENERAL', tags: Object.freeze(['informazione', 'dubbio', 'confronto']),
})
