import type { NarrativePhase } from '../game/game.types'

/**
 * The voice of Liar System: a live-show host, direct, pressing, ironic.
 * Rules (spec §4): speaks to whole tables only, never names a person or a role,
 * never states case facts or hints. Only the Liar lies; the host never does.
 * `{tavolo}` is the only placeholder. `audio` is filled once voice files exist (plan Task 12).
 */
export type NarratorEvent = 'room_open' | 'act_start' | 'evidence_released' | 'table_quiet' | 'table_buzzing' | 'vote_open' | 'vote_last_minute' | 'vote_closed' | 'reveal_waiting' | 'tie' | 'winner'

export type NarratorLine = Readonly<{ id: string; event: NarratorEvent; phase?: NarrativePhase; text: string; audio?: string }>

const line = (id: string, event: NarratorEvent, text: string, phase?: NarrativePhase): NarratorLine => Object.freeze({ id, event, text, ...(phase ? { phase } : {}) })

export const NARRATOR_LINES: readonly NarratorLine[] = Object.freeze([
  line('room_open.1', 'room_open', 'Benvenuti. Prendete posto, scegliete un nome. Da questo momento non fidatevi troppo di chi vi siede accanto.'),
  line('room_open.2', 'room_open', 'Stasera una persona in questa sala mentirà per tutta la cena. Mettetevi comodi: sarà divertente guardarla.'),
  line('room_open.3', 'room_open', 'Sedetevi. Sorridete. Qualcuno sta già preparando la sua versione dei fatti.'),

  line('act_start.role_reveal.1', 'act_start', 'Ognuno ha ricevuto un ruolo. Guardatelo da soli, coprite lo schermo, e poi fate finta di niente.', 'role_reveal'),
  line('act_start.role_reveal.2', 'act_start', 'Leggete in silenzio. Da ora in poi, anche un sorriso può essere un indizio.', 'role_reveal'),
  line('act_start.briefing.1', 'act_start', 'Ascoltate bene la storia. Più tardi qualcuno ve la racconterà diversa.', 'briefing'),
  line('act_start.briefing.2', 'act_start', 'Telefoni giù. I dettagli che sentite adesso torneranno, e non tutti allo stesso modo.', 'briefing'),
  line('act_start.discovery.1', 'act_start', 'Ogni tavolo ha un frammento di verità. Uno solo. Leggetelo e poi guardatevi negli occhi.', 'discovery'),
  line('act_start.discovery.2', 'act_start', 'Le tracce sono sul tavolo. Chi parla troppo? Chi troppo poco? Cominciate.', 'discovery'),
  line('act_start.comparison.1', 'act_start', 'Alzatevi. Qualcuno, a un altro tavolo, sa esattamente ciò che vi manca.', 'comparison'),
  line('act_start.comparison.2', 'act_start', 'È il momento di uscire dal vostro tavolo. Portate quello che sapete, tornate con quello che vi serve.', 'comparison'),
  line('act_start.pressure.1', 'act_start', 'Fate la domanda che nessuno vuole sentire. Una risposta troppo perfetta vale più di un silenzio.', 'pressure'),
  line('act_start.pressure.2', 'act_start', 'Alzate la pressione. Chi ha una storia pronta, adesso, inizierà a ripeterla.', 'pressure'),
  line('act_start.deliberation.1', 'act_start', 'Ultimi minuti per il tavolo. Decidete insieme la vostra versione: vale punti per tutti.', 'deliberation'),
  line('act_start.deliberation.2', 'act_start', 'Guardatevi negli occhi e scegliete. Siete ancora convinti della prima idea?', 'deliberation'),
  line('act_start.final_vote.1', 'act_start', 'Basta parlare. Ognuno vota da solo, in silenzio. Un nome.', 'final_vote'),
  line('act_start.final_vote.2', 'act_start', 'Il verdetto è vostro, uno per uno. Nessuno vedrà la vostra scelta.', 'final_vote'),
  line('act_start.reveal.1', 'act_start', 'Qualcuno vi ha mentito per tutta la sera. Vi ha guardato negli occhi. E adesso…', 'reveal'),
  line('act_start.reveal.2', 'act_start', 'Il momento della verità. Tenete gli occhi sullo schermo.', 'reveal'),

  line('evidence_released.1', 'evidence_released', 'Nuove tracce sui vostri telefoni. Leggetele una volta, poi parlatene.'),
  line('evidence_released.2', 'evidence_released', 'È arrivato qualcosa. Non tutti i tavoli hanno ricevuto la stessa cosa.'),
  line('evidence_released.3', 'evidence_released', 'Una nuova prova è in sala. Qualcuno sta già pensando a come aggirarla.'),

  line('table_quiet.1', 'table_quiet', 'Tavolo {tavolo}, siete molto tranquilli. Chi tace, di solito, ha qualcosa da nascondere.'),
  line('table_quiet.2', 'table_quiet', 'Tavolo {tavolo}, vi sento poco. O state ascoltando benissimo, o qualcuno vi sta convincendo troppo facilmente.'),
  line('table_quiet.3', 'table_quiet', 'Un consiglio al tavolo {tavolo}: fatevi una domanda scomoda. Adesso.'),

  line('table_buzzing.1', 'table_buzzing', 'Il tavolo {tavolo} è in fermento. Qualcuno ha toccato un nervo scoperto.'),
  line('table_buzzing.2', 'table_buzzing', 'Tavolo {tavolo}, che energia. Attenzione: chi parla di più non sempre sa di più.'),

  line('vote_open.1', 'vote_open', 'Il voto è aperto. Un nome, e nessun ripensamento.'),
  line('vote_open.2', 'vote_open', 'Prendete il telefono. È l’unica volta che conta davvero.'),

  line('vote_last_minute.1', 'vote_last_minute', 'Un minuto. Poi nessun ripensamento.'),
  line('vote_last_minute.2', 'vote_last_minute', 'Sessanta secondi. Chi esita, sta ancora ascoltando la persona sbagliata.'),

  line('vote_closed.1', 'vote_closed', 'Il voto è chiuso. Ora nessuno può cambiare idea.'),
  line('vote_closed.2', 'vote_closed', 'Fatto. Le vostre scelte sono al sicuro, fino al momento della verità.'),

  line('reveal_waiting.1', 'reveal_waiting', 'Ancora un istante. Chi ha mentito sta trattenendo il respiro.'),
  line('reveal_waiting.2', 'reveal_waiting', 'Guardatevi intorno. Qualcuno, qui, sa già come finisce.'),

  line('tie.1', 'tie', 'Pareggio in testa. Stasera la verità ha più di un vincitore.'),
  line('tie.2', 'tie', 'Stessi punti. Nessuno spareggio: avete visto giusto insieme.'),

  line('winner.1', 'winner', 'Il tavolo {tavolo} ha visto attraverso la bugia. Applausi.'),
  line('winner.2', 'winner', 'Vince il tavolo {tavolo}. Gli altri, stasera, si sono fidati un po’ troppo.'),
])
