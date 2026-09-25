# Architecture

## Componenti

Vite serve SPA React/TypeScript. Player Terminal e Control Room condividono solo contratti non sensibili. Supabase Auth gestisce identità; PostgreSQL conserva stato; RPC applicano comandi atomici; Realtime Broadcast sveglia i client; Netlify serve SPA con fallback.

```mermaid
flowchart LR
  P[Player Terminal] -->|snapshot / command| RPC[Supabase RPC]
  A[Control Room] -->|snapshot / command| RPC
  RPC --> DB[(PostgreSQL + RLS)]
  DB --> RPC
  RPC --> B[Private Broadcast]
  B --> P
  B --> A
  P -. reconnect/refetch .-> RPC
  A -. reconnect/refetch .-> RPC
```

## Flussi e confini

Commands passano da RPC con auth, target game, preconditions, idempotency key e transaction. Read usa snapshot RPC ridotti per audience. Un trigger PostgreSQL emette su `game:{game_id}` il Broadcast privato `game_state_changed` solo dopo una reale modifica di lifecycle o narrative phase; il payload è solo un kind di invalidazione. Player non riceve dati Staff; Admin non usa implicitamente altro game.

Scenario definisce contenuto; ScenarioVersion pubblicata congela contenuto; Game istanzia partita e punta a una versione. Nessuna dipendenza runtime da contenuti mutabili.

## Failure handling

Timeout o doppio click → retry con stessa idempotency key. Realtime assente → polling/refetch bounded o azione manuale. Refresh → rebind sessione e snapshot autorizzato. Conflict → RPC rifiuta con stato corrente, client ricarica. Nessuna decisione critica dipende dall’ordine o dalla consegna Broadcast.

## Deployment boundaries

Frontend contiene solo publishable key e config pubblica. Service role resta server-side/operations-only. SPA fallback Netlify necessario per `/admin/*` e `/play/*`. Nessuna migration, seed o modifica remota durante Milestone 0.

La fondazione database resta migration-first: il reset locale ricrea lo schema e i tipi TypeScript generati sono DTO del database, separati dai contratti del dominio. RLS e grants espliciti mantengono il core deny-by-default finché Auth/Join non introduce accessi mirati.

Player Join introduce un solo client browser Supabase con publishable key e session persistence. Anonymous Auth parte solo da CTA Join; RPC server-side derivano identity da `auth.uid()`, validano `is_anonymous` e restituiscono DTO Player-safe. PlayerShell ricarica solo il proprio stato.

Staff usa client browser distinto, stessa URL/key pubblica ma storage key separata. `StaffGate` riconferma sessione e membership attiva tramite RPC prima di esporre route Admin; login fallito o membership revocata porta a login senza leggere games.

Le RPC esposte seguono un confine stabile: wrapper `SECURITY INVOKER` in `public` e implementazione privilegiata `SECURITY DEFINER` nello schema non esposto `private`. Nessuna funzione privilegiata vive in uno schema esposto alla Data API.

La Regia usa `list_staff_games` e `get_staff_game_overview` come read model snapshot: ogni RPC autorizza autonomamente una membership Staff attiva e legge i conteggi dal database. `/admin/games/:gameCode` mantiene il game code esplicito; la selezione non è automatica.

Il Post-Game Analysis Engine resta dominio puro. `createPostGamePersistence` idrata fuori dal dominio eventi, trust/suspicion, mission outcomes, proposte e `brain_snapshots`; la history significativa è quindi derivabile on-demand senza salvare il report completo o dati AI.

La finalizzazione usa `game_final_votes` per raccogliere un solo voto modificabile per Player fino al lock `final_vote`→`reveal`; la Regia legge il read model completo e il Player non può leggere voti altrui. `brain_decision_history` registra set Brain significativi con fingerprint e sequence, collegabili alle proposte già persistite senza introdurre esecuzione adattiva o apprendimento cross-session.

Il Player può fornire opzionalmente un Truth Seed volontario per il solo Game corrente. Il bounded context di dominio conserva la distinzione tra rifiuto, consenso e racconto dichiarato vero; non estrae atomi, non inferisce tratti e non modifica Player Profile, Table Matching o ScenarioTruth. Persistenza, UI e Realtime sono deferred.

La safety del Truth Seed v0.27 riceve esclusivamente segnali espliciti/precalcolati e applica una policy deterministica fail-closed. Il risultato distingue materiale generale da possibile Core Lie source; non analizza il testo, non chiama LLM e non persiste valutazioni.
Il confine v0.35 separa il racconto Player dal dominio: `Player story → Interpretation Proposal (untrusted) → future deterministic interpretation validation → Safety / Truth Atoms → personalization pipeline`. La proposta conserva solo fingerprint, segnali proposti e atomi con provenance a span; non copia il racconto e non rende alcun fatto game truth. L'interpretazione AI futura sarà advisory, non authoritative: nessun fatto inferito entra nel materiale senza accettazione deterministica.
L'adapter OpenAI v0.36 implementa solo la porta `TruthSeedInterpreter` nell'infrastructure layer: invia il racconto a una Responses API configurata server-side con output JSON strutturato, `store: false`, e riconsegna l'output alla validazione v0.35. Chiave, endpoint e chiamata non entrano nel dominio o nel browser; errori e risposte non valide falliscono closed. OpenAI resta un interprete non trusted: non crea TruthAtom accettati, ScenarioTruth, bugie, ruoli o scenari.
Il rafforzamento v0.36A fissa il contratto `truth-seed-interpreter-v1`, usa un modello configurabile con default infrastrutturale, verifica ownership e fingerprint della sorgente e distingue refusal, incomplete, timeout, rate limit, errori provider e output non valido. La telemetria è volatile e sanitizzata (modello, token, latenza, esito); non esistono retry automatici, log raw o persistenza.
Il gate v0.37 verifica nuovamente ownership, versione, fingerprint e span sul testo originale prima di classificare ogni proposta come `AUTO_ACCEPTABLE`, `CONFIRMATION_REQUIRED` o `REJECTED`. Solo un valore letterale dimostrabile attraverso il registry statico key/type è auto-acceptable; l'incertezza e la semantica non provata richiedono conferma. Nessun risultato accetta o pubblica un TruthAtom, modifica ScenarioTruth o crea una Controlled Lie.
Il dominio v0.38 risolve gli atomi auto-acceptable o esplicitamente confermati dal proprietario del Truth Seed in copie `TrustedInterpretedAtom`. Il Player conferma solo il significato fattuale: non concede safety, non può superare un rifiuto strutturale e una decisione mancante non vale come sì. Nessuna persistenza, UI o nuova interpretazione viene introdotta.
Il dominio v0.39 separa anche safety e consenso: `AI Safety Proposal + Player Safety Attestation → Trusted Safety Resolution → v0.27 Safety/Eligibility`. I segnali AI positivi bloccano; segnali tutti negativi senza attestazione richiedono review; consenso Player senza attestazione esplicita o davanti a un rischio non basta. La clearance autorizza soltanto l'ingresso nella pipeline, non approva ScenarioTruth, non modifica atomi e non rappresenta garanzia legale o di innocuità. Nessun racconto raw, dato sensibile o risposta provider entra nella risoluzione.

Il Controlled Lie Engine v0.28 opera solo su un `TruthAtom` già normalizzato e `ELIGIBLE`: sostituisce esclusivamente il valore di una dimensione, conserva verità e falsità nella candidate `DRAFT` e non esegue, persiste o modifica `ScenarioTruth`.
Il v0.40 crea il ponte immutabile `TrustedTruthMaterial` tra gli atomi trusted/safety clearance e il Controlled Lie Engine: copia solo gli atomi trusted v0.38, conserva origine e provenance e non scrive in `TruthSeed.normalizedAtoms`. `LIMITED` può alimentare usi futuri non-Core-Lie; solo `ELIGIBLE` con `usableAsCoreLieSource` espone l'adapter minimale verso v0.28. Trusted significa abbastanza affidabile per la logica deterministica, non ScenarioTruth, pubblicazione o garanzia oggettiva.
Il Pre-Game Scenario Compiler v0.29 riceve una sola candidate `DRAFT` e uno slot di personalizzazione esplicito compatibile: produce un draft deterministico e immutabile con riferimenti al base scenario, all'atomo vero e a quello falso. Non copia la storia, non assegna il ruolo e non pubblica o modifica `ScenarioTruth`.
Il binding v0.30 passa dal Role Engine esistente: solo un Player già presente nella popolazione e Liar-eligible può diventare vincolo della candidate personalizzata. Un fallimento produce `PERSONALIZATION_UNAVAILABLE`, senza invalidare il Game né scegliere automaticamente un altro Player; il draft resta pre-game e distinto da `ScenarioTruth`.
L'orchestrator v0.31 compone gli stadi `TruthSeed → Safety → ControlledLie → PreGameScenarioDraft → Role Binding` e restituisce `PERSONALIZATION_READY` oppure un fallimento con stage e codici macchina. Il fallimento mantiene disponibile lo scenario base; nessun contenuto raw, persistenza, pubblicazione o nuova decisione Brain viene introdotta.
Il validator v0.32 aggiunge `Integrity/Solvability` sulla candidate personalizzata usando esclusivamente fatti e vincoli strutturati: la compatibilità non equivale alla solvibilità. Se la solvibilità non è dimostrabile, il risultato chiude la personalizzazione senza invalidare il gioco base; la pubblicazione di `ScenarioTruth` resta futura.
Il pool v0.33 aggrega risultati già prodotti per un singolo Game, conta i drop-off dichiarati per stage e considera pronta solo una candidate con integrity `SOLVABLE`. Non classifica né ordina Player e usa `FALLBACK_REQUIRED` quando nessuna catena è pronta.
La selezione v0.34 sceglie esattamente una candidate già pronta tramite eventuali preferenze esplicite di slot/trasformazione e un tie-break stabile sugli identificativi. Seleziona una candidate di Game, mai un Player: `SOLVABLE` è obbligatorio, il fallback non è un errore di Game e la selezione non pubblica `ScenarioTruth`.
Il modello v0.41 costruisce `CORE_LINE` dai soli fatti trusted del Player LIAR selezionato e dal suo unico Controlled Lie esistente; `DECOY_LINE` contiene solo fatti trusted di un Player diverso, senza assegnazione di ruolo. Il v0.41A accoppia linee validate in `InvestigationPair`: `decisiveDimension` è la semantic key dell'atomo originale della CORE; overlap non decisivi sono registrati, mentre la collisione del valore trusted DECOY col valore falso CORE sulla dimensione decisiva è `FORBIDDEN_COLLISION`. Valori trusted diversi sulla stessa key restano compatibili. Il pair descrive struttura e overlap, non solvibilità.
Il Fragment Graph v0.42 deriva da `InvestigationPair` frammenti strutturati `HARD`/`SOFT`/`NOISE`, riferiti a atomi trusted, Controlled Lie o overlap già esistenti; non genera copy narrativo. `HARD` indica utilità distintiva parziale, non la soluzione: i due lati decisivi restano in frammenti separati e un `EvidencePath` richiede almeno due fragmenti. DECOY resta ancorato ai suoi fatti trusted. Il piano v0.43 deriva rotte decisive alternative solo da frammenti già esistenti e riferimenti atomici strutturati. Due rotte sono indipendenti se nessuna è un superset dell'altra: entrambe devono contenere almeno un frammento assente nell'altra. Possono condividere frammenti se almeno due rotte valide lasciano vuota l'intersezione globale; ogni elemento di tale intersezione è un `criticalFragmentId` e causa `SINGLE_POINT_OF_FAILURE`. Zero rotte valide causa `INSUFFICIENT_REDUNDANCY`; `INVALID_GRAPH` copre input o rotte non validate. La ridondanza non si crea copiando evidenze. Il v0.44 assegna solo riferimenti ai cinque tavoli pianificati (30 Player, sei per tavolo): ogni percorso decisivo deve attraversare almeno due tavoli e, rimuovendo un tavolo alla volta, almeno un percorso deve restare raggiungibile. I due lati HARD CORE non possono condividere tavolo e tutti i cinque tavoli devono ricevere un frammento significativo. `InvestigationPair → FragmentGraph → ResilientEvidencePlan → TableEvidenceDistribution → Cross-Table Validation → Physical Resilience Validation → PLAYABLE_DISTRIBUTION`. Resilienza logica v0.43 e fisica v0.44 sono controlli distinti. `PLAYABLE_DISTRIBUTION` descrive la struttura soltanto: non garantisce che persone reali parlino, che gli indizi circolino o che la difficoltà percepita sia corretta.

Il v0.45 aggiunge un `SuspicionDiary` privato e deterministico: `Playable Table Distribution → Player receives/interprets evidence → Private Suspicion Diary → Private investigative action → future aggregate suspicion layer → future Rumor Engine`. Il sospetto è una credenza del singolo Player, non un'accusa né una verifica di correttezza; viene ammesso solo nelle fasi investigative definite dal dominio e può riferire esclusivamente fragmenti già autorizzati per quel Player e Game. Ogni aggiornamento conserva la voce precedente nella cronologia e restituisce la stessa azione neutra di ricerca di evidenza disconfermante, senza ruolo, correttezza, conteggi, ranking o popolarità. Il modello non assegna ruoli, non produce rumor e non prova la giocabilità fisica.

Il v0.46 aggrega internamente una sola voce attiva corrente per diario valido quando la sua fase coincide con quella corrente; la cronologia non conta. Il trigger richiede almeno il minimo di voci eleggibili, il conteggio del target leader almeno al minimo configurato e `leaderCount / eligibleEntryCount >= minimumConcentration`. Pareggi interni sono risolti per Player ID lessicografico; il riferimento scelto non influenza l'evento e non viene incluso nell'output informativo. Al trigger, l'evento neutro sceglie due frammenti esistenti assegnati a tavoli distinti, ancorati ad almeno un percorso resiliente; al massimo uno dei due può essere decisivo, quindi l'evento non presenta da solo la contraddizione completa. Conteggi e riferimento del target restano Brain-internal. Il cooldown `previouslyTriggeredPhases` è l'elenco delle fasi del medesimo Game già triggerate dal chiamante; una fase presente blocca un nuovo trigger indipendentemente dai conteggi correnti. `Private Suspicion Diaries → Internal Suspicion Aggregate → Threshold Assessment → TRIGGER → Neutral Information Event → Existing Evidence / Cross-Table Comparison`. Questo contratto non dimostra che il rumor migliori divertimento/difficoltà né che la stanza risolva il caso; il tracking del cooldown resta esterno e non persistito da questo modello.

Il v0.47 consente soltanto al Player attivo assegnato `ACCOMPLICE` dal Role Engine di registrare una scelta `PROTECT`/`BETRAY` nelle fasi investigative tardive configurate (`DOUBT`, `FINAL_THEORY`). La prima scelta diventa `LOCKED`; un retry identico restituisce la stessa decisione e lo stesso effetto, una scelta opposta è rifiutata. `PROTECT` produce solo `PRESERVE_CURRENT_INFORMATION_STATE`, senza rimuovere o alterare prove. `BETRAY` riusa il selettore strutturale v0.46: collega evidenze esistenti distribuite su tavoli distinti, ancora la connessione a un percorso resiliente e include al massimo un frammento decisivo. L'effetto non include ruolo, identità Player o testo narrativo e modifica solo la pressione informativa, non la verità. `Valid Complice Role → Late Investigation Phase → ONE-SHOT DECISION → PROTECT | BETRAY → Structured Information Pressure Effect → future live delivery`. Il lock resta un contratto di dominio; persistenza e consegna live sono future.

La Regia legge il roster con `get_staff_game_roster` e lo mostra per i cinque tavoli e sei posti. Il join Player reale emette lo stesso wake-up `game_state_changed`; la Regia rifà overview e roster, senza usare il payload come stato.

In `live`/`lobby` la Regia può assegnare una sola volta i ruoli tramite comando server-authoritative. Il wake-up è unico per comando e la Regia rifà overview, roster e ruoli; `role_reveal` richiede una assegnazione completa.

Il comando lifecycle segue il confine server-authoritative: PostgreSQL blocca la riga Game, verifica `expected_lifecycle`, applica solo la matrice approvata e scrive l'audit nella stessa transazione. `command_id` rende il retry idempotente; la state machine frontend filtra soltanto l'UX.

Il comando fase narrativa mantiene lo stesso confine: è accettato solo con lifecycle `live`, blocca la riga Game, verifica `expected_phase` e consente esclusivamente il passaggio alla fase successiva nella matrice `lobby`→`role_reveal`→`briefing`→`discovery`→`comparison`→`pressure`→`deliberation`→`final_vote`→`reveal`. La mutazione e l'audit append-only sono atomici; `reveal` è terminale e il client mostra una sola azione successiva derivata dallo snapshot.

## Frontend resilience boundary

L'applicazione usa un Error Boundary globale per fallback di rendering e callback React root per reporting tecnico. Boundary mostra solo messaggi user-safe; logger riceve dettagli tecnici senza trasformarli in UI. Contratti Result/Error e session/recovery restano statici fino all'introduzione autorizzata dell'autorità server.
# v0.48 Operational Evaluation

The offline deterministic 30-Player simulation composes the existing CORE/DECOY, FragmentGraph, resilient-path, five-table distribution, private Diary, Rumor, and Complice contracts:

```text
Game Architecture
        ↓
30 Player Operational Simulation
        ↓
Structural health / failure modes
        ↓
future real-world pilot
```

It uses synthetic identities and explicit scripted policies. Its phase trace reports evidence release/circulation, Diary aggregates, Rumor and Complice references, decisive reachability, deadlock, and early exposure. It is evaluation-only and does not alter production game authority, distribution, lifecycle, or gameplay rules. **This simulation validates composition of game mechanics, not real human behavior or fun.**

The v0.48A Information Exposure Gate evaluates `current accessible evidence + proposed effect` against the authoritative v0.43 evidence paths. Before `FINAL_THEORY`, a newly completed decisive path blocks the dynamic disclosure; an already complete state is reported separately. Rumor remains triggered independently of disclosure, while BETRAY remains locked and may yield a deferred empty information effect. The gate consumes caller-supplied access snapshots and does not persist or deliver them.

### LIAR BRAIN v0.49 — Phased Evidence Release

`createEvidenceReleasePlan` consumes the immutable v0.44 table distribution and v0.43 resilient paths, then emits reference-only cumulative releases for `INVESTIGATION`, `DOUBT`, and `FINAL_THEORY`. It assumes perfect instantaneous sharing of every released reference: before `FINAL_THEORY`, no cumulative set may contain a complete authoritative decisive path; at `FINAL_THEORY`, at least one existing route must be reachable. Coverage reports line and strength counts, partial paths, and completed paths for each phase. The planner can accept a deterministic explicit policy or derive one that stages non-decisive material first and holds decisive references until the final phase. It controls availability only; it does not restrict conversation, mutate upstream graph/plan/distribution objects, assign tables, persist state, or claim physical playability.

### LIAR BRAIN v0.49A — Operational Release Verification

The v0.48 offline simulation now gates initial fragment availability through the immutable v0.49 release plan. Profile circulation scripts remain unchanged; once a reference is released, existing table and exchange behavior applies. The simulation also records configured phase coverage independently from simulated circulation, so the perfect-circulation invariant is auditable: zero complete decisive paths in INVESTIGATION and DOUBT, with decisive routes available in FINAL_THEORY. This does not constrain conversation or alter upstream evidence, distribution, Rumor, or Complice rules.

### LIAR BRAIN v0.50 — Authoritative Game Package Gate

`createAuthoritativeGamePackage` is the final fail-closed cross-contract boundary. It revalidates the selected candidate, unique authoritative LIAR, Controlled Lie chain, InvestigationPair, FragmentGraph, RESILIENT plan, PLAYABLE distribution, and v0.49 release timing. A successful package contains opaque structured references and policy versions only; it does not publish or replace `ScenarioTruth`. Invalid personalized chains return `FALLBACK_REQUIRED` with `baseGameRemainsValid: true`, leaving the base ACCLB scenario available. Persistence and ScenarioTruth publication remain external boundaries.
### LIAR BRAIN v0.53 — Authoritative Live Runtime Bootstrap

`bootstrapLiveGameRuntime` resolves a live snapshot from a `LOCKED GameScenarioTruth` first, then validates the referenced FragmentGraph, resilient plan, table distribution, and phased release plan for the same Game. It maps the existing lifecycle/narrative phase to the v0.49 release phase and exposes cumulative released fragment references only. Assignment, release, and delivery remain distinct: v0.53 does not deliver evidence or mutate upstream authority. The resulting snapshot is immutable, reference-only, and deterministic.

### v0.67B0 downstream boundary

The legacy personalized pipeline remains coupled to `InvestigationPair`, `FragmentGraph`, and Controlled Lie semantics. BBL Scenario uses separate domain contracts for resilience, distribution, and release, based on `ScenarioFactRef`-backed information units and WHO/WHAT/WHY coverage. A future package adapter may converge both through the source-neutral `InvestigationRuntimePlan`; that envelope contains no CORE/DECOY or Controlled Lie fields. The current `AuthoritativeGamePackage` still has personalized-only mandatory inputs, so package evolution is deferred and must be versioned. `GameScenarioTruth` already provides the single Game-scoped runtime slot and lineage/reference columns, but v0.52 validation/publication still requires legacy `facts/lies` and personalized integrity; BBL publication requires a future versioned snapshot/validator extension, not a second truth authority.

v0.67B1 defines that versioned evolution in the domain only: `AuthoritativeGamePackageV2` and `GameScenarioTruthV2` use discriminated `PERSONALIZED`/`BBL_SCENARIO` payloads. V2 is not persisted or wired into v0.53/v0.60 yet; existing V1 serialization, publication, bootstrap, and pre-live behavior remain unchanged.

v0.67B adds the BBL-only `ScenarioInvestigationGraph` domain model for S01. It derives typed investigation units and deterministic reasoning paths exclusively from canonical `ScenarioFactRef` values, producing resilience, distribution, release, and `InvestigationRuntimePlan` outputs. It does not create a canonical lie, persist or publish truth, deliver evidence, or alter the legacy personalized `FragmentGraph`.

v0.67C adds the domain-only `ScenarioPlayerEvidenceBlueprint`. It projects validated S01 units into short Italian player-safe content, keeps semantic evidence identity separate from presentation text, and checks cumulative release safety against the actual content mapping. The current v0.67B distribution assignments fail closed because F08/F09/F10 SCAPEGOAT ambiguity is concentrated in one audience; no distribution contract or assignment was silently changed.

The phase interpretation is fixed: `lobby`, `role_reveal`, `briefing`, `discovery`, `comparison`, `pressure`, `auction`, and `deliberation` map to `INVESTIGATION`; `DOUBT` maps to `DOUBT`; `final_vote` and `reveal` map to `FINAL_THEORY`. The latter mapping only selects the release-plan coverage; it does not add or alter a Game lifecycle phase. Cumulative availability is the corresponding v0.49 coverage for that release phase.

```text
LOCKED GameScenarioTruth
        ↓
v0.53 Runtime Bootstrap
            ↓
Authoritative Runtime Snapshot
            ↓
future Phase Execution / Delivery
```

### v0.54 Player Evidence Projection

The Player read boundary is derived from the locked runtime snapshot:

```text
LOCKED GameScenarioTruth
        ↓
v0.53 Runtime Snapshot
        ↓
v0.54 Player Evidence Projection
        ↓
future Delivery Persistence
        ↓
future Realtime / UI
```

### v0.55 Player Evidence Delivery Persistence

Official delivery is persisted only after the v0.54 projection has admitted the evidence:

```text
LOCKED GameScenarioTruth
        ↓
Runtime Snapshot
        ↓
Player Evidence Projection
        ↓
v0.55 Delivery Persistence
        ↓
future Realtime
        ↓
future Player UI
```

The projection decides eligibility; the delivery record records execution. The database stores IDs, projection fingerprint, server-assigned Player/Game sequence, timestamp, and fingerprint. A `(game_id, player_id, evidence_id)` uniqueness constraint makes retries idempotent. RLS denies direct table access; staff/server delivery uses an authorized RPC, while the Player self-read RPC returns only that authenticated Player's own delivered IDs. Delivery does not imply read, acknowledgement, completion, or social circulation.

Players never receive the authoritative runtime snapshot. The projection contains only reference-only evidence IDs satisfying `ASSIGNED(table) ∩ RELEASED(current phase)`. It does not model social circulation, delivery, roles, truth authority, path metadata, or strength classifications. Authoritative Player membership and table assignment are required; seating is never inferred from profile data. Projection construction is deterministic and immutable, and role identity does not alter generic evidence eligibility.

### v0.56 Realtime Player Evidence Delivery

```text
Player Evidence Projection
        ↓
v0.55 Persisted Delivery
        ↓
v0.56 Realtime Transport
        ↓
future Player UI
```

Realtime notifies; persistence proves delivery. A committed delivery insert emits a private `player:<playerId>` Broadcast containing only delivery/evidence references and sequence/timestamp. The receive policy binds the topic to the authenticated Player's membership. Reconnects reload v0.55 self-read history; events are deduplicated by delivery ID and ordered by delivered sequence. No event is sourced directly from graph, distribution, release, runtime, truth, or role data.

### v0.58 Player-Safe Evidence Content

```text
GameScenarioTruth
        ↓
Runtime
        ↓
Player Projection
        ↓
Delivery
        ↓
Realtime
        ↓
Player-Safe Content Resolver
        ↓
Player UI
```

The evidence ID authorizes lookup only after the delivery boundary. A dedicated server/RPC resolver verifies the authenticated Player's own delivery and same-Game evidence, then returns immutable clue text and a content version. Internal FragmentGraph structure never crosses the Player boundary: strength, line, path, decisive dimension, lie sides, roles, and authority fingerprints are excluded. The resolver is deterministic and fails closed when an approved canonical content source is unavailable; it does not generate or persist a second copy of evidence truth.

### v0.59 Canonical Player Evidence Content

`PlayerEvidenceContent` is a private, immutable presentation derived from canonical fragment atoms. It is separate from `GameScenarioTruth` and never becomes a truth authority. Staff/server materialization renders short deterministic Italian text, persists one `(game, evidence, content version)` record, and rejects conflicting retries. The Player resolver first proves the authenticated Player's v0.55 delivery, then returns only `gameId`, `playerId`, `evidenceId`, text, content version, and content fingerprint. Direct table access remains denied by RLS.
### v0.71 V2 authority persistence/publication

The BBL V2 path uses the existing single authority slots with explicit version
and source discriminators:

```text
AuthoritativeGamePackageV2 (READY_FOR_PUBLICATION)
        ↓
canonical Catalog V2 + frozen Mission Blueprint
        ↓
GameScenarioTruthV2 (LOCKED)
```

V1 rows remain readable as V1. The V2 package snapshot, ten canonical evidence
entries and fifteen semantic mission definitions are persisted through Staff
RPC boundaries; raw package/truth/catalog tables remain deny-by-default. No
runtime consumer or Player projection is enabled by this milestone.
### v0.72 BBL runtime bootstrap and pre-live gate

The existing runtime bootstrap is source-aware. V1 PERSONALIZED authority keeps
its legacy adapter; BBL_SCENARIO V2 is adapted through the source-neutral
`InvestigationRuntimePlan`, frozen distribution/release plans, Catalog V2
reference and Mission Blueprint reference. The BBL adapter never fabricates a
Controlled Lie, CORE/DECOY or false atom pair and never exposes Secret/Motive.

`checkin_open → live` now accepts a BBL V2 package only when its package,
locked truth, lineage, ten-entry catalog, fifteen-entry blueprint, runtime,
distribution and release contracts all validate. The PostgreSQL gate remains
authoritative and fails closed; V1 validation is preserved unchanged. Runtime
bootstrap resolves eligibility only; it does not deliver Player evidence or
instantiate missions.

### v0.73 BBL evidence and mission runtime integration

BBL reuses the existing runtime boundaries: persisted Catalog V2 plus its frozen
release/distribution plans become the generic Player evidence projection and
then follow the existing delivery, content, realtime and UI path. A Mission
Blueprint entry becomes an existing `MissionInstance` proposal and must still
cross the approved Regia proposal flow before `brain_missions` activation.
The Staff release command does not recompute distribution or create a second
delivery store. Evidence and mission instructions remain separate.
### v0.73A — BBL table-target Missions

BBL scenario Missions use the existing `brain_missions` runtime with an explicit `target_table_id` when the frozen Blueprint target type is `TABLE`. The Player who owns the Mission is distinct from the target table; members of the target table are not recipients. Proposal approval, execution, outcome, expiry and `mission_state_changed` remain the existing lifecycle. Player projections resolve only `Tavolo N`, never table UUIDs or package metadata.
### v0.74 — BBL Final Theory V2

`BBL_SCENARIO` uses the existing final-vote phase and lock boundary, but its
answer is a structured WHO/WHAT/WHY theory. The immutable
`FinalTheoryBlueprintV2` is bound into the authoritative package fingerprint;
Player projections expose only safe labels and the Player's own selection.
`GameScenarioTruthV2` and role bindings remain the correctness authority, and
correctness is Staff-only until Reveal. Legacy `game_final_votes` is unchanged.
