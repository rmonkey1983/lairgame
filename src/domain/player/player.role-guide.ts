import type { PlayerFacingRole } from './player.state'

export type PlayerRoleGuide = Readonly<{ name: string; goal: string; moves: readonly string[] }>

// The Scapegoat is projected as investigator by the server: this copy must stay identical for both.
export const playerRoleGuides: Record<PlayerFacingRole, PlayerRoleGuide> = {
  liar: {
    name: 'Bugiardo',
    goal: 'Arriva al voto senza che facciano il tuo nome.',
    moves: ['Parla presto: chi tace attira sospetti.', 'Mescola una bugia a molte verità.', 'Fai domande. Chi chiede sembra innocente.'],
  },
  accomplice: {
    name: 'Complice',
    goal: 'Proteggi il Bugiardo senza farti notare.',
    moves: ['Sposta l’attenzione, non difenderlo apertamente.', 'Dai peso ai dubbi sugli altri.', 'Se vi accusano entrambi, allontanati.'],
  },
  investigator: {
    name: 'Investigatore',
    goal: 'Scopri chi mente e qual è la bugia.',
    moves: ['Confronta i dettagli, non le impressioni.', 'Fai la stessa domanda a due persone.', 'Diffida delle storie perfette.'],
  },
}
