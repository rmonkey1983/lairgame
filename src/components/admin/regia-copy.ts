/** Plain Italian for the Regia: counts agree in number and no internal wording reaches the MC. */
export function playersPreview(names: readonly string[], shown = 2): string {
  if (names.length === 0) return 'Nessuno'
  const head = names.slice(0, shown).join(', ')
  const rest = names.length - shown
  if (rest <= 0) return head
  return `${head} e ${rest === 1 ? 'un altro' : `altri ${rest}`}`
}

export function attemptsLabel(count: number): string {
  return `${count} ${count === 1 ? 'tentativo' : 'tentativi'}`
}

export function evidenceReleasedNotice(deliveredCount: number, playerCount?: number): string {
  if (deliveredCount === 0) return 'Nessun indizio nuovo da inviare in questa fase.'
  const sent = deliveredCount === 1 ? 'Indizio inviato a 1 giocatore' : `Indizi inviati a ${deliveredCount} giocatori`
  // Clues go to some Players per table: say so, so the MC knows the others listen at the table.
  if (playerCount && playerCount > deliveredCount) return `${sent} su ${playerCount}. Gli altri li ascoltano al tavolo.`
  return `${sent}.`
}

export function revealNextStep(rankingPublished: boolean): [string, string] {
  return rankingPublished
    ? ['Chiudi la serata', 'Classifica pubblicata. Quando la sala ha finito, archivia la partita da Zona critica.']
    : ['Svela il Bugiardo, poi pubblica la classifica', '']
}
