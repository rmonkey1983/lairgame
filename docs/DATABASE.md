# Database Plan

## Schema proposto

Domini: identity/access (`staff_members`, memberships, `players`), event/game (`events`, `games`, `game_tables`), scenario (`scenarios`, `scenario_versions`, facts/templates), runtime (`role_assignments`, mission instances, clue deliveries, directives), decision (`votes`, `vote_results`), audit (`timeline_events`, `game_logs`). Nomi definitivi e colonne vanno approvati con contratti.

## Keys, constraints, indexes

UUID PK per runtime; version/code pubblici con unique constraint scoped correttamente. FK obbligatorie verso parent; `games.scenario_version_id` NOT NULL da `ready`; check su enum/state, amount non nullo e quantità valide; unique su player auth identity, ruolo per game, vote player/round, idempotency/correlation. Index su game/state, table/game, player/game, topic lookup, timeline sequence, ledger scope/time.

## RLS boundaries

Default deny. Player legge solo snapshot/RPC che filtrano `auth.uid()` e game membership; mai select diretto su segreti altrui. Staff legge e comanda solo con membership attiva e game esplicito. Insert/update critici negati al client e mediati da RPC `SECURITY DEFINER` con `search_path` sicuro, controlli auth e ownership.

## RPC boundaries

Read: player/admin snapshot bounded, roster sanitizzato, vote turnout, health. Commands: join/rebind, lifecycle/phase, delivery, vote confirm, reveal. Ogni command valida preconditions, authorization, idempotency e transaction; ritorna risultato minimo o errore tipizzato.

## Migration order

1. extensions/enums e timestamp policy; 2. identity/access; 3. Event/Game/Table/Scenario; 4. version content; 5. runtime secret domains; 6. vote; 7. audit; 8. RLS; 9. RPC; 10. Realtime authorization; 11. controlled seed/test fixtures.

Nessuna migration SQL in Milestone 0. Decidere prima retention, soft-delete, enum strategy, session recovery e granularità membership.

## Core foundation (Milestone 4)

La migration `create_core_game_schema` crea esclusivamente `events`, `games`, `game_tables`, `players` e `staff_members`. Lifecycle e narrative phase sono `text` con `CHECK`: i valori restano leggibili e una futura migration può estenderli senza dipendere da enum PostgreSQL.

La migration è l’unica fonte dello schema: niente modifiche manuali via Studio. Tutte le tabelle hanno RLS attiva e grants espliciti; la baseline non concede accesso a `anon` o `authenticated`. `players.id` è l’identità logica stabile, distinta dal binding `auth_user_id`.

La FK composta `(players.game_id, players.table_id)` verso `game_tables` impedisce assegnazioni di un player a un tavolo di un altro game. I tipi DB generati dal database locale sono in `src/lib/supabase/database.types.ts` e non sostituiscono i domain types.

## Player anonymous join (Milestone 5)

`secure_player_join` aggiunge lookup case-insensitive del game code e due RPC: `join_game` crea o riusa un Player usando solo `auth.uid()`; `get_my_join_state` restituisce solo il Player corrente. Entrambe verificano claim `is_anonymous`; `join_game` accetta nuovi ingressi solo con lifecycle `checkin_open`.

Le RPC mantengono il contratto pubblico ma usano un wrapper `SECURITY INVOKER` in `public` che delega a un'implementazione `SECURITY DEFINER` nello schema non esposto `private`. Ogni implementazione privata usa `search_path = ''`, riferimenti schema-qualified e deriva l'identità da Auth; `EXECUTE` è concesso solo ad `authenticated`, mai a `PUBLIC` o `anon`. Tabelle restano senza grant CRUD: Player creation passa dalla RPC. Unique `(game_id, auth_user_id)` e `(game_id, table_id, seat_number)` proteggono retry e seat race.

## Staff membership gate (Milestone 6)

`staff_auth_gate` aggiunge `get_my_staff_access()`, senza parametri client. La RPC restituisce solo membership corrente attiva; `auth.uid()` e claim `is_anonymous` sono verificati server-side. `staff_members` resta senza `SELECT` diretto e nessuna modifica a games è inclusa.

Le funzioni `SECURITY DEFINER` privilegiate non devono vivere in schemi esposti dalla Data API: il pattern è `public` wrapper invoker → `private` implementation definer con `SET search_path = ''`. Lo schema `private` non va aggiunto a `api.schemas` in `config.toml`.

## Staff game read model (Milestone 7)

`list_staff_games()` e `get_staff_game_overview(text)` restituiscono unicamente il contesto operativo Staff e conteggi server-side da `games`, `events`, `game_tables` e `players`. Le tabelle core restano senza `SELECT` diretto; ogni RPC verifica `auth.uid()`, non-anonymous Auth e membership attiva. Il `gameCode` nell'URL è il contesto esplicito della pagina, senza auto-selezione.

## Staff game roster (Milestone 11)

`get_staff_game_roster(text)` restituisce allo Staff attivo solo `player_id`, nickname, tavolo, posto e `joined_at`, ordinati per tavolo/posto; non espone `auth_user_id`. Un inserimento reale in `players` emette il wake-up Broadcast `game_state_changed` sul topic privato del Game; il retry idempotente non inserisce e non emette.

## Staff role assignment (Milestone 12)

`assign_game_roles(text, uuid)` congela atomicamente i ruoli nel solo stato `live`/`lobby`, con un Bugiardo, un Complice, un Capro espiatorio e Investigatori per i restanti Player. Il comando Staff attivo è idempotente per `command_id`, auditato e protetto da lock sul Game; `get_staff_game_roles(text)` restituisce i ruoli solo alla Regia. Le righe ruolo non sono leggibili o modificabili dal browser.

## Lifecycle command (Milestone 8)

`transition_game_lifecycle(text, text, text, uuid)` è l'unico comando Staff della milestone. L'implementazione privata usa `FOR UPDATE`, confronta lo stato atteso e applica la matrice lifecycle approvata; la modifica a `games.lifecycle` e l'inserimento in `game_lifecycle_commands` sono atomici. La tabella audit è append-only, con RLS e nessun grant browser.

## Narrative phase command (Milestone 9)

`transition_game_narrative_phase(text, text, text, uuid)` consente allo Staff attivo di avanzare `games.narrative_phase` solo mentre il lifecycle è `live`. La matrice è strettamente sequenziale da `lobby` a `reveal`, senza skip o backward transition; `reveal` non ha successori. `FOR UPDATE`, `expected_phase` e `command_id` proteggono concorrenza, stale state e retry. `game_narrative_phase_commands` registra una riga append-only per comando compatibile nella stessa transazione della mutazione, senza accesso CRUD browser.

## Post-game data foundation (Milestone 24)

`brain_snapshots` conserva punti temporali significativi per l'analisi Staff: fase, motivo, fingerprint idempotente e metriche aggregate limitate. La sequence è assegnata sotto lock del Game; i retry dello stesso fingerprint restituiscono la riga esistente. Un trigger server-side registra gli ingressi di fase; gli altri motivi possono essere registrati dal command layer con `append_brain_snapshot`.

La tabella non concede CRUD al browser. `load_brain_snapshots` e `append_brain_snapshot` seguono il wrapper pubblico invoker e l’implementazione privata definer con `search_path = ''`, e sono disponibili solo a Staff attivo. ScenarioTruth, grafi raw, prompt AI e report completo non sono persistiti.

## Final vote e decision history (Milestone 25)

`game_final_votes` conserva al massimo un voto per Player e Game, con target e confidenza opzionale. Il Player scrive tramite `submit_final_vote`; la Regia idrata tutti i voti tramite `load_staff_final_voting`. Il passaggio `final_vote`→`reveal` imposta il lock server-side: dopo il lock il voto è immutabile.

`brain_decision_history` conserva set significativi di decisioni Brain in forma strutturata, con sequence e fingerprint. Il retry dello stesso set è idempotente e non genera un nuovo record o snapshot. Entrambe le tabelle sono deny-by-default; i wrapper pubblici sono invoker e le implementazioni private definer con `search_path = ''`. Evidence e payload non ammettono ScenarioTruth o altri segreti.
## V2 authority persistence (v0.71)

`authoritative_game_packages` and `game_scenario_truth` remain the single
Game-scoped authority slots. V2 rows carry explicit contract/source/version
fields and immutable JSON snapshots; existing V1 rows are not reinterpreted.
The V2 Staff RPCs persist the package, exactly ten Catalog V2 entries and the
fifteen-entry Mission Blueprint snapshot, then atomically create one locked
truth. Package, truth and internal catalog tables remain RLS deny-by-default;
there is no direct browser CRUD and no runtime activation in v0.71.
## BBL V2 runtime gate (v0.72)

The existing `private.assert_game_authority_ready(uuid)` branches by the
stored truth contract. `game-scenario-truth-v1` continues through the V1
PERSONALIZED checks. A locked `game-scenario-truth-v2` with source
`BBL_SCENARIO` is accepted only when the single package slot is READY, bound to
the Game ScenarioVersion and package fingerprint, and its snapshots contain
the expected ten Catalog entries, five catalog audience slots, fifteen Mission
Blueprint entries, runtime plan, Path A/B distribution and safe release plan.

The lifecycle command still owns the transaction and leaves the Game in
`checkin_open` on any failure. No package repair, truth publication, mission
instantiation or Player delivery occurs at the gate.

## BBL V2 runtime delivery (v0.73)

`release_bbl_scenario_evidence(game_code, command_id)` is the explicit active
Staff command for converting eligible Catalog V2 entries into the existing
`player_evidence_deliveries` rows. It locks the Game, consumes persisted
release/distribution snapshots, maps `SCENARIO_TABLE_1`–`SCENARIO_TABLE_5` to
actual `game_tables.table_number`, and materializes one authorized row per
current Player at that table. The audit row is idempotent by Game/command ID;
the delivery unique key makes retries safe. Mission entries are never inserted
directly into `brain_missions`: the domain adapter feeds the existing approved
Regia proposal → `execute_approved_regia_proposal` path.
### v0.73A — Mission table targets

`brain_missions.target_table_id` is an additive nullable FK to `game_tables`. A Mission cannot have both a Player and Table target. The existing BBL activation guard and proposal executor validate same-game, valid-table, and owner/target-table separation. No parallel table-mission table or RPC exists.
## BBL Final Theory V2 (v0.74)

`game_final_theories_v2` stores the latest structured answer per Player/Game;
`game_final_theory_v2_history` is append-only and preserves revisions. Both
tables are deny-by-default. Player submission and own-state projection use
private SECURITY DEFINER RPCs with empty `search_path`; Staff evaluation is a
separate read RPC. The existing `games.final_vote_locked_at` boundary freezes
V2 answers when the Game leaves `final_vote`.
