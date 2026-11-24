# Docker Desktop Stability Report

**Repository:** `/Users/monkeyp_h/Desktop/liar-system`  
**Data:** 12 novembre 2026, Europe/Rome  
**Scope:** diagnosi infrastrutturale read-only per Milestone 1.3D

## 1. Esito

Stato: **NO-GO per la ripresa dei test 1.3D**.

Docker Desktop è avviato, ma il daemon non è stabile: alcune richieste rispondono parzialmente, mentre `docker info`, `docker ps`, `docker stats` e richieste API equivalenti non terminano entro timeout brevi e ripetibili. Non è stata eseguita alcuna operazione distruttiva o di modifica dei container.

OrbStack non è stato usato. Il context selezionato è `desktop-linux`.

## 2. Diagnosi e causa probabile

### Versione e context

- Docker Desktop CLI: `4.98.0`.
- Docker Engine: `29.9.2`.
- Context attivo: `desktop-linux`, endpoint Docker Desktop.
- `docker desktop status`: stampa `Status running`, ma il processo non chiude entro 15 secondi.
- `docker --context desktop-linux info --format ...`: stampa i dati del daemon ma non chiude entro 15 secondi:
  - container totali: `70`;
  - container running: `63`;
  - CPU Docker VM: `12`;
  - memoria Docker VM: `8321814528` byte, circa 8 GiB.

### Diagnostica ufficiale

È stato eseguito `docker desktop diagnose` senza `--upload`. La raccolta locale è rimasta bloccata e non ha prodotto un report finale entro il timeout; il processo è stato interrotto dopo il salvataggio dei log locali.

Il log ufficiale `com.docker.diagnose.log` registra:

- `docker exec desktop-control-plane crictl ps -a`: `context deadline exceeded`;
- più richieste `docker ps` interne: `context deadline exceeded`;
- timeout su `MutagenGatherer` verso BackendAPI;
- raccolta di alcuni log Docker molto lenta.

### Log Docker locali

Nei log locali compaiono ripetutamente:

- `event streamer: error: EOF`;
- `write ... docker.sock: broken pipe`;
- richieste interne di telemetria `oom-kills`, con contatori osservati crescenti fino a `7`;
- nel log VM: `error mounting devtmpfs to /dev: device or resource busy` e numerosi processi reap.

Questi segnali sono coerenti con una VM Docker sotto forte pressione e con componenti API/event-stream che non riescono a completare le richieste. Il contatore `oom-kills` è un segnale diagnostico Docker, non una prova sufficiente per attribuire ogni terminazione a un singolo container.

### Causa probabile

La causa più probabile è il carico combinato di sei stack Supabase QA conservati, 70 container complessivi, una Docker VM che usa quasi tutta la CPU disponibile e spazio disco host ridotto. Il problema è infrastrutturale; non è stata trovata evidenza che richieda modifiche al codice Liar System.

## 3. Risorse macOS

Rilevazioni read-only:

| Risorsa | Evidenza |
|---|---|
| RAM fisica | 16 GiB |
| Memory pressure | 64% libera al momento della rilevazione |
| CPU | 12 core logici |
| Load average | `87.80 / 139.81 / 136.54` |
| CPU globale | 79.20% system, 18.25% user, 2.53% idle |
| Docker VM | circa 958.8% CPU, circa 7.0 GiB RSS, 41.9% memoria processo |
| Disco `/System/Volumes/Data` | 382 GiB usati, 55 GiB liberi, 88% |
| Docker VM configurata | 12 CPU, 8192 MiB RAM, 1024 MiB swap |
| Docker disk image configurata | 476802 MiB |
| Resource Saver | già abilitato |
| Kubernetes | disabilitato |

Non sono state cambiate impostazioni CPU, RAM, disco o Resource Saver.

## 4. Inventario container accessibile

Un singolo `docker ps -a` bounded ha restituito l’inventario, ma non ha chiuso entro il timeout. Tutti i 70 container osservati appartengono a questi progetti Compose con label Liar/Supabase:

| Progetto Compose | Totale | Up | Healthy | Unhealthy | Exited |
|---|---:|---:|---:|---:|---:|
| `liar-system` | 12 | 11 | 9 | 4 | 1 |
| `liar-system-1-0br-qa-20261031` | 10 | 9 | 8 | 3 | 1 |
| `liar-system-runtime-qa-20261031-121252` | 12 | 11 | 9 | 3 | 1 |
| `liar-system-scoring-qa-20261031` | 12 | 11 | 10 | 4 | 1 |
| `liar-system-scoring-qa-20261031-r2` | 12 | 11 | 10 | 4 | 1 |
| `liar-smart-role-v12-qa` | 12 | 10 | 9 | 3 | 2 |

Le categorie `Healthy`/`Unhealthy` sono quelle riportate dagli status Docker e possono includere container non `Up`; non vengono interpretate come somme mutuamente esclusive.

`docker stats --no-stream` non ha restituito dati entro 20 secondi. I consumi CPU/RAM per singolo container, quindi, restano **non disponibili**. Non sono stati fermati container sconosciuti o appartenenti ad altri progetti.

## 5. Interventi e autorizzazioni

- Codice Liar System: non modificato.
- Worktree esistente: preservato.
- Nessun commit, push, deploy o migrazione.
- Nessun `supabase start`, `reset`, `db reset`, `db push` o test DB.
- Nessun `docker system prune`.
- Nessuna eliminazione di container, immagini, volumi o database.
- Nessun reset/factory reset/clean-purge Docker Desktop.
- Nessun riavvio di Docker Desktop eseguito.
- Diagnostica ufficiale eseguita senza upload automatico; interrotta dopo timeout.
- Processi diagnostici e test runner avviati in questa sessione e rimasti bloccati sono stati terminati; non risultano runner Liar attivi al termine della rilevazione.

## 6. Stabilità finale API

**NON STABILE.**

La presenza di un output parziale da `docker info` non è sufficiente: il comando non termina normalmente, `docker ps` non chiude la sessione e `docker stats` scade. La condizione non è idonea per avviare Supabase o certificare test concorrenti/Realtime.

## 7. Proposta di carico ridotto

Non applicata automaticamente.

Prima di spegnere qualsiasi stack serve una mappa autorizzata di ownership e volume. Per la finestra QA 1.3D la proposta è:

1. scegliere un solo progetto Compose QA dedicato e isolato per la prova;
2. mantenere attivi soltanto i servizi necessari al percorso Player/Staff: database, Auth, REST/Kong, Realtime e Storage se richiesto dal flusso;
3. valutare lo spegnimento controllato dei servizi accessori Studio, analytics, vector, edge runtime, pg-meta e inbucket solo dopo aver verificato la configurazione Supabase dello stack scelto;
4. lasciare intatti gli altri cinque progetti e tutti i volumi, senza `prune`;
5. non avviare automaticamente altri stack QA durante la sessione.

Il Resource Saver è già attivo. La riduzione più importante è il numero di stack simultanei; non è raccomandato aumentare CPU/RAM prima di liberare il carico.

## 8. Recupero controllato richiesto

La diagnosi e i log sono stati salvati localmente. Il normale riavvio singolo di Docker Desktop è il prossimo intervento proporzionato, ma richiede autorizzazione perché interromperà i 63 container attualmente segnalati come running e le eventuali operazioni attive.

Dopo autorizzazione verrà eseguito una sola volta `docker desktop restart`, seguito da verifiche bounded su:

- `docker --context desktop-linux info`;
- `docker --context desktop-linux ps`;
- health dei soli servizi QA autorizzati;
- assenza di nuovi timeout API.

Se il problema persiste dopo quel singolo riavvio, non verranno eseguiti altri tentativi automatici: il caso resterà bloccato per analisi Docker Desktop/host più approfondita.

## 10. Stato dopo il riavvio autorizzato

**Riavvio eseguito una sola volta:** `docker desktop restart` alle 18:02 CET circa. Il comando ha restituito `Starting Docker Desktop` con exit code `0`.

### Verifiche API

- Context confermato: `desktop-linux`.
- `/_ping` via socket Docker Desktop: `OK` entro 10 secondi.
- API `/version`: risponde con Docker Desktop `4.99.0`, Engine `29.9.3`, API `1.56`.
- Rispetto alla diagnosi pre-restart (`4.98.0`/`29.9.2`), la versione osservata dopo il riavvio è `4.99.0`/`29.9.3`; non è stato eseguito alcun comando di update dall’agente.
- API `/info`: risponde con `70` container, `63` running, `7` stopped.
- API `/containers/json?all=1`: risponde entro il timeout; l’output è stato limitato per non registrare command/env sensibili.
- I comandi CLI `docker info`/`docker ps` stampano i dati ma continuano a non chiudere entro il watchdog. La stabilità è quindi **migliorata a livello API, ma non completamente risolta a livello CLI**.

### Risorse dopo il riavvio

- Load average: `51.56 / 50.31 / 63.44`.
- Memory pressure: `66%` libera.
- Disco dati: `383 GiB` usati, `55 GiB` liberi, `88%`.
- Docker VM: circa `956.7%` CPU e `8.08 GiB` RSS nel campione post-restart.
- Configurazione invariata: 12 CPU, 8192 MiB RAM, 1024 MiB swap.

Il carico è inferiore rispetto alla rilevazione precedente, ma resta molto alto; non è stato cambiato alcun limite di risorse.

### Stack ripartiti automaticamente

Tutti i sei progetti Compose sono ripartiti automaticamente. Il conteggio è rimasto invariato: 70 container totali, 63 running. Health aggregata osservata dopo il riavvio:

| Progetto | Totale | Up | Healthy | Unhealthy | Exited |
|---|---:|---:|---:|---:|---:|
| `liar-system` | 12 | 11 | 10 | 4 | 1 |
| `liar-system-1-0br-qa-20261031` | 10 | 9 | 8 | 2 | 1 |
| `liar-system-runtime-qa-20261031-121252` | 12 | 11 | 10 | 5 | 1 |
| `liar-system-scoring-qa-20261031` | 12 | 11 | 10 | 4 | 1 |
| `liar-system-scoring-qa-20261031-r2` | 12 | 11 | 10 | 5 | 1 |
| `liar-smart-role-v12-qa` | 12 | 10 | 9 | 5 | 2 |

I consumi per-container ora sono leggibili. Nel campione, i carichi principali sono distribuiti su `studio`, `realtime`, `analytics` e `storage` di più stack; esempi osservati: fino a circa 69% CPU per un Realtime e circa 66% CPU per Analytics, con centinaia di MiB di memoria per servizio. Non è stata applicata alcuna decisione di stop sulla base di questi soli dati.

### Stack candidati a rimanere spenti

Per il solo QA 1.3D, e salvo conferma dell’ownership dei volumi, i candidati a essere esclusi dal runtime sono gli ambienti storici/non necessari rispetto allo stack scelto:

- `liar-system` — ambiente base;
- `liar-system-runtime-qa-20261031-121252` — runtime QA storico;
- `liar-system-scoring-qa-20261031` — scoring QA storico;
- `liar-system-scoring-qa-20261031-r2` — seconda variante scoring;
- `liar-smart-role-v12-qa` — QA smart-role storico.

`liar-system-1-0br-qa-20261031` è il candidato più vicino alla baseline QA Liar disponibile, ma non viene dichiarato automaticamente come ambiente autorizzato per 1.3D. Nessuno stack è stato fermato: serve una successiva autorizzazione esplicita per mantenere un solo progetto attivo e lasciare intatti gli altri cinque.

## 11. Decisione operativa dopo il riavvio

Il riavvio singolo è stato eseguito senza perdita o cancellazione osservata, ma l’obiettivo finale di un solo stack attivo **non è ancora applicato** per rispettare il vincolo di autorizzazione separata allo stop. I test 1.3D restano sospesi finché:

1. viene autorizzato lo stop controllato dei cinque stack non scelti;
2. il progetto QA da mantenere è identificato senza ambiguità;
3. le API CLI Docker terminano normalmente, non solo gli endpoint HTTP;
4. il carico host scende a un livello compatibile con pgTAP, Realtime e Playwright concorrenti.

## 12. Mappatura per lo stop controllato autorizzato

La richiesta di stop è stata valutata, ma **non applicata** perché l’ambiente da conservare non può essere identificato con certezza come quello usato per Recovery 1.3C.

### Evidenza repository e Recovery 1.3C

- Il checkout corrente è `/Users/monkeyp_h/Desktop/liar-system`.
- `supabase/config.toml` dichiara `project_id = "liar-system"` e porte base `54321`–`54327`.
- Il report 1.3C documenta invece un database effimero separato con workdir `/tmp/liar-recovery-13c-FTnB751m`, creato per il run e poi arrestato.
- Nessuno dei sei container DB attuali ha label o workdir `liar-recovery-13c-FTnB751m`.

### Stack attuali

| Compose project | Supabase workdir label | Porte host osservate | Volume DB | Network | Policy |
|---|---|---|---|---|---|
| `liar-system` | `/Users/monkeyp_h/Desktop/liar-system` | API/Kong `54321`, DB `54322`, Studio `54323`, Mail `54324`, Analytics `54327` | `supabase_db_liar-system` | `supabase_network_liar-system` | `unless-stopped` |
| `liar-system-1-0br-qa-20261031` | `/Users/monkeyp_h/liar-system-1.0br-runtime-qa-20261031-171110` | API/Kong `58421`, DB `58422`, Studio `58423`, Mail `58424` | `supabase_db_liar-system-1-0br-qa-20261031` | `supabase_network_liar-system-1-0br-qa-20261031` | `unless-stopped` |
| `liar-system-runtime-qa-20261031-121252` | `/Users/monkeyp_h/liar-system-runtime-qa-20261031-121252` | API/Kong `55421`, DB `55422`, Studio `55423`, Mail `55424`, Analytics `55427` | `supabase_db_liar-system-runtime-qa-20261031-121252` | `supabase_network_liar-system-runtime-qa-20261031-121252` | `unless-stopped` |
| `liar-system-scoring-qa-20261031` | `/Users/monkeyp_h/liar-system-scoring-runtime-qa-20261031-160000` | API/Kong `56421`, DB `56422`, Studio `56423`, Mail `56424`, Analytics `56427` | `supabase_db_liar-system-scoring-qa-20261031` | stack-specific | `unless-stopped` |
| `liar-system-scoring-qa-20261031-r2` | `/Users/monkeyp_h/liar-system-scoring-runtime-qa-20261031-161500` | API/Kong `57421`, DB `57422`, Studio `57423`, Mail `57424`, Analytics `57427` | `supabase_db_liar-system-scoring-qa-20261031-r2` | stack-specific | `unless-stopped` |
| `liar-smart-role-v12-qa` | `/tmp/liar-smart-role-v12-qa.AWFU8E` | API/Kong `55321`, DB `55322`, Mail `55324`, Analytics `55327` | `supabase_db_liar-smart-role-v12-qa` | stack-specific | `unless-stopped` |

Ogni stack usa un volume DB e una rete Supabase nominati separatamente; non è stata rilevata una dipendenza cross-stack nei label/ispezioni disponibili. Le dipendenze esterne applicative non possono essere provate senza avviare test o leggere dati applicativi, operazioni escluse in questa fase.

### Decisione

- Stack mantenuto attivo in modo definitivo: **nessuno selezionato**.
- Stack fermati: **0/5**.
- Container prima della decisione: **70 totali, 63 running**.
- Container dopo la decisione: **70 totali, 63 running**.
- Volumi/immagini/database: invariati.
- Restart policy: non modificata.

Per procedere in sicurezza serve indicare quale stack storico, se uno di questi, è autorizzato a rappresentare il QA 1.3D. In alternativa va creato un nuovo ambiente effimero isolato, ma ciò non è stato fatto perché la richiesta vieta di avviare nuovi ambienti.

## 13. Consolidation attempt — 12 novembre 2026

La consolidazione autorizzata è stata avviata con il solo context `desktop-linux`, ma **nessun container è stato fermato**.

### Precondizioni verificate

- Nessun processo attivo di test runner, `supabase`, migrazione, backup, `pg_dump`, `psql`, Compose, pull o build.
- Gli esatti project/workdir/porte dei cinque stack storici erano già mappati nella sezione 12.
- Il main stack `liar-system` non è stato incluso nei target di stop.

### Blocco operativo

Il listing Docker globale via socket (`/containers/json?all=1`) è scaduto dopo 20 secondi senza risposta. Le successive ispezioni individuali dei container DB storici sono anch’esse scadute. Non è stato quindi possibile ottenere gli ID completi in una finestra Docker affidabile e non è stato sicuro costruire la lista di stop.

Per rispettare il vincolo operativo, non sono stati eseguiti `docker stop`, retry indefiniti, riavvii o comandi alternativi di arresto. I container restano invariati:

- prima: 70 totali, 63 running;
- dopo: non modificati, conteggio non ricertificabile durante il blocco API;
- volumi, immagini, database e restart policy: non modificati.

### Compatibilità QA locale

Verifiche eseguite senza contattare il database:

- `supabase/config.toml` del repository principale: `project_id = "liar-system"`, porte `54321`–`54327`;
- ultima migrazione locale: `20261107174748_player_recovery_v1.sql`;
- migration recovery presente e contenente le RPC `create_player_recovery_challenge`, `request_player_recovery`, `approve_player_recovery` e `list_player_recovery_requests`;
- test pgTAP recovery presente in `supabase/tests/database/player_recovery_v1_test.sql`.

Non è stato possibile verificare quali migrazioni siano applicate allo stack principale, né interrogare Auth/RLS/RPC runtime, perché ciò richiederebbe API/DB Docker responsivi. Nessuna migrazione è stata applicata e nessun reset è stato eseguito.

### Stato finale

- Stack principale mantenuto: non modificato, non ricertificato durante il blocco.
- Cinque stack storici fermati: **0/5**.
- CPU/RAM post-stop: non applicabili, perché nessuno stop è avvenuto.
- API Docker: **non stabile** durante la fase di identificazione finale.
- Test 1.3D: non avviati.

Prossimo passo sicuro: ripristinare la responsività del daemon con un intervento Docker Desktop autorizzato separatamente, quindi ripetere una sola enumerazione bounded, ottenere gli ID completi e applicare `docker stop` esclusivamente ai cinque project label già mappati.

## 14. Consolidamento eseguito — 13 novembre 2026

La manutenzione autorizzata è stata completata senza operazioni distruttive.

### Stack fermati

Sono stati fermati con `docker stop --timeout 10` soltanto i container attivi appartenenti a questi cinque project label:

| Stack | Container attivi fermati | Container già exited lasciati invariati |
|---|---:|---:|
| `liar-system-1-0br-qa-20261031` | 9 | 1 |
| `liar-system-scoring-qa-20261031-r2` | 11 | 1 |
| `liar-system-scoring-qa-20261031` | 11 | 1 |
| `liar-system-runtime-qa-20261031-121252` | 11 | 1 |
| `liar-smart-role-v12-qa` | 10 | 2 |
| **Totale** | **52** | **6** |

Gli ID completi sono stati ottenuti dal listing Docker prima dello stop e usati come target espliciti. Due refusi iniziali di ID (`b4a28a5b2e2` e `01ac352fdb40`) hanno prodotto `No such container` senza modificare alcun container; gli ID verificati corretti (`b4a0a28a5b2e` e `01ac352f0095`) sono stati poi fermati e verificati come `exited`.

Lo stack conservato è esclusivamente `liar-system`; il suo container DB è `9f462ce9cdcd` e non è stato incluso in alcun comando di stop.

### Prima e dopo

| Misura | Prima | Dopo e monitoraggio |
|---|---:|---:|
| Container totali | 70 | 70 |
| Container running | 63 | 11 |
| Container stopped/exited | 7 | 59 |
| Project Compose running | 6 | solo `liar-system` |
| Docker API `/_ping` | responsiva ma instabile in precedenza | 3/3 `OK` |
| Docker Engine | 29.9.3 | 29.9.3 |
| Docker VM CPU | circa 957% | campione finale circa 194% |
| Docker VM RSS | circa 8.1 GiB | campione finale circa 6.7 GiB |
| Load average macOS | circa `51.56 / 50.31 / 63.44` | `9.04 / 20.03 / 17.93` |
| Memory pressure libera | circa 66% | circa 64% |

Il campione CPU è istantaneo e può oscillare; il calo strutturale è confermato dal passaggio da 63 a 11 container running. Dopo 20 secondi gli stack storici sono rimasti a `running=0`.

### Stack principale

Gli 11 container attivi di `liar-system` risultano `running`; DB, Studio, pg-meta, Storage, Realtime, Inbucket, Auth, Kong, Vector e Analytics risultano healthy. REST risponde tramite API ma non espone un healthcheck Docker valorizzato.

Probe read-only riusciti:

- Docker `/_ping`: `OK` tre volte consecutive;
- Docker `/info`: `Containers=70`, `ContainersRunning=11`, `ContainersStopped=59`;
- Auth health su `127.0.0.1:54321`: HTTP 200;
- REST root su `127.0.0.1:54321`: HTTP 200;
- Storage status su `127.0.0.1:54321`: HTTP 200;
- PostgreSQL `127.0.0.1:54322`: `accepting connections`.

### Compatibilità Recovery 1.3D

Lo stack principale **non è compatibile con Recovery 1.3D allo stato attuale**:

- la migration locale `20261107174748_player_recovery_v1.sql` esiste nel repository;
- `supabase migration list --local` mostra la migration locale senza corrispondente migration remota/applicata;
- nel database principale `public.player_recovery_requests` è assente;
- le quattro RPC pubbliche Recovery (`create_player_recovery_challenge`, `request_player_recovery`, `approve_player_recovery`, `list_player_recovery_requests`) risultano assenti.

La verifica è stata read-only. Non sono state applicate migration, non è stato eseguito `db push`, non è stato eseguito reset e non sono stati modificati dati.

Piano sicuro differito: mantenere questo stack principale intatto e creare, solo con autorizzazione separata, un singolo ambiente QA pulito con volume/network/porte distinti; applicare le migration da zero, provisionare TEST02 canonico e usare quello per 1.3D. Non usare `supabase db reset` sul database principale.

### Prevenzione riavvio simultaneo

Le restart policy osservate sui cinque stack sono `unless-stopped`. Lo stop manuale mantiene normalmente i container fuori avvio automatico ai successivi restart Docker, mentre `docker compose up` o un avvio esplicito può riattivarli. Non sono state cambiate policy.

Prevenzione proposta, non applicata:

1. lasciare i cinque stack in stato stopped;
2. non eseguire `docker compose up` nelle loro workdir storiche;
3. usare solo il project `liar-system` per il lavoro quotidiano;
4. prima di ogni futuro restart Docker, verificare `docker ps` e l’elenco dei project running.

## 15. Stato finale e rischi residui

- Un solo stack Supabase operativo: `liar-system`.
- Dati degli altri cinque stack preservati in container/volumi; nessun volume rimosso.
- Docker e Supabase principali rispondono stabilmente nei probe effettuati.
- Il Mac è significativamente meno carico, ma il disco dati resta all’89% con circa 51 GiB liberi.
- Recovery 1.3D non è avviabile sul DB principale senza una migration QA separata/autorizzata.
- Test 1.3D non eseguiti.

## 9. Test Milestone 1.3D

Non eseguiti in questa diagnosi: Final Vote, replay, concorrenza, revoca vecchio UID, canali Realtime già aperti, pgTAP, Playwright a tre browser, lint/build runtime. Non viene dichiarato alcun PASS per questi gate.

## Problemi residui

1. Docker daemon/API non termina in modo stabile.
2. Sei stack Supabase Liar/QA sono simultaneamente presenti; molti servizi risultano `unhealthy`.
3. Docker VM utilizza circa 7 GiB RSS e quasi 10 core equivalenti di CPU.
4. Il disco dati macOS è all’88%, con 55 GiB liberi.
5. Consumi per-container non acquisibili finché `docker stats` non torna stabile.
6. Il report ufficiale `docker desktop diagnose` non ha completato la raccolta entro il timeout, sebbene il relativo log locale sia stato acquisito.
