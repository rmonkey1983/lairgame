# UX Specification

## Player Terminal

Mobile-first 360–430px. Flusso: QR → `/play/:gameCode` → join → waiting → role/briefing → directive/mission → clue → waiting → final vote → reveal. Una decisione primaria per schermata; testo leggibile in pochi secondi; CTA chiara; telefono si chiude dopo missione. Niente dashboard, timeline completa, chat, statistiche inutili o gaming infantile.

## Control Room

Desktop-first, orientata a operazioni live: login, game selector obbligatorio, preflight, roster, lifecycle, phase, master clock, ruoli, mission, clue, turnout/vote monitor, reveal, timeline, log, Realtime health, alert, danger zone. Mostrare sempre game corrente, stato, ultima sincronizzazione e azione primaria. Azioni distruttive richiedono conferma chiara.

## Accessibilità e failure states

Keyboard flow, focus visibile, label semantiche, contrasto, target touch adeguati, messaggi non basati solo sul colore, reduced motion. Distinguere loading, stale, offline, errore, conflict e completed. Non mostrare dettagli segreti in errori, toast o notifiche.

## Routes

Target: `/admin/login`, `/admin/games`, `/admin/games/:gameCode`, `/play/:gameCode`. Routing finale, guard e recovery contract da validare in Milestone 1.

## Linguaggio visivo

Locandina: nero, carta, un solo rosso; spigoli vivi; Rakkas per i titoli, Archivo per il testo (font locali). Ciò che il gioco comunica (frammenti, indizi, ruolo) è stampato su carta. La carta ruolo è identica per tutti i ruoli, così il colore non rivela nulla.

Da evitare: etichetta sopra ogni titolo, parola colorata nel titolo, puntini «·» e frecce nel testo, scatole grigie tutte uguali, texture finte.

## Movimento

Un solo segno: il naso del Bugiardo (`Liar.tsx`, sagoma del logo). Cresce con gli atti, spunta a chi viene accusato, taglia il sipario, esplode nella rivelazione. GSAP per le sequenze (`lib/motion.ts`), CSS per le risposte al tocco; solo `transform`/`opacity`, salvo tagli brevi. Con movimento ridotto si mostra subito lo stato finale.

## Momenti

- Sipario a ogni cambio di fase (`game.acts.ts`: numero, nome, frase, copione, minuti consigliati).
- Ruolo coperto; si scopre con un tocco, si ricopre dopo 20 secondi o quando la pagina va in secondo piano. Conferma possibile solo dopo averlo visto.
- «Chiudi e parla»: schermo nero, si riapre al tocco, al nuovo indizio o alla nuova fase.
- Voto, poi ricostruzione (parte dal nome votato). Rivelazione dietro un gesto esplicito.

## Regia

Sei aree: Conduzione, Tavoli, Giocatori, Liar Brain, Dopo serata, Zona critica. `/stage`: schermo sala, senza dati segreti finché la Regia non svela il Bugiardo. `/cards`: QR stampabili per tavolo (`/play/:code?t=N`).
