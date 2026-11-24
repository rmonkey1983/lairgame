# Milestone 1.0B — Scoring Integration Report

Data: 2026-10-31  
Branch: `feature/table-scoring-v1`  
Repository: `/Users/monkeyp_h/Desktop/liar-system`

## Esito sintetico

**NO-GO per consolidamento o commit.** È stato implementato un primo contratto additivo e il frontend compila, ma la migrazione corretta non ha ancora completato una seconda validazione runtime da zero. Inoltre la sezione UI Control Room/Player non è ancora collegata al rendering esistente.

## Modifiche

- `src/domain/player/player.final-scoring.ts`: adapter Player per risposta finale, retry e lettura della classifica post-Reveal.
- `src/domain/session/staff.game.read.ts`: tipi e adapter Staff per pubblicazione e lettura dei risultati.
- `supabase/migrations/20261031154032_scoring_final_answers_and_publication.sql`: contratto additivo.
- Nessuna migrazione precedente è stata modificata.

La Milestone 1.0A (`table-scoring.ts` e test) resta il motore puro di riferimento. La migrazione contiene una proiezione SQL server-side necessaria per calcolare e congelare il risultato nel database; la parità completa automatica con il modulo TypeScript è ancora da aggiungere.

## Contratto implementato

Tabelle nuove:

- `game_final_scoring_answers`: risposta corrente per giocatore, con Bugiardo scelto, `central_lie_id`, fino a due `evidence_ids`, confidence e revisione.
- `game_final_scoring_answer_history`: storico append-only delle revisioni.
- `game_table_scoring_results`: risultato congelato per tavolo, con score, componenti 70/20/10, eleggibilità e classifica.

RPC nuove:

- `submit_final_scoring_answer`
- `load_my_final_scoring_answer`
- `publish_table_scoring`
- `load_my_table_scoring_results`
- `load_staff_table_scoring_results`

Controlli previsti: autenticazione anonima Player, lock della riga `games`, validazione contro il package canonico, retry identico senza nuova revisione, blocco dopo `final_vote_locked_at`, pubblicazione solo in `reveal` con truth locked, RLS deny-by-default e `SECURITY DEFINER` con `search_path=''`.

Le evidenze valide sono ricavate da `evidence_catalog.entries` con `decisive=true`; non sono stati inventati fatti o identificativi TEST02. Bugiardo e Complice sono esclusi; Capro Espiatorio è incluso come investigatore eleggibile; un tavolo senza eleggibili è non competitivo.

## Verifiche eseguite

| Verifica | Risultato |
|---|---|
| Docker daemon | Disponibile inizialmente (`29.9.2`); durante il reset finale ha avuto una fase non responsiva |
| Supabase locale isolato | Avviato sul clone `/Users/monkeyp_h/liar-system-scoring-runtime-qa-20261031-160000`, porte dedicate |
| Migrazioni da zero | Applicate nel primo bootstrap fino alla nuova migrazione; 75 migrazioni presenti nel worktree (74 baseline + 1 nuova) |
| SQL lint iniziale | Ha rilevato 2 errori nella nuova migrazione; corretti nel repository e nel clone |
| SQL lint dopo correzione | NON VERIFICATO: il reset del clone per rieseguire da zero si è bloccato in `Initialising schema...` |
| pgTAP esistente | 50 file, 928 test rilevati; suite non completamente PASS |
| Vitest scoring | 1 file, 12 test PASS |
| Vitest completo | Interrotto dopo blocco prolungato senza riepilogo; non dichiarato PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS; warning esistente sul chunk >500 kB |
| DB remoto/prod | Non usato |

## Difetti e risultati riproducibili

La prima esecuzione `supabase db lint --local` ha riportato:

1. `INSERT has more target columns than expressions` in `submit_final_scoring_answer_impl`: mancava `v_revision` nell’INSERT. Corretto.
2. `column reference "table_number" is ambiguous` in `publish_table_scoring_impl`: conflitto fra variabile OUT e CTE. Corretto qualificando `ranked.table_number` e le colonne correlate.

Queste correzioni sono presenti, ma il lint finale non è stato rieseguito con successo.

Le suite preesistenti TEST02 hanno riprodotto fallimenti già indipendenti dal nuovo scoring:

- `test02_pressure_evidence_test.sql`: `SCENARIO_NOT_READY`, piano 26 test ma 0 eseguiti.
- `test02_reusable_authority_reset_test.sql`: 32 fallimenti su 44, inclusi `GAME_NOT_COMPLETABLE` e `SCENARIO_NOT_READY`.

Non sono stati attribuiti alla nuova migrazione.

## Sicurezza e concorrenza

Implementati a livello contrattuale: lock transazionale del game per submit/publish, storico append-only, idempotenza del retry identico, impossibilità di leggere direttamente le tabelle tramite RLS, output Player privo di ruoli e soluzioni.

**NON VERIFICATI runtime:** due submit concorrenti reali, publish concorrente, RLS con JWT Player/Staff distinti, blocco pre-Reveal, immutabilità dopo publish, confronto numerico TypeScript/SQL e isolamento 5 tavoli/30 giocatori.

## Integrazione UI

Gli adapter sono disponibili, ma non è stata aggiunta una sezione visibile in `AdminGamePage` né un selettore UI per le evidenze nel flusso Player. Pertanto l’integrazione end-to-end Final Vote → Reveal → Control Room è **PARZIALE**, non completa.

## Rischi residui

- La formula SQL deve essere verificata contro tutti i casi del motore TypeScript, inclusi pari merito e tavolo senza eleggibili.
- La definizione canonica “decisive” consente più di due identificativi; il contratto limita la risposta a due, ma serve un test esplicito di equivalenza con il motore.
- La pubblicazione Staff è persistita in modo congelato, ma manca ancora il comando UI e la verifica di autorizzazione in test pgTAP dedicato.
- Le fixture TEST02 attuali non consentono di validare il percorso completo di Reveal/reset nella suite esistente.

## Prossimo ordine sicuro

1. Ripristinare un clone locale pulito e verificare nuovamente `supabase db lint --local` dopo le ultime correzioni.
2. Aggiungere una suite pgTAP dedicata al nuovo contratto con fixture sintetica non TEST02.
3. Aggiungere test di retry/concorrenza e RLS Player/Staff.
4. Collegare selezione evidenze e confidence al flusso Final Vote esistente.
5. Collegare la sezione Control Room e la classifica Player-safe dopo Reveal.
6. Ripetere suite pgTAP, Vitest, lint e build, poi rivalutare il GO.

**Valutazione finale: NO-GO.** Nessun commit, push, deploy o modifica a database remoto eseguiti.
