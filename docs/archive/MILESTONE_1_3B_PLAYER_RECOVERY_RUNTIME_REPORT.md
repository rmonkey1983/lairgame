# Milestone 1.3B — Player Recovery Runtime

Data: 8 novembre 2026  
Branch: `feature/table-scoring-v1`  
Checkout: `/Users/monkeyp_h/Desktop/liar-system`

## Esito

**NO-GO per uso durante un evento reale.** Il contratto recovery supera il collaudo PostgreSQL dedicato, ma il percorso browser non dimostra ancora la ripresa della schermata Player dopo l’approvazione: la sessione resta su “Caricamento…” e registra warning `PLAYER_NOT_JOINED` durante richieste accessorie. Non dichiaro PASS ciò che non è stato verificato.

## Ambiente isolato

- Runtime: OrbStack, context `orbstack`.
- Probe Docker: `/_ping` e `/version` **3/3 HTTP 200**; `docker info` e `docker ps` **PASS**.
- Effimero: project ID `liar-recovery-13b-verified-20261108`.
- Porte: API `55921`, PostgreSQL `55922`, shadow `55920`; porte accessorie distinte.
- Migrazioni applicate da zero: **78**, incluse `20261107174748_player_recovery_v1.sql`.
- Servizi opzionali esclusi: Studio, Edge Runtime, Imgproxy, Mailpit, Logflare, Vector.
- Il solo ambiente effimero creato per il test è stato fermato dopo la prova. Container, volumi e partite QA preesistenti non sono stati modificati.

Risorse diagnostiche: macOS con 12 CPU, 16 GiB RAM, circa 48 GiB liberi; la VM OrbStack risultava ad alto carico CPU durante i probe, ma le API Docker erano operative.

## Correzioni dimostrate

Durante il test sono emersi e sono stati corretti soltanto difetti del recovery:

1. Qualificazione di `p.game_id` nella selezione Player della RPC Staff.
2. Qualificazione di `r.status` nell’update atomico di approvazione.
3. Uso di `extensions.gen_random_uuid()` per la generazione challenge locale.
4. Fixture pgTAP corretta per codici lunghi almeno 32 caratteri e accessi amministrativi eseguiti con `reset role`.
5. Assert reale sulla creazione challenge e sul campo audit `created_by`.

File interessati:

- `supabase/migrations/20261107174748_player_recovery_v1.sql`
- `supabase/tests/database/player_recovery_v1_test.sql`

Nessuna modifica a gameplay, scoring, RLS esistente, UI 1.2C o database remoto.

## pgTAP e sicurezza database

### PASS dedicati

`player_recovery_v1_test.sql`: **27/27 PASS**.

Verificati:

- RLS attivo sul ledger recovery.
- Nessun SELECT/UPDATE diretto per `anon` o `authenticated`.
- Challenge Staff creato tramite RPC reale e audit `created_by` persistito.
- Richiesta legata al nuovo `auth.uid()`.
- Approvazione atomica con lock e trasferimento del solo binding UID.
- Tavolo e posto preservati.
- Vecchio UID senza stato Player.
- Replay challenge rifiutato.
- Challenge scaduta rifiutata.
- Wrapper pubblici senza esecuzione anonima; implementazioni private `SECURITY DEFINER` nello schema `private`.
- Ledger recovery non pubblicato nella publication `supabase_realtime`.

### Suite completa

`supabase test db --local`: **955 assert enumerati**.

- Tutti i file risultano PASS salvo due fixture TEST02 già non autosufficienti da zero:
  - `test02_pressure_evidence_test.sql`: `SCENARIO_NOT_READY`, 26 subtest non completati.
  - `test02_reusable_authority_reset_test.sql`: 32 failure su 44, per authority/partita TEST02 non provisionata nel database fresco.
- Il recovery test è PASS nella suite completa.
- Delta rispetto alla baseline storica di 954: **+1 assert netto**. Il test recovery attuale contiene 27 assert; il conteggio globale differisce anche per il comportamento delle due fixture TEST02 abortite.

## Browser E2E

Tre context Playwright indipendenti: Player originale, nuovo Player e Staff.

### PASS

- Join Player originale tramite UI con Anonymous Auth.
- Login Staff reale.
- Selezione Player nella Control Room.
- Creazione challenge dalla UI Staff.
- Richiesta challenge dal nuovo dispositivo tramite UI Player.
- Approvazione Staff dalla UI.
- Persistenza database verificata: richiesta `APPROVED`, `replacement_auth_user_id` valorizzato e `players.auth_user_id` trasferito.

Screenshot privati: `/tmp/liar-recovery-13b-artifacts/`.

### NON PASS / APERTI

- La route `/play/:gameCode/session` resta su `Caricamento…` nel browser dopo l’approvazione.
- La schermata non dimostra ancora il recupero visibile di ruolo, tavolo, indizi o stato partita.
- L’old-account browser probe non può essere classificato PASS: la UI non arriva a uno stato finale esplicito.
- Replay/expiry sono PASS via pgTAP, non via browser.
- Concorrenza reale, Final Vote già bloccato e Realtime con canale Player aperto non sono stati completati via browser.

I warning browser includono richieste accessorie `PLAYER_NOT_JOINED`; non sono stati ignorati né trasformati in PASS.

## Regressione applicativa

- Vitest: **655 PASS, 3 SKIP**; 109 file PASS, 3 skipped.
- TypeScript: PASS.
- ESLint: PASS.
- Build Vite: PASS; resta il warning noto sul chunk >500 kB.
- `git diff --check`: PASS.

## Rischi residui

- Il trasferimento del binding applicativo non revoca token JWT già emessi dal vecchio Anonymous Auth; l’accesso server-side deve essere ricontrollato anche sui percorsi Player secondari.
- La UI recovery non effettua polling esplicito dell’approvazione e il resume sessione è ancora non dimostrato.
- La suite completa resta bloccata da fixture TEST02 che richiedono provisioning canonico prima del test.
- Realtime non espone il ledger recovery, ma va ancora verificato il comportamento di subscription Player già aperte dopo il trasferimento.

## Decisione

**NO-GO per recupero Player in evento reale.**

Percorso minimo prima del GO: correggere il caricamento post-approval nella sessione Player, aggiungere test browser per old UID/refresh/reconnect, eseguire replay/expiry/concorrenza con due browser e verificare Realtime; poi ripetere pgTAP completo con TEST02 provisionato correttamente.

Nessun commit, push, merge, deploy, reset di partite conservate o accesso remoto eseguito.
