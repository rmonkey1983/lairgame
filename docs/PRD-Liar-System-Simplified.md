# PRD — Liar System semplificato

**Prodotto:** A Cena Con Il Bugiardo  
**Stato:** proposta di prodotto; nessuna implementazione inclusa in questo step  
**Data audit:** 25 settembre 2026  
**Repository osservato:** `/Users/monkeyp_h/Desktop/Liar-System`

## 1. Sintesi

A Cena Con Il Bugiardo deve essere una esperienza sociale guidata, non un gioco da gestire continuamente sul telefono.

La web app ha tre compiti:

1. consegnare il minimo input necessario;
2. proteggere informazioni e identità segrete;
3. aiutare la Regia a capire quando intervenire.

Il comportamento desiderato è:

> **APRI. LEGGI. CHIUDI. PARLA.**

Il ritmo di riferimento è circa 30 secondi di smartphone seguiti da 10–15 minuti di interazione reale. Il prodotto deve portare le persone ad ascoltare, parlare, confrontare frammenti, sospettare, cambiare teoria, votare e scoprire.

## 2. Evidenze dal repository attuale

Il progetto non è da ricostruire da zero. Esiste già una base server-authoritative con PostgreSQL come source of truth, RPC come command layer, Broadcast Realtime come wake-up e React come presentation layer.

### 2.1 Player flow attuale

Il percorso implementato è `/play/:gameCode` → join anonimo → lobby → role reveal → briefing → discovery → comparison → pressure → deliberation → final vote → reveal/completed.

Sono già presenti:

- join concorrente e recovery dell’identità logica Player;
- assegnazione privata del ruolo e acknowledgement;
- contenuti per briefing, discovery, clue di tavolo, comparison e pressure;
- consegna privata di evidence con resolver Player-safe e Realtime di invalidazione;
- missioni attive con acknowledgement;
- final vote privato con candidato e confidence, lock server-side e storico;
- Final Theory V2 opzionale/compatibile con scelte WHO/WHAT/WHY;
- reveal Player-safe con Bugiardo, Complice, Capro Espiatorio, verità, controlled lie, votazione e risultati della teoria.

Limiti osservati:

- il Player Entry attuale raccoglie nickname, tavolo e posto, ma non esegue ancora il quick profile desiderato;
- il Player Terminal espone ancora concetti separati di missione, evidence, frammento di tavolo, confronto e pressione, quindi il percorso può risultare più lungo del necessario;
- la vista Player tratta il Capro Espiatorio come `investigator` nel ruolo esposto, proteggendone l’identità;
- non esiste una prima classe persistita di Table Theory;
- non è stata trovata una persistenza di feedback Player con fun, involvement, comfort, recommend/NPS e memorableMoment.

Il flow reale non include ancora `QUICK PROFILE` né `FEEDBACK`: il percorso target è una evoluzione del flow esistente, non una descrizione dello stato corrente.

### 2.2 Ruoli e Role Binding

Il dominio attuale supporta `LIAR`, `ACCOMPLICE`, `SCAPEGOAT` e `INVESTIGATOR`. Il Role Engine considera esposizione, partecipazione, stile sociale, strategia, distribuzione ai tavoli e gruppi già arrivati insieme.

La nuova direzione mantiene il sistema esistente. Non si riscrive il Role Binding senza una regressione concreta. Il Capro Espiatorio resta inconsapevole e deve essere trattato con vincoli di sicurezza e reveal non umiliante.

Il Bugiardo non riceve una storia completamente inventata: riceve la verità runtime, la dimensione del controlled lie e il motivo narrativo necessario a proteggerla, secondo il package/truth authority già validato.

### 2.3 Profiling

Il dominio contiene già `PlayerGameProfile` e `derivePlayerGameProfile`, con:

- `participationLevel`: low/medium/high;
- `exposureLevel`: low/medium/high;
- `socialStyle`: observer/balanced/expressive;
- `strategyPreference`: analytical/social/mixed;
- comportamento di arrivo e gruppi già conosciuti.

Il profilo è usato dai contratti di dominio per compatibilità delle missioni, scoring del Role Engine e valutazioni Brain. Tuttavia il flow live attuale non lo raccoglie: `PlayerEntryPage` invia solo codice, nickname, tavolo e posto; il comando SQL live `assign_game_roles` usa l’ordinamento deterministico dei Player e non riceve il profilo. Il PRD propone quindi di riusare il dominio, ma non deve dichiarare che il profiling guida già l’assegnazione live dei ruoli.

### 2.4 Missioni, hints ed evidence

Il catalogo legacy contiene missioni di osservazione, verifica, fiducia, condivisione, withholding, domande, protezione, influenza, alleanza e cambio teoria. Il catalogo BBL più recente contiene un Mission Blueprint semantico, separato dal runtime mutabile `brain_missions`, con 15 missioni S01 e validazioni di sicurezza.

Nel runtime reale una entry del Blueprint viene adattata a una missione `PROPOSED`, passa dal flusso di proposta/approvazione Regia e solo dopo può diventare una riga `brain_missions` attiva. L’owner può essere Player o, per le missioni BBL table-target, un Player con `target_table_id`; i membri del tavolo target non ricevono automaticamente la missione. La UI e i contratti Player mostrano ancora tipi legacy come `QUESTION_PLAYER`, `OBSERVE_PLAYER` e `CHANGE_THEORY`, non le tre categorie di prodotto.

La nuova direzione non elimina il bisogno di micro-input, ma ne cambia il significato di prodotto. Le missioni diventano tre famiglie:

| Nuova famiglia | Funzione | Esempio |
|---|---|---|
| `PROMPT` | avvia o orienta una conversazione | “Chiedi a qualcuno quale dettaglio gli sembra meno credibile.” |
| `INFORMATION` | consegna un frammento della storia | “Il luogo citato normalmente è chiuso la domenica.” |
| `DOUBT` | apre una interpretazione alternativa | “Qualcuno sembra conoscere un dettaglio mai raccontato pubblicamente.” |

Non esistono punti, monete, premi, completamento competitivo o obbligo di eseguire una performance. La consegna resta privata e server-authoritative; l’azione sociale avviene fuori dalla UI.

### 2.5 Information Incomplete

Il repository contiene già i mattoni tecnici del principio:

- `ScenarioInvestigationGraph` e percorsi WHO/WHAT/WHY;
- `ResilientEvidencePlan`;
- `TableEvidenceDistribution`;
- phased evidence release;
- catalogo Player-safe e delivery privata;
- route di comparison/pressure tra tavoli.

Questi contratti garantiscono struttura, lineage, sicurezza, rilascio parziale e delivery tecnica. Il runtime BBL attivo può materializzare `player_evidence_deliveries`, risolvere contenuto Player-safe e notificare il Player. Non esiste però una persistenza di “circolazione sociale”, lettura condivisa o confronto completato: i contratti non dimostrano da soli che le persone parleranno, che il frammento sia stato capito o che l’informazione abbia circolato davvero.

Il prodotto deve usare questi mattoni per distribuire frammenti complementari. Un singolo Player o tavolo può avere una teoria plausibile ma incompleta. Il significato pieno emerge confrontando persone e tavoli, mai acquistando o scambiando indizi tramite una economia.

### 2.6 Table Theory

Il repository contiene già `SuspicionDiary` Player-level con cronologia, `brain_suspicion_state`, `SuspicionGraph`, `TheorySnapshot`/theory history nei contratti post-game, `TableTopology`/metriche per tavolo e `FinalTheoryV2` Player-level con history append-only. Non esiste però una entità runtime persistita per la teoria condivisa del tavolo con storico: questi sistemi sono segnali o strutture riutilizzabili, non una Table Theory già pronta.

La nuova entità di prodotto dovrà registrare a checkpoint controllati dalla Regia:

- `gameId` e `tableId`;
- `suspectedPlayerId`;
- `confidence` 0–100;
- `reason` breve;
- `phase` e timestamp;
- versione/storico precedente.

Una revisione è una nuova entry, non una sovrascrittura. La domanda di prodotto è: “La vostra teoria è cambiata?”. La teoria serve alla Regia e al Brain per osservare concentrazione, stagnazione e cambi di interpretazione; non genera punti, ranking o premio.

### 2.7 Final vote e reveal

Il final vote attuale è già coerente con il nuovo design: voto individuale, target Player, confidence, lock, idempotenza, persistenza e storico. Va mantenuto il confine server-authoritative e non va sostituito da un nuovo meccanismo client-side.

Final Theory V2 è una estensione già presente che raccoglie WHO/WHAT/WHY e mantiene una history. Il redesign non la cancella: va trattata come capability compatibile da valutare nel percorso finale, senza rendere più complesso il journey base.

Il reveal resta guidato principalmente dall’MC. La web app supporta il momento mostrando, secondo autorizzazione:

- Bugiardo, Complice e Capro Espiatorio;
- verità, controlled lie e motivazione;
- evidence chiave;
- distribuzione dei voti e percentuale di identificazione corretta;
- confidence aggregate;
- cambi di Table Theory interessanti.

Oggi il resolver Player-safe del reveal restituisce ruolo, verità/controlled lie quando applicabili, vote target/correctness del Player e dati Final Theory; non restituisce ancora una distribuzione aggregata dei voti, una confidence aggregate, key evidence o cambi di Table Theory. La Control Room può leggere i voti Staff-side e il post-game può calcolare outcome/confidence distribution; la proiezione di reveal richiesta dal prodotto richiede quindi adattamento, non è già completa.

Non deve comparire uno scoreboard continuo né una classifica di giocatori.

### 2.8 MC / Control Room

La Control Room attuale ha game selector esplicito, overview, lifecycle, narrative phase, roster, ruoli, acknowledgement, evidence release, mission outcomes, final vote progress, Brain/Regia, eventi e danger zone.

La nuova gerarchia operativa proposta è:

1. game phase/state;
2. suspicion e concentrazione delle teorie;
3. Table Theory e cambi recenti;
4. partecipazione ed esposizione;
5. distribuzione/circolazione dell’informazione;
6. suggerimenti Brain.

Lo stato attuale della Control Room mostra già overview/phase, roster, tavoli, ruoli, acknowledgement, final vote progress, mission outcomes, evidence release, eventi e Brain. Non mostra ancora una Table Theory persistita né un read model specifico per evidence distribution/circolazione sociale; partecipazione e sospetto sono soprattutto metriche/decisioni Brain. La gerarchia sopra è quindi un adattamento della presentazione e dei read model esistenti, non una capability già disponibile.

Il MC resta autoritativo. Il Brain osserva e suggerisce; il MC può accettare, ignorare o rimandare. Nessun suggerimento deve modificare automaticamente verità, ruoli, autorizzazioni o voto.

### 2.9 Truth Seed, safety e ScenarioTruth

| Area | Stato reale | Decisione PRD |
|---|---|---|
| Truth Seed | Contratti di dominio v0.26–v0.40 per input, interpretation proposal, acceptance, confirmation, safety resolution e trusted material; nessun flow Player/UI/persistence SQL equivalente trovato | `EXISTING / REUSE` come pipeline pre-game opzionale; non è parte del Player journey live |
| Safety | Gate deterministico fail-closed nel dominio, con attestation/resolution; non è garanzia legale né ScenarioTruth | `EXISTING / REUSE`; non accorpare safety con truth o gameplay |
| Controlled Lie | Presente nella pipeline personalizzata legacy, con candidate `DRAFT`; la strada BBL `BBL_SCENARIO` non crea una bugia canonica e il payload può avere dimensione controlled lie nulla | `EXISTING / REUSE` solo per `PERSONALIZED`; `ADAPT` il copy per distinguere personalizzazione da scenario base |
| ScenarioTruth | Slot unico Game-scoped, immutabile dopo lock, con V1/V2 source/contract discriminator e gate pre-live PostgreSQL | `EXISTING / REUSE` come unica autorità |
| Authoritative package | V2 package, Catalog V2 e Mission Blueprint persistiti tramite RPC Staff; BBL runtime gate e delivery sono presenti | `EXISTING / REUSE`; non introdurre una seconda truth authority |

Il PRD non deve promettere che ogni partita abbia un Truth Seed o un Controlled Lie. Deve distinguere chiaramente `PERSONALIZED` da `BBL_SCENARIO`.

### 2.9.1 Suspicion, trust e post-game

`brain_trust_state` e `brain_suspicion_state` sono già persistiti tramite RPC Brain/Staff, con RLS deny-by-default. Il dominio contiene diary, graph, concentrazione, copertura, decisioni e metriche. Questi dati sono adatti a osservare segnali e a supportare Table Theory, ma non sono una teoria condivisa di tavolo e non vanno trasformati automaticamente in verità o risultato.

Il post-game attuale persiste `brain_snapshots`, `brain_decision_history`, final voting e mission outcomes. `brain.postgame.ts` calcola outcome, teoria, trust, partecipazione, tavoli, interventi, performance e qualità dati. Non esiste ancora il feedback Player richiesto.

### 2.10 Supabase, persistence e Realtime

L’invariante da conservare è:

`PostgreSQL → RPC/transaction → private Broadcast wake-up → authorized refetch → React`.

La migration `20260912204251_remove_auction_and_coin_v1.sql` è già un cut-over forward: rimuove dalla superficie attiva la fase `auction`, le funzioni Coin/Auction, le relative tabelle runtime e il saldo Coin dal Player projection. Le migration storiche precedenti restano nel repository per lineage e non vanno riscritte.

Esistono ancora riferimenti di compatibilità in migration/test/documentazione alla fase `auction` e ai file storici Coin/Auction, ma le constraint/runtime attive sono quelle post-cutover; questi riferimenti non sono una capability di prodotto attiva.

Le nuove capability devono seguire lo stesso modello: record append-only o versionati dove serve, RPC atomiche e idempotenti, RLS deny-by-default, Player limitato alla propria proiezione, Staff limitato al Game selezionato. Realtime deve soltanto segnalare un cambiamento; il contenuto della Table Theory, del feedback o della verità non va inserito nei payload Broadcast.

### 2.11 Matrice di audit per area

| Area | Classificazione | Evidenza/decisione |
|---|---|---|
| Architettura PostgreSQL → RPC → Broadcast → React | `EXISTING / REUSE` | Invariante documentata e implementata nei command/read boundaries |
| Auth anonimo Player, Auth Staff, RLS deny-by-default | `EXISTING / REUSE` | Join e Staff gate reali; non cambiare il confine |
| Join, recovery, game selector, lifecycle/phase | `EXISTING / REUSE` | Flow e comandi server-authoritative già presenti |
| Role Binding | `EXISTING / REUSE` + `ADAPT` | Quattro ruoli e Role Engine nel dominio; live SQL assignment deterministico e non profile-driven |
| Truth Seed / interpretation / safety | `EXISTING / REUSE` limitato | Dominio/pre-game; non è un flow live completo |
| ScenarioTruth V1/V2 e package authority | `EXISTING / REUSE` | Slot Game-scoped immutabile, gate pre-live e BBL V2 persistiti |
| Controlled Lie | `EXISTING / REUSE` limitato | Personalizzato legacy; non universale nel BBL scenario |
| Suspicion/trust/event/decision/Director/metrics | `EXISTING / REUSE` | Contratti e persistence Brain già presenti |
| Mission runtime | `EXISTING / REUSE` + `ADAPT` | `brain_missions`, approval, outcome, expiry, table target; copy/catalogo ancora legacy |
| Evidence graph, partial paths, distribution, release | `EXISTING / REUSE` | Struttura e delivery tecnica presenti; circolazione sociale non osservata |
| Player evidence delivery/content/realtime | `EXISTING / REUSE` | Delivery privata, resolver safe, wake-up e refetch |
| Table Theory condivisa | `NEW` | Nessuna tabella/RPC/UI di tavolo con target, confidence 0–100, reason e history |
| Quick Profile nel Player flow | `ADAPT / NEW integration` | Dominio profile esiste; input, persistenza e uso live mancano |
| Final vote target + lock + history | `EXISTING / REUSE` | Persistence e lock validi |
| Final vote confidence 0–100 | `ADAPT` | Oggi solo `LOW/MEDIUM/HIGH/null` in TS e SQL |
| Final Theory V2 | `EXISTING / REUSE` | Ultima risposta + history Player e Staff evaluation |
| Reveal Player-safe base | `EXISTING / REUSE` | Resolver reale; aggregate/key evidence/Table Theory non sono ancora nella proiezione |
| Reveal aggregato richiesto | `ADAPT` | Derivabile da Staff final voting/post-game, da progettare come projection autorizzata |
| Feedback post-game | `NEW` | Nessun contract/table/RPC/UI trovato |
| Coin/wallet/auction/bidding | `REMOVE FROM GAMEPLAY` + `DEPRECATE` residui | Cutover già eseguito; preservare migrations/history e rimuovere solo riferimenti runtime futuri |
| Scoreboard/leaderboard/reward accumulation | `REMOVE FROM GAMEPLAY` | Non introdurre; non risultano necessari ai flow attivi |

## 3. Direzione prodotto

### 3.1 Obiettivo

Ridurre la superficie digitale percepita mantenendo la profondità del sistema autoritativo. Ogni apertura del telefono deve produrre una informazione o una decisione comprensibile in pochi secondi.

### 3.2 Principi

- La conversazione è il gameplay principale.
- Una primary action per schermata.
- Un solo messaggio sociale alla volta.
- L’informazione incompleta crea bisogno di confronto.
- La partecipazione osservativa vale quanto quella espressiva.
- L’esposizione non deve essere imposta.
- Il Brain interviene raramente e con una ragione osservabile.
- La Regia vede dati utili, non una dashboard da amministratore generico.
- Nessun dato Player deve rivelare ruolo, verità o informazioni di altri Player.

## 4. Player journey proposto

### JOIN

Il Player apre il link/QR, inserisce il codice e un nome breve. Il join resta anonimo, concorrente-safe e recovery-safe.

### QUICK PROFILE

Massimo 3–4 domande, meno di 30 secondi. Le risposte devono rilevare soprattutto:

- quanto vuole partecipare;
- quanto vuole esporsi davanti agli altri;
- se preferisce osservare, analizzare o rompere il ghiaccio.

Il profilo non viene mostrato agli altri Player e non assegna un valore sociale alla persona.

### ROLE

Il Player riceve il ruolo in privato e lo conferma. Il Bugiardo riceve verità e controlled lie; Complice e Investigatori ricevono solo ciò che è autorizzato per il proprio ruolo. Il Capro Espiatorio resta inconsapevole.

### SESSION

La sessione è composta da brevi aperture della UI:

1. contesto iniziale;
2. un frammento o prompt;
3. una conversazione al tavolo;
4. eventuale confronto leggero tra tavoli;
5. nuova informazione o dubbio;
6. checkpoint Table Theory;
7. discussione finale.

La struttura ARRIVO → INTRO → PRIMO → TRA PRIMO E SECONDO → SECONDO → DOLCE è una grammatica di serata, non una sequenza hardcodata obbligatoria.

### FINAL VOTE

Ogni Player sceglie un sospettato e una confidence. Il contratto attuale supporta `LOW`, `MEDIUM`, `HIGH` o `null`, non una scala 0–100. Il voto è persistito, idempotente e lockato server-side; la RPC consente update prima del lock, mentre il PlayerShell/UI attuale evita una seconda submission dopo il primo voto. La scala 0–100 e l’eventuale modifica UI sono quindi `ADAPT`, non capability già presente.

### REVEAL

La Regia conduce il reveal. Il telefono mostra soltanto il supporto necessario al momento della scoperta.

### FEEDBACK

Un form di 20–30 secondi, preferibilmente dopo il reveal:

- `fun`: 1–5;
- `involvement`: 1–5;
- `comfort`: 1–5;
- `recommend`: raccomandazione/NPS;
- `memorableMoment`: testo breve opzionale.

Il feedback è separato dal punteggio di gioco e non cambia il risultato della partita.

## 5. Partecipazione ed esposizione

Il sistema deve supportare combinazioni indipendenti di:

| Partecipazione | Esposizione | Esperienza adeguata |
|---|---|---|
| bassa | bassa | osservare, ricevere evidence, annotare mentalmente, votare |
| bassa/media | media | verificare un dettaglio, proporre una teoria, parlare se desiderato |
| media/alta | alta | fare domande, collegare tavoli, raccogliere e condividere informazioni |

Il profilo dovrà orientare prompt/target e, solo se il futuro command flow lo autorizzerà, eventuali decisioni di assegnazione. Non deve etichettare il Player nella UI. Nessun percorso è presentato come inferiore.

## 6. Table Theory — requisito di prodotto

### Comportamento

La Regia apre il checkpoint in momenti narrativi scelti. Il tavolo registra una sola teoria corrente per checkpoint e conserva tutte le revisioni. La teoria non richiede consenso perfetto: rappresenta la migliore ipotesi condivisa in quel momento.

### Regole

- target obbligatorio e appartenente allo stesso Game;
- confidence intera 0–100;
- motivazione breve con limite di lunghezza;
- fase validata server-side;
- nessuna visualizzazione della teoria di un altro tavolo ai Player;
- Staff/Brain ricevono solo il read model autorizzato;
- retry identico idempotente;
- modifica successiva = nuova entry nello storico;
- lock finale indipendente dal voto individuale.

### Uso nel Brain

La Table Theory può alimentare segnali osservativi come:

- concentrazione sospetto troppo precoce;
- teorie ferme tra checkpoint;
- divergenza utile tra tavoli;
- assenza di teoria;
- cambi di teoria dopo una evidence.

Non può da sola provare chi è il Bugiardo né autorizzare una disclosure.

## 7. Information Incomplete — requisito di prodotto

Ogni scenario deve definire frammenti con significato locale e significato relazionale. Esempio:

- Tavolo A: “Il fatto è successo domenica.”
- Tavolo B: “Quel locale è chiuso la domenica.”

La distribuzione tecnica attuale deve rispettare:

- almeno due rotte logiche indipendenti quando il contratto scenario lo richiede;
- nessun tavolo con tutta la soluzione nelle fasi iniziali;
- almeno una connessione utile tra tavoli;
- rilascio progressivo di materiale non decisivo prima del decisivo;
- contenuto Player-safe, senza line/path/role metadata;
- nessun mercato, trading, asta, costo o premio.

Il sistema misura consegna e accessibilità tecnica, ma non dichiara che un’informazione sia stata capita o condivisa se non esiste una osservazione/persistenza che lo dimostri. “Confronto cross-table significativo” resta un requisito di prodotto da rendere osservabile, non una proprietà già provata da `TableEvidenceDistribution`.

## 8. Brain: OBSERVE MORE, INTERVENE LESS

### Da mantenere

Sono riutilizzabili, con i limiti descritti nell’audit, Truth Seed, interpretation, confirmation, safety, Controlled Lie, ScenarioTruth, Role Binding, Trust Graph, Suspicion Graph, Event Store, Decision, Director, post-game analysis, persistence, evidence graph, release plan e runtime bootstrap.

### Politica operativa

Il Brain produce una proposta solo con un segnale concreto, per esempio:

- suspicion concentration troppo precoce;
- tavolo inattivo;
- informazione critica non circolata;
- sbilanciamento di partecipazione;
- mismatch tra esposizione e prompt;
- teoria completamente stagnante.

Il Brain non crea una attività a ogni fase, non inventa evidence, non modifica la verità e non sostituisce il MC. La recommendation deve essere leggibile e basata su metriche/eventi osservati.

## 9. Cosa mantenere, semplificare, deprecare, eliminare

### Mantenere

- PostgreSQL, RPC, RLS, Auth anonimo Player e Auth Staff separato;
- Game selector esplicito e Control Room;
- Role Engine e ruoli attuali;
- Truth/Scenario authority e package immutabili;
- evidence delivery/projection e release plan;
- final vote, lock, history, confidence categoriale e reveal;
- Realtime privato come wake-up/refetch;
- audit, idempotenza, Error Boundary, recovery e test di sicurezza.

### Semplificare

- Player Terminal: una primary action e un input sociale per schermata;
- mission catalog: mapping progressivo verso `PROMPT`, `INFORMATION`, `DOUBT`;
- sessione: presentare il contenuto per momento sociale, non per sottosistema tecnico;
- Control Room: mettere phase, suspicion, Table Theory, partecipazione ed evidence distribution prima dei dettagli avanzati;
- finale: rendere il voto target + confidence il percorso base, mantenendo Final Theory V2 come capability compatibile finché non è approvato un diverso cutover.

### Deprecare tecnicamente, con passaggio controllato

- nomi e tipi missione centrati su reward o performance quando non servono al nuovo catalogo;
- viste e read model che espongono una fase o un concetto Auction ormai fuori dal gameplay;
- eventuali riferimenti UI residui a saldo, economia o completamento premiato;
- dipendenze di test dedicate a Coin/Auction, sostituendole con invarianti di informazione e decisione quando il nuovo runtime sarà implementato.

La deprecazione deve avvenire per additive migration/compatibility layer e rimozioni successive verificate. Non si modifica una migration già applicata.

### Eliminare dal gameplay e dalla UI

- BBL Coin e wallet;
- reward economici;
- aste, bidding e acquisto di indizi;
- scoreboard continuo e leaderboard;
- XP, badge, achievement, shop e nuove valute;
- chat, social feed e avatar complessi;
- attività obbligatorie che forzano esposizione pubblica;
- nuove superfici Realtime senza necessità autoritativa.

### Persistence storica da non cancellare subito

- migration storiche Coin/Auction e loro lineage;
- audit/eventi già registrati;
- eventuali snapshot o record storici necessari per audit e riproducibilità;
- contratti legacy ancora letti da test o tool di migrazione.

La migration di cut-over esistente dimostra il precedente corretto: togliere la capability dalla superficie attiva, conservando la storia del repository e senza cancellazioni distruttive non necessarie.

## 10. Impatto previsto per sottosistema

| Sottosistema | Impatto PRD | Decisione |
|---|---|---|
| Dominio | mapping semantico missioni, Table Theory, feedback contract | `ADAPT/NEW`; nessuna riscrittura di Role Binding/Truth |
| Database | eventuali tabelle/RPC per Table Theory, profile e feedback; nessun drop iniziale | `NEW` solo dopo contract; RLS e idempotenza |
| Player UI | quick profile, card sociali brevi, Table Theory, final confidence e feedback | `ADAPT/NEW`; mobile-first, una CTA |
| Control Room | read model per teorie, partecipazione, evidence distribution e reveal aggregate | `ADAPT`; MC autoritativo, Brain suggest-only |
| Brain | mapping missioni e segnali theory/table circulation | `REUSE/ADAPT`; osservazione prima dell’intervento |
| Persistence | history immutabile/additive per Table Theory, profile e feedback | `NEW`; niente dati segreti nei payload |
| Realtime | riuso di topic/wake-up autorizzati | refetch autorizzato, no payload autoritativo |
| Test | nuovi contratti, RLS/RPC, concurrency, journey e feedback | mantenere regressioni esistenti |
| Documentazione | aggiornare PRD/UX/domain/database dopo approvazione | questo file è il solo artefatto di questo step |

## 11. Acceptance criteria del nuovo prodotto

### Esperienza

- Il futuro flow Player può raccogliere il profilo in meno di 30 secondi e il Player può capire il prossimo passo senza dashboard.
- Ogni apertura Player ha una primary action e un testo breve.
- Una persona con partecipazione/esposizione bassa può contribuire senza essere forzata a parlare in pubblico.
- Una persona con partecipazione/esposizione alta può collegare tavoli e raccogliere informazioni senza diventare un moderatore obbligatorio.
- Il percorso reale privilegia 30 secondi di telefono e 10–15 minuti di interazione.

### Informazione e decisione

- Nessun valore Coin, wallet, reward, asta, bid, scoreboard o leaderboard appare nel gameplay nuovo.
- La distribuzione incompleta richiede almeno un confronto cross-table significativo per scenari che lo dichiarano.
- Nessun Player riceve una soluzione completa prima della fase autorizzata.
- Table Theory futura salva target, confidence 0–100, motivo, fase, timestamp e storico.
- Il final vote conserva target, confidence categoriale attuale, lock, history e idempotenza; 0–100 resta un adattamento esplicito.
- Il reveal mostra soltanto dati autorizzati e resta coerente con la truth authority.

### Regia e Brain

- La Control Room mette in primo piano phase/state, sospetti, Table Theory, partecipazione, distribuzione information ed eventuali suggestion Brain.
- Ogni suggestion Brain ha una ragione osservabile e può essere accettata, ignorata o rimandata dal MC.
- Brain e Realtime non diventano autorità di stato.

### Sicurezza e resilienza

- Player non può leggere teorie, feedback, ruoli o evidence di altri Player oltre alle proiezioni autorizzate.
- Retry, refresh, reconnect, doppio tab e submission duplicate non duplicano theory, vote o feedback.
- Le migration storiche non vengono riscritte e nessun dato storico viene cancellato senza requisito esplicito.
- RLS, RPC, audit e private Broadcast restano verificabili con test dedicati.

### Feedback

- Il Player può inviare il feedback in 20–30 secondi.
- Il feedback salva fun, involvement, comfort, recommend/NPS e memorableMoment opzionale.
- Il feedback è separato da voti, ruoli, punteggi e Brain decisioni live.
- La Regia/analisi può leggere solo un aggregato autorizzato o il record previsto dal contratto, mai dati personali non necessari.

## 12. Piano di evoluzione raccomandato

1. Approvare questo PRD come direzione, senza implementare ancora.
2. Fare un mapping contrattuale dettagliato tra missioni esistenti e `PROMPT/INFORMATION/DOUBT`.
3. Definire il contract domain-only di Table Theory e feedback.
4. Definire i read/write boundaries RPC, RLS, idempotenza e retention.
5. Integrare quick profile nel Player flow riusando il profilo già presente.
6. Integrare la prima vertical slice di Table Theory senza cambiare Role Binding, Truth authority o final vote.
7. Aggiornare Control Room e Brain con suggestion osservabili.
8. Eseguire test mirati, poi journey E2E e simulazione 30 Player.
9. Deprecare le capability legacy solo dopo aver verificato che nessun flow attivo ne dipenda.

## 13. Non obiettivi

Questo redesign non introduce:

- una nuova AI o una nuova authority;
- una nuova economia;
- trading o mercato degli indizi;
- chat o social feed;
- una riscrittura di Supabase, RLS, Role Binding, Reveal o final vote già validati;
- una timeline rigida hardcodata per ogni cena;
- nuove statistiche decorative;
- migrazioni distruttive o cancellazione immediata della storia tecnica.

## 14. Stato della decisione

Questo documento è un PRD di audit e direzione. In questo step non sono stati modificati codice, database, migration, test o UI. Le implementazioni successive devono essere autorizzate per sottosistema e mantenere le invarianti server-authoritative già presenti.
