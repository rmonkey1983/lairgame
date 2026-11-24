# Milestone 1.3A — Player Recovery

Data aggiornamento: 8 novembre 2026  
Branch: `feature/table-scoring-v1`  
Checkout: `/Users/monkeyp_h/Desktop/liar-system`

## Esito

Il contratto applicativo e SQL è stato implementato in modo additivo, ma la validazione runtime non può essere dichiarata completa: il bootstrap Supabase effimero si è bloccato prima dell’applicazione delle migrazioni e OrbStack è poi risultato non raggiungibile. Nessuna partita QA precedente, volume preesistente o database remoto è stato modificato.

Stato finale: **NO-GO per il collaudo runtime e per la release del recovery**.  
Il codice è pronto per una nuova prova effimera dopo il ripristino del runtime OrbStack.

## Protezione

Snapshot verificabili:

`/Users/monkeyp_h/Desktop/liar-system-snapshots/1.3a-pre-20261107-184734` (precedente)  
`/Users/monkeyp_h/Desktop/liar-system-snapshots/1.3a-recovery-pre-20261108-093636` (prima della verifica/estensione odierna)

Il secondo snapshot include HEAD, status, patch worktree, elenco untracked, copie dei file recovery e `SHA256SUMS`. Non sono stati eseguiti commit, push, merge, deploy, reset di partite o cancellazioni di volumi.

## Implementazione verificata il 8 novembre

La migration era già presente nel worktree ma non ancora validata su PostgreSQL. È stata estesa soltanto per registrare `created_by` (Staff attivo) nel ledger del challenge. Sono stati aggiunti mapping UI per stati di errore recovery già previsti e il pgTAP è passato da 12 assert strutturali a 24 assert, includendo il percorso comportamentale preparato per nuova identità, approvazione, preservazione tavolo/posto, perdita accesso del vecchio UID, replay e scadenza.

Il test comportamentale è preparato ma **NON ESEGUITO**: richiede un database PostgreSQL effimero con tutte le migration applicate.

## Contratto implementato

Il contratto preesistente TypeScript è stato preservato: stati `normal`, `reconnect`, `rebind_required`, `rebind_pending`, `recovered` e invarianti di identità logica, tavolo/posto, ruolo, audit e autorizzazione server.

Nuova migration: `supabase/migrations/20261107174748_player_recovery_v1.sql`.

Il flusso è:

1. Staff autenticato seleziona il Player già presente nella partita e crea un challenge casuale, valido 5 minuti.
2. Il challenge viene memorizzato solo come digest e mostrato una volta alla Regia; nome e tavolo non autorizzano da soli il recupero.
3. Il nuovo dispositivo crea una nuova Anonymous Auth session e presenta il challenge nella route Player `/play/:gameCode/recover`.
4. La richiesta viene legata atomicamente al nuovo `auth.uid()` e non può essere associata a un secondo dispositivo.
5. Staff approva esplicitamente. La RPC blocca la richiesta e il Player, verifica scadenza, identità precedente e assenza di duplicati, poi aggiorna solo `players.auth_user_id` in una transazione.
6. Dopo il trasferimento, l’account precedente non soddisfa più il vincolo server `players.auth_user_id = auth.uid()` e non può leggere il gioco trasferito. Nessun token viene trasferito.

Protections presenti: RLS deny-by-default sulla tabella ledger, RPC wrapper invoker, Staff membership attiva, lock `FOR UPDATE`, scadenza, single-use/binding, unique command/challenge, controllo concorrente e idempotenza dell’approvazione già completata.

## File aggiunti o modificati

- `supabase/migrations/20261107174748_player_recovery_v1.sql`
- `supabase/tests/database/player_recovery_v1_test.sql` — 24 assert di contratto, privilegi, trasferimento, replay, scadenza e lock (NON ESEGUITI runtime).
- `src/domain/player/player.recovery.ts` — contratto esistente preservato + richiesta RPC Player.
- `src/domain/session/staff.player-recovery.ts` — API Staff per lista, challenge e approvazione.
- `src/components/admin/PlayerRecoveryPanel.tsx` — selezione Player, visualizzazione challenge e approvazione.
- `src/pages/player/PlayerRecoveryPage.tsx` — percorso sostitutivo con Anonymous Auth reale.
- `src/pages/player/PlayerEntryPage.tsx` — link esplicito “Hai perso la sessione?”.
- `src/app/router.tsx` — route recovery.
- `src/lib/supabase/database.types.ts` — firme RPC tipizzate.

Le modifiche precedenti non pertinenti già presenti nel worktree sono state preservate.

## Test

Comandi eseguiti oggi: `npm run test:run`; `npm run test:run -- src/domain/player/player.recovery.test.ts src/pages/player/PlayerEntryPage.test.tsx src/pages/admin/AdminGamePage.test.tsx`; `npx tsc --noEmit`; `npm run lint`; `npm run build`; `git diff --check`. Non sono stati eseguiti `supabase db reset`, `supabase start`, prune, riavvii OrbStack o accessi remoti.

### PASS

- Suite Vitest completa: **655 PASS, 3 SKIP**, 109 file passati, 3 skipped.
- Test mirati recovery/entry/Regia: **34 PASS**, 3 file.
- Test mirati recovery/entry: **5 PASS**.
- TypeScript `npx tsc --noEmit`: PASS.
- ESLint: PASS.
- Build Vite: PASS; resta il warning già noto sul chunk JavaScript >500 kB.
- `git diff --check`: PASS.

### NON ESEGUITI / BLOCCATI

- pgTAP recovery e pgTAP completo: **NON ESEGUITI** su DB effimero; OrbStack non risponde.
- Test browser con due sessioni Anonymous indipendenti: NON ESEGUITI.
- Verifica reale di ruolo, missioni, indizi, Table Theory, voti bloccati e Final Vote: NON ESEGUITA.
- Prova old-account denied dopo il trasferimento: NON ESEGUITA.
- Replay, expiry e race concurrency RPC: NON ESEGUITI runtime.

### Blocco infrastrutturale documentato

È stato creato un progetto temporaneo con `project_id` distinto, porte 55420–55427 e nessun volume QA precedente riutilizzato. Il primo avvio ha fallito prima di arrivare alla migration recovery con:

`LegacyMigrationApplyError: relation "events" already exists (SQLSTATE 42P07)`

La stessa anomalia si è ripetuta con un secondo project ID temporaneo, sulla prima migration core. Non è stata applicata la migration recovery a una partita esistente per aggirare il problema.

Successivamente il probe OrbStack ha restituito:

`failed to connect to the Docker API ... /Users/monkeyp_h/.orbstack/run/docker.sock: no such file or directory`

Non sono stati eseguiti riavvii, prune o reset globali.

## Rischi residui

- Il trasferimento del binding applicativo non revoca token JWT già emessi dal vecchio Anonymous Auth; l’accesso ai dati è però negato server-side perché l’UID non coincide più. Una revoca Auth esplicita richiederebbe un endpoint amministrativo separato e non è stata introdotta senza test runtime.
- Il nuovo device può aprire la sessione di gioco dopo l’approvazione; il polling dello stato approval è ancora manuale tramite refresh/link.
- La migration e il pgTAP devono essere eseguiti su un database effimero realmente sano prima di qualsiasi consolidamento.
- `created_by` migliora l’audit applicativo, ma l’audit runtime, la revoca di sessioni Auth già emesse e la concorrenza reale restano da provare su PostgreSQL.
- Il probe `docker --context orbstack info` non è stato ripetuto in questa milestone: la precedente diagnosi ha già rilevato processo OrbStack presente, socket presente ma API non responsiva. Per vincolo esplicito non sono stati eseguiti altri riavvii o tentativi di recovery.

## GO / NO-GO

**NO-GO** per dichiarare il recupero sicuro validato in produzione o per usarlo in un evento commerciale.

Percorso raccomandato: ripristinare OrbStack senza alterare i volumi esistenti, creare un nuovo progetto QA con bootstrap pulito, applicare le migrazioni da zero, eseguire `player_recovery_v1_test.sql`, poi il test browser a due identità inclusa la fase Final Vote già bloccata. Solo con quei risultati PASS si può rivalutare il GO.
