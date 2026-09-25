# Domain Model

## Regole comuni

Ogni entità ha ID stabile, timestamp e audit minimo. Stato critico è server-authoritative. Versioni pubblicate sono immutabili. Relazioni sottostanti assumono ownership del Game e RLS coerente.

| Entity | Responsabilità, lifecycle, relazioni, invarianti |
|---|---|
| Event | Contenitore commerciale; draft→scheduled→completed/aborted; contiene Games; non contiene segreti player. |
| Game | Istanza live; draft→ready→checkin_open→live→paused/completed/aborted; punta a Event e ScenarioVersion; lifecycle unico. |
| GameTable | Tavolo; setup→active→closed; appartiene Game; capienza e assegnazioni coerenti. |
| Player | Identità anonima del partecipante; joined→active→finished; appartiene Game/Table; auth_user_id unico. |
| TruthSeed | Input opzionale del Player per un solo Game; submitted/declined, consenso corrente obbligatorio per un racconto, nessuna inferenza o normalizzazione nel dominio v0.26. Safety/eligibility v0.27 è separata e fail-closed. |
| TruthSeedInterpretationProposal | Proposta v0.35 non trusted derivata dal solo racconto di un TruthSeed: fingerprint della sorgente, safety signals proposti e atomi con provenance. Non accetta atomi, non contiene il testo raw e non è ScenarioTruth. |
| TruthSeedInterpreter | Porta v0.36 per un interprete non trusted; l'implementazione OpenAI produce soltanto una proposta v0.35 validata strutturalmente. Non è autorità di safety, truth o gameplay. |
| TruthSeedInterpretationAcceptance | Gate v0.37 separato e deterministico: verifica la catena sorgente e classifica ogni atomo proposto come `AUTO_ACCEPTABLE`, `CONFIRMATION_REQUIRED` o `REJECTED` usando soltanto registry e provenance; non rende l'atomo authoritative. |
| TruthSeedConfirmation | Risoluzione v0.38 delle decisioni esplicite del proprietario del Truth Seed; produce atomi trusted con origine `AUTO_ACCEPTED` o `PLAYER_CONFIRMED`, senza modificare safety, proposta o `ScenarioTruth`. |
| PlayerSafetyAttestation / TruthSeedSafetyResolution | v0.39 attestazione esplicita e breve del proprietario più risoluzione deterministica dei segnali AI: `SAFETY_CLEARED_FOR_PIPELINE`, `SAFETY_REVIEW_REQUIRED` o `SAFETY_BLOCKED`. Riusa l'eligibility v0.27; non è verità, pubblicazione o approvazione legale. |
| TrustedTruthMaterial | v0.40 bridge immutabile tra atomi trusted/safety clearance e logica deterministica: riferisce Game, Player, TruthSeed, fingerprint, provenance e safety/eligibility. Non modifica TruthSeed, non è ScenarioTruth; l'adapter Core Lie è disponibile solo per eligibility `ELIGIBLE`. |
| ControlledLieCandidate | Candidate `DRAFT` derivata da un solo TruthAtom eleggibile; conserva atomo vero/falso con una sola mutazione di valore e non è ancora ScenarioTruth. |
| PreGameScenarioDraft | Draft immutabile compilata da una candidate e da uno slot scenario esplicito; riferisce scenario base, slot e Player sorgente senza assegnare ruoli. |
| PersonalizedScenarioCandidate | Candidate pre-game immutabile ottenuta quando il draft lega il Player sorgente al ruolo LIAR tramite il Role Engine esistente; non assegna né pubblica ruoli e conserva il fallback non personalizzato. |
| InvestigationLine | v0.41 modello immutabile `CORE_LINE` o `DECOY_LINE`: la CORE lega la candidate selezionata, il solo ControlledLieCandidate `DRAFT` e i fatti trusted dello stesso Player/Game; la DECOY usa solo fatti trusted di un diverso Player potenziale Capro Espiatorio, senza bugia o assegnazione di ruolo. |
| InvestigationPair | v0.41A lega CORE e DECOY dello stesso Game da Player diversi; conserva `decisiveDimension` come semantic key del TruthAtom originale del Controlled Lie e classifica le dimensioni sovrapposte. Una collisione sul valore falso decisivo è rifiutata; il pair non dichiara solvibilità. |
| FragmentGraph | v0.42 grafo immutabile da InvestigationPair, con riferimenti strutturati HARD/SOFT/NOISE e EvidencePath di almeno due frammenti; nessun testo narrativo o assegnazione tavoli, nessun claim di giocabilità completa. |
| ResilientEvidencePlan | v0.43 piano immutabile derivato dal FragmentGraph: valida almeno due combinazioni decisive distinte, tutte composte da frammenti esistenti e dello stesso Game/dimensione; calcola l'intersezione delle rotte per rilevare `criticalFragmentIds`. Stati: `RESILIENT`, `INSUFFICIENT_REDUNDANCY`, `SINGLE_POINT_OF_FAILURE`, `INVALID_GRAPH`; solo `RESILIENT` è pronto per una futura valutazione di distribuzione e non prova la giocabilità fisica ai tavoli. |
| TableTopology | v0.44 sessione immutabile a 5 tavoli, capacità pianificata 30 Player e 6 per tavolo; registra soltanto gli ID tavolo, senza assegnare Player o posti individuali. |
| TableEvidenceDistribution | v0.44 assegna riferimenti di frammenti a tavoli e verifica che ogni percorso decisivo richieda scambio tra tavoli e che almeno un percorso sopravviva alla rimozione di ciascun tavolo. `PLAYABLE_DISTRIBUTION` indica resilienza strutturale, non comportamento umano o circolazione reale degli indizi. |
| LiveGameRuntimeSnapshot | v0.53 snapshot immutabile derivato prima dalla `LOCKED GameScenarioTruth`; conserva solo riferimenti alle strutture validate e ai frammenti rilasciati nella fase corrente. Non crea o modifica verità, assegnazioni, distribuzione o consegne Player. |
| PersonalizedPreGameResult | Risultato orchestrato v0.31: `PERSONALIZATION_READY`, `PERSONALIZATION_UNAVAILABLE` con stage/reason e scenario base disponibile, oppure `INVALID_INPUT`; non è stato live. |
| ScenarioIntegrityResult | Valutazione v0.32 deterministica (`SOLVABLE`, `UNSOLVABLE`, `INSUFFICIENT_INFORMATION`) su fatti/vincoli strutturati; non modifica candidate, scenario o `ScenarioTruth`. |
| PersonalizationCandidatePool | Vista aggregata v0.33 per un Game: yield per stage, riferimenti sanitizzati, candidate pronte e decisione `PERSONALIZATION_AVAILABLE`/`FALLBACK_REQUIRED`; non contiene dati narrativi o sensibili. |
| PersonalizationCandidateSelection | Selezione v0.34 deterministica di una sola candidate `SOLVABLE` dal pool; può rispettare preferenze scenario esplicite e usa un tie-break sugli ID. Non valuta Player o qualità narrativa e non pubblica `ScenarioTruth`. |
| StaffMember | Identità persistente e membership; invited→active→revoked; accesso solo via membership attiva. |
| Scenario | Identità format; draft→published→retired; possiede versioni; non muta versione usata. |
| ScenarioVersion | Snapshot contenuto; draft→published→retired; una volta published immutabile; Game punta a una sola versione. |
| ScenarioFact | Fatto canonico strutturato (`factId`, kind, chiave semantica, valore discriminato, fonte e visibilità). I BBL Scenario usano riferimenti `ScenarioFactRef` e `SCENARIO_SECRET_RECONSTRUCTION` (WHO/WHAT/WHY), senza richiedere una versione falsa canonica; fonti ammesse: scenario statico, evento role-bound, evento confermato dal sistema, circostanza autorizzata. |
| ScenarioInvestigationGraph downstream contracts | Contratti dominio v0.67B0: `ScenarioResiliencePlan`, `ScenarioDistributionPlan`, `ScenarioReleasePlan` e unità informative source-neutral. Supportano copertura WHO/WHAT/WHY, percorsi indipendenti, distribuzione cross-audience, ambiguità SCAPEGOAT e rilascio cumulativo; non contengono CORE/DECOY o Controlled Lie. |
| ScenarioInvestigationGraph S01 | Implementazione dominio v0.67B: graph deterministico costruito solo da `ScenarioFactRef`, con derivazioni tipizzate, Path A access/authorization, Path B information advantage, validazione fail-closed, indipendenza, sicurezza di rilascio e adapter `InvestigationRuntimePlan` BBL. Non persiste, pubblica o consegna contenuto. |
| ScenarioPlayerEvidenceBlueprint | Blueprint v0.67C: proiezione player-safe italiana delle unità S01, con identità semantica separata dalla presentation copy, lineage `ScenarioFactRef`, esposizione cumulativa verificata sul contenuto e readiness rispetto a `ScenarioDistributionPlan`; non è persistence/delivery. Il piano v0.67B corrente non passa ancora la readiness SCAPEGOAT. |
| AuthoritativeGamePackageV2 / GameScenarioTruthV2 | Contratti v0.67B1 versionati: una union discriminata `PERSONALIZED`/`BBL_SCENARIO` mantiene un solo package e un solo slot truth per Game. Il core usa lineage, role binding, `InvestigationRuntimePlan`, piani distribution/release, catalog reference e fingerprint; il payload specifico conserva Controlled Lie legacy oppure ScenarioFacts/Secret/Motive/Reconstruction. V1 resta immutato e interpretabile. |
| BblScenarioRuntimeSnapshot | v0.72 adapter runtime source-aware: proietta solo fase di release, unità informative eleggibili, riferimenti di distribuzione/release/catalogo/mission blueprint e role bindings. Non contiene Secret, Motive, contenuto raw o consegne Player. |
| RoleAssignment | Ruolo segreto Player/Game; assigned→active→revealed; un Player e ruolo V1 unico per Game; reveal controllato. |
| MissionTemplate | Missione di scenario; draft→published; riferita a version; non contiene assegnazione runtime. |
| MissionInstance | Missione assegnata; pending→delivered→acknowledged/completed; Player può vedere solo propria. |
| ClueTemplate | Indizio versionato; draft→published; visibility e condizioni definite; immutabile in uso. |
| ClueDelivery | Consegna runtime; locked→unlocked→delivered; target e unlock atomici; privata per destinatario. |
| Vote | Voto privato; draft→submitted→confirmed; un Player/round, no edit dopo conferma. |
| VoteResult | Snapshot immutabile; pending→finalized→revealed; creato dopo close; non ricalcolato retroattivamente. |
| TimelineEvent | Evento operativo/narrativo ordinato; append-only; sequence per Game monotona. |
| GameDirective | Comando/istruzione Regia; draft→published→expired; audience e phase obbligatorie. |
| GameLog | Audit operativo; append-only; actor, action, target, result, correlation obbligatori. |

## State separation

Lifecycle Game e narrative phase (`lobby`, `role_reveal`, `briefing`, `discovery`, `comparison`, `pressure`, `deliberation`, `final_vote`, `reveal`) sono assi distinti. Transizioni valide, autorizzazioni e preconditions restano da formalizzare in Milestone 1.

## LIAR BRAIN v0.52A — GameScenarioTruth authority

`ScenarioVersion` is reusable immutable template/source content. `GameScenarioTruth` is the single immutable, Game-scoped runtime truth slot (`UNIQUE(game_id)`). Both base scenarios and future personalized packages use the same `game-scenario-truth-v1` shape. Base authority preserves `source_scenario_version_id`; personalized authority can carry package, Controlled Lie, decisive-dimension, and investigation references. Only `LOCKED` rows are authoritative for runtime use. v0.52B will define the package-to-lock publication boundary; this foundation does not publish packages.

Current migration risk: existing UI/RPC paths read generic `scenario_versions` fields for briefing/discovery/table content. They remain template reads until a future runtime integration routes truth reads through `GameScenarioTruth`; no broad caller rewrite is included here.

## LIAR BRAIN v0.59A — Canonical Player Evidence Catalog

`CanonicalPlayerEvidenceCatalog` è un artefatto immutabile di presentazione derivato dal `InvestigationPair` e dal `FragmentGraph` già validati, prima che la persistenza conservi soltanto riferimenti. La catalogazione associa `(game_id, evidence_id)` a testo Player-safe deterministico e conserva fingerprint di contenuto, sorgente, catalogo e FragmentGraph.

Il catalogo non è una seconda autorità di gioco: `GameScenarioTruth` resta l'unica autorità della verità runtime; il catalogo contiene esclusivamente la proiezione linguistica sicura di evidenze già autorizzate. La persistenza package/catalogo è atomica, privata e immutabile. Il vecchio percorso di testo freeform v0.59 è rimosso/fail-closed; resolver, delivery e UI Player restano fuori da questo milestone.
| AuthoritativeGamePackageV2 persistence | v0.71 Staff-only immutable snapshot of the READY BBL package, Catalog V2 lineage and Mission Blueprint semantics; shares the V1 package slot without reinterpreting V1 rows. |
| GameScenarioTruthV2 persistence | v0.71 single Game truth slot, source `BBL_SCENARIO`, contract `game-scenario-truth-v2`, atomically published as `LOCKED`; no runtime/UI consumer is enabled yet. |
| FinalTheoryBlueprintV2 | Scelte semantiche versionate WHO/WHAT/WHY, immutabili e incluse nella lineage del package BBL; le risposte corrette restano invisibili al Player. |
| FinalTheoryV2 | Una ricostruzione Player strutturata con revisione prima del lock; valutazione separata per WHO, WHAT e WHY. |
