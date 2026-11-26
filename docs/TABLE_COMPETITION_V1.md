# Table competition V1

**Decisione del 26/11/2026:** il punteggio dei tavoli segue il modello del Game Design V1.0 (§6.3). Sostituisce `table-scoring-v1` (report Milestone 1.0A), dove menzogna centrale e prove erano risposte individuali poi mediate.

Migrazione: `supabase/migrations/20261126120000_table_competition_v1.sql`. Test: `supabase/tests/database/table_competition_v1_test.sql`, `src/domain/game/table-scoring.test.ts`.

## Formula

`TABLE_SCORE = ACCURACY + THEORY + EVIDENCE` (massimo 100), calcolata una sola volta da `publish_table_scoring` dopo la chiusura del voto, in fase `reveal`.

| Componente | Punti | Fonte |
|---|---|---|
| ACCURACY | 70 × voti corretti / Investigatori eleggibili del tavolo | Voto finale individuale |
| THEORY | 20 se la menzogna centrale è quella canonica | Table Theory #2 del tavolo |
| EVIDENCE | 5 per ogni prova decisiva distinta citata, massimo 2 | Table Theory #2 del tavolo |

- **Eleggibili:** Investigatori e Capro Espiatorio del tavolo. Bugiardo e Complice votano come tutti, ma i loro voti non contano.
- **Voto mancante:** conta zero e non riduce il denominatore.
- **Table Theory #2 mancante:** THEORY ed EVIDENCE valgono zero.
- **Pareggio:** stesso rango (1, 1, 3). Nessuno spareggio su velocità, confidenza o posizione.
- **Snapshot:** `game_table_scoring_results.scoring_version = 'table-competition-v1'`; una seconda chiamata restituisce lo stesso snapshot.

## Table Theory #2

- Una risposta per tavolo: qualunque membro può inviarla. Ogni invio crea una nuova revisione e conta l'ultima.
- Contiene sospettato, confidenza, motivazione, **menzogna centrale** (obbligatoria) e **fino a due prove**.
- Una prova si può citare solo se è nel catalogo pubblicato **ed è arrivata ad almeno un giocatore del tavolo**. Le prove ricevute solo a voce da un altro tavolo non sono citabili finché non esiste un protocollo registrato (Game Design §6.4).
- È aperta nelle fasi `deliberation` e `final_vote` e si congela quando il voto si chiude (`final_vote_locked_at`).
- La Table Theory #1 resta solo sospettato, confidenza e motivazione; il database rifiuta menzogna e prove su questo checkpoint.

## Voto finale individuale

- Contiene solo sospettato e confidenza; la confidenza non cambia i punti.
- Il giocatore lo esprime una volta sola nel pannello del voto finale. L'app registra la stessa scelta come risposta di punteggio, e la riallinea se il giocatore cambia voto prima della chiusura.
- L'autovoto è rifiutato anche lato server (`SELF_VOTE_NOT_ALLOWED`).
- I candidati mostrano alias e tavolo.

## Rischi aperti da misurare nei playtest

- Il tavolo con Bugiardo e Complice ha meno votanti eleggibili e i ruoli speciali possono influenzare la sua Table Theory #2 (Game Design §6.3, G-07).
- Un giocatore escluso dalla Regia (`game_player_exclusions`) senza voto esce dal denominatore. Il Game Design chiede invece di non ridurre il denominatore dopo il role lock: comportamento ereditato, da decidere.
