import type { BrainDecisionType } from './brain.types'

/** Readable Italian for the Regia: the MC never reads internal codes. */
export const BRAIN_DECISION_LABELS: Record<BrainDecisionType, string> = {
  NO_ACTION: 'Nessun intervento necessario',
  LOW_ENGAGEMENT: 'Partecipazione bassa',
  HIGH_LIAR_EXPOSURE: 'Il Bugiardo è molto esposto',
  LOW_LIAR_EXPOSURE: 'Il Bugiardo è poco sospettato',
  THEORY_COLLAPSE: 'Le teorie stanno convergendo troppo',
  TRUST_OPPORTUNITY: 'Occasione per costruire fiducia',
  INACTIVE_PLAYER: 'Un giocatore è inattivo',
  TABLE_IMBALANCE: 'Tavoli sbilanciati',
}

export function brainDecisionLabel(type: BrainDecisionType): string {
  return BRAIN_DECISION_LABELS[type] ?? 'Segnale da verificare'
}

/** Brain table refs look like `table-3`; anything else needs the number from the roster. */
export function brainTableLabel(tableRef: string, tableNumber?: number): string {
  if (tableNumber !== undefined) return `Tavolo ${tableNumber}`
  const match = /^table-(\d+)$/.exec(tableRef)
  return match ? `Tavolo ${match[1]}` : 'Tavolo'
}
