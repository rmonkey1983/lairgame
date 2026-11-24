# Liar System — Local Database Alignment Report

**Data:** 13 novembre 2026, Europe/Rome  
**Repository:** `/Users/monkeyp_h/Desktop/liar-system`  
**Runtime:** Docker Desktop, context `desktop-linux`  
**Stato:** **PREPARAZIONE COMPLETATA — APPLICAZIONE NON AUTORIZZATA/ESEGUITA**

## 1. Stato iniziale

- Docker context: `desktop-linux`.
- Docker Engine: `29.9.3`.
- Docker API `/_ping`: `OK`.
- Container totali: `70`; running: `11`; tutti i running appartengono al solo project `liar-system`.
- Stack principale: DB, Auth, REST, Realtime, Storage e servizi locali healthy; PostgreSQL accetta connessioni su `127.0.0.1:54322`.
- Probe HTTP locali: Auth health, REST root e Storage status rispondono HTTP 200.
- Worktree Git: già sporco prima dell’attività; nessuna modifica al codice applicata da questa attività.

Il database principale è il container `supabase_db_liar-system`, esposto sulla porta PostgreSQL `54322`, con project ID/config locale `liar-system`.

## 2. Backup completo e verifica

Backup creato fuori repository:

`/Users/monkeyp_h/liar-system-local-db-backups/20261113-105015/`

Artefatti:

- `postgres-full.dump`: dump custom completo del database `postgres`, ottenuto con PostgreSQL 17.6 e comprendente gli schemi/dati presenti, inclusi Auth, schemi applicativi e cronologia migrazioni.
- `postgres-globals.sql`: globals PostgreSQL, ruoli e grant di cluster.
- `pg_restore-list.txt`: lista TOC dell’archivio validata con `pg_restore` PostgreSQL 17.6 nel container.
- log stderr dei due dump: vuoti.

Verifiche:

- Dump custom: `1341` TOC entries, `1349` righe nella lista `pg_restore`.
- Versione dump/restore compatibile: PostgreSQL `17.6`.
- Permessi backup: file `600`, directory privata fuori dal checkout.
- SHA-256 `postgres-full.dump`: `585bad1b67c014b98eb9c9c1f0d555b35606fa21e6a817bdcc7c37b9620751de`.
- SHA-256 `postgres-globals.sql`: `2fd004edb9ef908bfc55c312fe5482fb79409dfcbed7dab9e6f2c09aaf82a1fe`.

Il `pg_restore` installato sull’host ha rifiutato l’header custom `1.16`; questo è un mismatch del client host, non del dump. La leggibilità è stata verificata usando gli strumenti 17.6 nel container Docker, corrispondenti al database.

### Procedura di ripristino documentata

1. Conservare dump e globals fuori dal repository e verificare gli SHA-256.
2. Usare strumenti PostgreSQL 17.6 compatibili, preferibilmente dentro un container Docker Desktop equivalente.
3. Ripristinare prima i globals/ruoli solo su un target autorizzato.
4. Ripristinare il custom dump su un database disposable o su un target esplicitamente approvato, dopo aver fermato le scritture applicative.
5. Eseguire `pg_restore --list` prima del restore effettivo e verificare Auth, `public`, `private`, `storage` e `supabase_migrations`.
6. Non usare `--clean`, `--if-exists`, reset o restore distruttivi sul database principale senza autorizzazione separata.

Nessun restore è stato eseguito.

## 3. Cronologia migrazioni

`supabase migration list --local` e il dry-run `supabase db push --local --dry-run` hanno confermato:

- migration locali: `78`;
- migration registrate/applicate al database principale: `69`, fino a `20261003072432`;
- migration locali successive non registrate nel database: `9`;
- CLI installata: Supabase CLI `2.117.0`.

Il comando corretto per l’eventuale applicazione è stato verificato dalla help della CLI: `supabase db push --local`. Non sono stati usati `--linked`, `--project-ref`, `--db-url`, comandi remoti o `db reset`.

### Migration in sospeso, ordine obbligatorio

1. `20261003083736_fix_pressure_evidence_visibility_and_allocation.sql`
2. `20261012120056_smart_role_selection_v1_2.sql`
3. `20261013100000_final_vote_contract_and_reveal_gate.sql`
4. `20261031130949_fix_incomplete_profiles_metric_contract.sql`
5. `20261031131507_persist_brain_execution_failures.sql`
6. `20261031154032_scoring_final_answers_and_publication.sql`
7. `20261101105718_final_scoring_player_safe_options.sql`
8. `20261107130000_v2_player_reveal_compatibility.sql`
9. `20261107174748_player_recovery_v1.sql`

Dry-run effettivo:

```text
DRY RUN: migrations will *not* be pushed to the database.
Would push these migrations: [le 9 migration sopra elencate in ordine]
upToDate=false
```

## 4. Struttura e compatibilità attuale

La migration Recovery locale è presente nel codice, ma nel database principale:

- `public.player_recovery_requests`: **assente**;
- funzioni pubbliche `create_player_recovery_challenge`, `request_player_recovery`, `approve_player_recovery`, `list_player_recovery_requests`: **0 presenti**;
- RLS sulla tabella Recovery: non verificabile perché la tabella non esiste;
- PostgreSQL/Auth/REST/Storage: raggiungibili e funzionanti a livello di servizio.

### Dipendenze Recovery

`20261107174748_player_recovery_v1.sql` dipende da oggetti creati nelle migration precedenti:

- `public.games`;
- `public.players` con chiave composta `(game_id, id)`;
- `public.staff_members`;
- `public.game_tables`;
- `auth.users`;
- `extensions.gen_random_uuid()`;
- funzioni e policy Auth/RLS già esistenti.

La migration Recovery è additiva: crea tabella, indici, RLS, funzioni private/pubbliche e grant/revoke. Non contiene `drop`, `truncate` o cancellazioni di dati. Introduce però vincoli FK `ON DELETE RESTRICT`, un indice univoco parziale e funzioni `SECURITY DEFINER` che modificano il binding Player solo quando invocate dal percorso autorizzato.

## 5. Analisi preventiva delle 9 migration

| Migration | Effetto principale | Rischio da verificare |
|---|---|---|
| Pressure evidence | sostituisce funzioni private/pubbliche e usa lock sul Game | comportamento e grant su evidenze/visibilità |
| Smart role selection | crea 3 tabelle, indici, RLS, funzioni e trigger/guardie di ruolo | workflow ruoli, dati runtime e vincoli di consenso |
| Final vote/reveal gate | altera `games`, sostituisce funzioni Staff e transizioni con lock | stato narrativo e partite esistenti |
| Profile metric contract | sostituisce funzione privata e grant | comportamento Regia |
| Brain execution failures | sostituisce funzione con upsert su ledger esecuzioni | idempotenza e storico proposte |
| Scoring final answers | crea 3 tabelle RLS e RPC di scoring/pubblicazione | nuovi oggetti, grant e dati scoring |
| Player-safe scoring options | sostituisce RPC e crea trigger/constraint trigger | blocchi su insert/update e Reveal |
| Reveal compatibility | sostituisce funzione privata/pubblica Reveal | compatibilità dati Reveal esistenti |
| Player Recovery | crea ledger Recovery, RLS, RPC e grant | FK, ruoli Staff, Auth UID e autorizzazione |

La sequenza complessiva non è una sola migration Recovery: applicarla al database principale modifica anche role selection, Final Vote, scoring, Reveal e brain execution. Le operazioni SQL sono state analizzate staticamente; non è stata eseguita alcuna modifica per provarne l’effetto su partite conservate.

## 6. Piano di applicazione proposto

Il backup è verificato e la cronologia è coerente: il database principale è semplicemente indietro di 9 migration rispetto al checkout. Prima di applicare, serve autorizzazione esplicita per:

```bash
supabase db push --local
```

Il comando deve essere eseguito dal repository principale, con context Docker Desktop e senza `--linked`, `--db-url`, `--project-ref` o `db reset`.

Dopo l’autorizzazione, il piano è:

1. ricontrollare API Docker, container DB e backup hash;
2. rieseguire il dry-run e confrontare l’elenco con questo report;
3. applicare le 9 migration nell’ordine CLI, solo al database locale;
4. verificare migration history, tabelle, RPC, RLS, grant e Auth;
5. verificare che dati e partite preesistenti siano conservati tramite conteggi/checksum non distruttivi;
6. eseguire solo test di compatibilità read-only sullo stack principale;
7. riservare pgTAP con fixture mutative, concorrenza e browser 1.3D a un database QA isolato.

Se durante il preflight emerge una discrepanza tra history e schema, l’applicazione deve fermarsi senza correzioni automatiche.

## 7. Decisione e autorizzazione richiesta

Stato prima dell’autorizzazione del 14 novembre: **database principale non idoneo per Milestone 1.3D**, perché Recovery non era applicata. In quella fase non erano state applicate migration e non erano state modificate partite o dati. La richiesta di autorizzazione e il piano erano quelli descritti sopra; l’esecuzione successiva è documentata nella sezione 8.

Nessun commit, push, deploy, accesso remoto, reset o uso di OrbStack è stato eseguito.

## 8. Applicazione autorizzata — 14 novembre 2026

L’utente ha autorizzato l’applicazione locale delle nove migration elencate. Tutti i preflight richiesti sono stati superati:

- backup disponibile, checksum invariati e archivio leggibile da `pg_restore` 17.6;
- CLI Supabase `2.117.0`, con supporto verificato per `--local` e `--dry-run`;
- Docker Desktop context `desktop-linux`, API `/_ping=OK`;
- dry-run: esattamente 9 migration, nessun seed e nessun ruolo, ultima `20261107174748_player_recovery_v1.sql`;
- cronologia iniziale coerente: 69 migration applicate fino a `20261003072432`;
- nessun `DROP TABLE`, `TRUNCATE`, delete top-level o chiamata a funzioni mutative durante le migration.

La scansione SQL ha trovato `DROP TRIGGER` mirati nella migration scoring, seguiti dalla ricreazione dei trigger aggiornati. Ha trovato anche statement `DELETE` nel corpo di `private.delete_game_session_runtime`, definita dalla migration Smart Role: il corpo non viene invocato durante l’applicazione. La funzione è una routine di cleanup richiamabile in seguito da un ruolo autorizzato; non è stata eseguita durante questo push.

Comando eseguito **una sola volta**:

```text
npx --no-install supabase db push --local
```

Esito: exit code `0`; la CLI ha riportato tutte le nove migration nell’ordine dry-run, con `seeds=[]`, `roles=[]` e `Finished supabase db push.`. Nessun errore SQL è stato riportato. Nessun reset, repair, prune, altro stack o database remoto è stato usato.

### Verifica post-applicazione

- Cronologia: **78 migration**; ultima `20261107174748`.
- `public.player_recovery_requests`: presente, RLS attivo.
- RPC Recovery presenti: `create_player_recovery_challenge`, `request_player_recovery`, `approve_player_recovery`, `list_player_recovery_requests`.
- Permessi: `anon` non può eseguire le RPC Recovery; `authenticated` può invocarle; né `anon` né `authenticated` hanno SELECT diretto sul ledger Recovery.
- PostgreSQL `127.0.0.1:54322`: `accepting connections`.
- Auth health, REST root e Storage status: HTTP `200`.
- Docker API `/_ping`: `OK`.

### Integrità dei dati preesistenti

Conteggi prima/dopo:

| Oggetto | Prima | Dopo |
|---|---:|---:|
| `public.games` | 2 | 2 |
| `public.players` | 7 | 7 |
| `public.staff_members` | 1 | 1 |
| `auth.users` | 11 | 11 |
| `storage.objects` | 5 | 5 |
| `supabase_migrations.schema_migrations` | 69 | 78 |

Confronto del payload estratto dai dump pre/post:

- tutte le righe di `players`, `staff_members`, `auth.users` e `storage.objects`: SHA-256 identico;
- entrambi i record `games`: tutti i 10 campi preesistenti identici; lo schema post contiene il campo aggiunto `final_vote_contract`, popolato dal default della migration Final Vote;
- tutti i 69 record migration preesistenti: identici come insieme; sono stati aggiunti i 9 record attesi;
- non sono stati modificati conteggi di partite, Player, Staff, Auth users o oggetti Storage.

Il dump completo post-migration è conservato fuori repository in `post-migration-audit.dump` con permessi `600`, oltre al backup pre-migration. Gli estratti SQL temporanei usati per il confronto sono stati spostati nel Cestino dopo la verifica.

## 9. Idoneità e limiti

Il database locale principale è ora **allineato alle migration del checkout** e contiene il contratto Player Recovery. È idoneo per ulteriori controlli di compatibilità non distruttivi.

La Milestone 1.3D **non è stata avviata**. I test pgTAP con fixture mutative, concorrenza/replay runtime, canale Realtime già aperto e Playwright a tre browser devono ancora essere eseguiti in un database QA isolato. La migration `smart_role_selection_v1_2` introduce inoltre `private.delete_game_session_runtime`, che contiene cleanup distruttivo se invocato intenzionalmente: non è stato invocato durante l’allineamento.
