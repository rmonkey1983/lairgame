import type { NarrativePhase } from './game.types'

export type GameAct = Readonly<{
  numeral: string
  name: string
  /** Shown to everyone, on the phone curtain and on the room screen. */
  line: string
  /** Suggested duration in minutes; a guide for the Regia, never enforced. */
  minutes: number
  /** What the MC says out loud. */
  script: string
  /** What the Regia keeps an eye on. */
  watch: string
}>

export const gameActOrder: readonly NarrativePhase[] = ['lobby', 'role_reveal', 'briefing', 'discovery', 'comparison', 'pressure', 'deliberation', 'final_vote', 'reveal']

export const gameActs: Record<NarrativePhase, GameAct> = {
  lobby: {
    numeral: '0', name: 'Prendete posto', line: 'La cena sta per iniziare.', minutes: 15,
    script: 'Benvenuti. Inquadrate il QR, scegliete un nome e sedetevi. Da questo momento, non fidatevi troppo di chi avete accanto.',
    watch: 'Tutti i posti occupati e tutti i profili compilati prima di avviare i ruoli.',
  },
  role_reveal: {
    numeral: 'I', name: 'La maschera', line: 'Ognuno ha un ruolo. Nessuno lo dica.', minutes: 5,
    script: 'Guardate il vostro ruolo da soli, coprendo lo schermo. Leggetelo, confermate e posate il telefono. Da ora, il silenzio è un indizio.',
    watch: 'Aspetta tutte le conferme. Chi non risponde si può segnare assente in Giocatori.',
  },
  briefing: {
    numeral: 'II', name: 'La storia', line: 'Ascoltate. I dettagli torneranno.', minutes: 5,
    script: 'Vi racconto cosa è successo. Ascoltate bene: qualcuno, stasera, vi racconterà una versione diversa.',
    watch: 'Leggi il briefing ad alta voce, con calma. Telefoni giù.',
  },
  discovery: {
    numeral: 'III', name: 'Le tracce', line: 'Ogni tavolo sa una cosa sola.', minutes: 15,
    script: 'Ogni tavolo ha un frammento della verità. Leggetelo, chiudete il telefono e parlatene. Chi parla troppo? Chi parla troppo poco?',
    watch: 'Rilascia i frammenti, poi passa tra i tavoli silenziosi.',
  },
  comparison: {
    numeral: 'IV', name: 'Il confronto', line: 'Alzatevi. Qualcuno sa ciò che vi manca.', minutes: 20,
    script: 'Alzatevi e raggiungete il tavolo indicato. Portate quello che sapete e tornate con quello che manca. Poi decidete insieme chi vi convince meno.',
    watch: 'Ogni tavolo deve registrare la sua prima teoria.',
  },
  pressure: {
    numeral: 'V', name: 'La pressione', line: 'Fate la domanda che nessuno vuole sentire.', minutes: 15,
    script: 'Scegliete una domanda scomoda e fatela guardando negli occhi. Una risposta troppo perfetta vale più di un silenzio.',
    watch: 'Tieni il ritmo alto. Spezza le discussioni a due.',
  },
  deliberation: {
    numeral: 'VI', name: 'Il dubbio', line: 'Guardatevi negli occhi.', minutes: 10,
    script: 'Ultimi minuti. Guardatevi negli occhi e ditevi chi sospettate, e perché. Siete ancora convinti della vostra prima teoria?',
    watch: 'Verifica la seconda teoria di ogni tavolo prima di aprire il voto.',
  },
  final_vote: {
    numeral: 'VII', name: 'Il verdetto', line: 'Un nome. Nessun ripensamento.', minutes: 10,
    script: 'Basta parlare. Ognuno vota da solo, in silenzio. Scegliete un nome e ricostruite la bugia.',
    watch: 'Attendi tutti i voti e tutte le ricostruzioni.',
  },
  reveal: {
    numeral: 'VIII', name: 'La verità', line: 'La verità lascia sempre tracce.', minutes: 15,
    script: 'Qualcuno, a questa cena, vi ha mentito per tutta la sera. Vi ha guardato negli occhi. E adesso… si alzi in piedi.',
    watch: 'Svela il Bugiardo sullo schermo sala, poi pubblica la classifica.',
  },
}

export function getGameAct(phase: string): GameAct {
  return gameActs[phase as NarrativePhase] ?? gameActs.lobby
}

export function getGameActProgress(phase: string): number {
  const index = gameActOrder.indexOf(phase as NarrativePhase)
  return index < 0 ? 0 : Math.round((index / (gameActOrder.length - 1)) * 100)
}
