# Milestone 1.1A — Browser E2E Report

Data: 2026-11-01  
Branch: `feature/table-scoring-v1`  
Runtime: OrbStack, Docker context `orbstack`  
QA clone: `/Users/monkeyp_h/liar-system-1.0br-runtime-qa-20261031-171110`

## Esito

**NO-GO per la chiusura completa dell’interfaccia Player/Regia.**

Il percorso reale Player e l’accesso Staff sono funzionanti fino ai gate applicativi successivi. Non è stato dichiarato PASS per Reveal/classifica: la selezione consensuale richiede più sessioni Player browser autentiche e non è stata aggirata con token, metadata o assegnazioni manuali.

## Correzione Anonymous Auth

La fixture TEST02 non crea più utenti email marcati artificialmente con `user_metadata.is_anonymous`.

Per ogni Player ora esegue `auth.signInAnonymously()` con la publishable key, verifica `user.is_anonymous === true`, e persiste l’UUID reale in `players.auth_user_id`. Lo Staff resta un utente email/password separato.

Verifica DB QA: tutti i Player TEST02 collegati a utenti Auth con `is_anonymous = true`; nessun Player fixture con identità email. La documentazione Supabase conferma che `signInAnonymously()` crea un utente autenticato distinto e che il claim anonimo deve essere verificato nelle policy/RPC.

## File modificati

Nel repository originale:

- `scripts/provision-test02-isolated.ts`: fixture Anonymous Auth reale, export della funzione di provisioning e risultato con UUID Player.
- `scripts/provision-test02-isolated.test.ts`: test harness per unicità delle identità anonime.
- `MILESTONE_1_1A_BROWSER_E2E_REPORT.md`: questo report.

Nel clone QA isolato è stata mantenuta la stessa correzione nella fixture e nel test harness. Non sono stati modificati repository originale diverso da quello autorizzato, backup o database remoti.

Le altre modifiche dirty preesistenti del repository originale sono state preservate. Snapshot iniziale salvato in `/tmp/liar-system-1_1a-snapshot-20261101/`.

## Runtime e provisioning

- Un solo `supabase db reset --local --yes --debug`, esclusivamente nel clone QA OrbStack.
- Reset riuscito; 75 migrazioni applicate.
- Provisioning canonico TEST02 riuscito con `test02-authoritative-v2.fixture.ts` e `test02-authoritative-v2.provisioning.ts`.
- API QA: `http://127.0.0.1:59421`; DB QA: porta `59422`.
- Dati sintetici; Docker Desktop, volumi e progetti diversi non toccati.

Il test di provisioning ripetuto su una fixture già popolata ha fallito con `TEST02_ISOLATED_FIXTURE_NOT_EMPTY`, come previsto dal gate anti-duplicazione; non è un errore Anonymous Auth.

## Browser E2E osservato

### Player — PASS parziale reale

Playwright ha verificato:

1. apertura `/play/TEST02`;
2. introduzione e pulsante `ENTRA`;
3. join con nickname, tavolo e posto tramite RPC reale;
4. redirect a Quick Profile;
5. avatar opzionale saltato tramite UI;
6. completamento delle tre scelte Quick Profile;
7. apertura della sessione Player `/play/TEST02/session`;
8. Player visibile in Control Room come connesso.

Il Player browser è stato creato con Anonymous Auth reale dal client applicativo; nessun account email o metadata usato per simulare l’anonimato.

### Staff/Regia — PASS parziale reale

Playwright ha verificato:

- login `/admin/login` con utente Staff persistente;
- redirect a `/admin/games`;
- apertura Control Room `/admin/games/TEST02`;
- lettura server-side di scenario, tavoli, roster e stato lifecycle;
- avvio lifecycle `checkin_open -> live` tramite comando UI autorizzato;
- avvio della selezione consensuale dei ruoli tramite comando UI.

RLS/RPC hanno impedito di avanzare senza completare la selezione consensuale. Questo è un gate funzionante, non un bypass da rimuovere.

## Non eseguiti / non dimostrati nel browser

- offerte private e conferme ruolo per tutti i Player;
- distinzione browser verificata Bugiardo/Complice/Capro Espiatorio/Investigatore;
- fasi Briefing, Scoperta, Confronto, Pressione e Deliberazione;
- missioni e indizi per tutti i Player;
- Table Theory, Final Vote, chiusura voto e Reveal;
- classifica finale tra tavoli;
- matrice completa di privacy pre-Reveal con più browser context;
- concorrenza/idempotenza scoring in browser.

Motivo: la fixture canonica pre-provisiona cinque Player con sessioni Anonymous Auth create dal harness Node, ma non espone credenziali o sessioni riutilizzabili al browser. Una sola sessione browser aggiuntiva è entrata correttamente come sesto Player; non è lecito trasformare questo in una partita completa con assegnazioni manuali o token iniettati. Serve un harness browser multi-context che crei le sessioni Anonymous direttamente nei browser e prepari il roster TEST02 senza alterare i gate.

## Verifiche codice

- Vitest mirati originali: **16/16 PASS** (`player.auth`, `table-scoring`).
- Lint ESLint: **PASS**.
- TypeScript/Vite build: **PASS**; presente solo warning non bloccante sulla dimensione chunk.
- pgTAP/RLS/RPC/scoring: baseline runtime precedente nel clone QA già riportata come PASS; non rieseguita dopo il solo cambio harness Auth, perché non sono cambiati contratti SQL/RPC.

## Problemi riproducibili

1. Il test di provisioning non è idempotente per design: su fixture già popolata restituisce `TEST02_ISOLATED_FIXTURE_NOT_EMPTY`.
2. Il flusso browser si ferma correttamente alla selezione consensuale se non sono disponibili sessioni browser reali per tutti i Player.
3. Il comando Playwright CLI iniziale aveva una sessione daemon preesistente non responsiva; una sessione nominata nuova ha eseguito correttamente il collaudo. Nessun impatto sul runtime Supabase.

## Stato sicurezza scoring

**Non regressivo, ma non ri-certificato browser end-to-end in questa milestone.** Lo scoring resta server-side e i precedenti test QA pgTAP/RLS/RPC/concorrenza risultano nel report 1.0B; questa esecuzione ha verificato il corretto ingresso autenticato e la separazione Player/Staff, non la pubblicazione finale in UI.

## Percorso raccomandato

Implementare nel solo harness QA un runner Playwright multi-context che usi `signInAnonymously()` nei contesti browser reali, compili il roster tramite RPC/UI autorizzati e completi la selezione consensuale. Poi ripetere privacy pre-Reveal, Reveal e classifica. Non usare token iniettati, utenti email marcati anonimi, reset aggiuntivi o assegnazioni manuali.

**GO:** autenticazione reale, join Player, Quick Profile, sessione Player, login Staff, Control Room e gate lifecycle/role-selection.  
**NO-GO:** partita completa browser, Reveal e integrazione definitiva della classifica nella UI.

