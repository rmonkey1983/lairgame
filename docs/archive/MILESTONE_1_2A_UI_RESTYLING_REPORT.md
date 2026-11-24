# Milestone 1.2A — UI Restyling Report

Data: 2026-11-07  
Branch: `feature/table-scoring-v1`  
Scope: Player mobile-first e Regia desktop. Backend, migrazioni, RPC, RLS e formule di scoring non modificati.

## Protezione dello stato

Prima delle modifiche è stato creato uno snapshot verificabile dello stato locale:

`/Users/monkeyp_h/Desktop/liar-system-snapshots/1.2a-pre-20261107-160409`

Lo snapshot contiene stato Git, patch di worktree/index, elenco degli untracked, archivio del worktree e `SHA256SUMS`. Le modifiche già presenti nei tre harness TEST02 e gli artefatti QA precedenti sono stati preservati.

## Modifiche implementate

- `src/styles/globals.css`
  - superficie noir editoriale coerente con il format;
  - coppia tipografica esistente Playfair Display + DM Sans;
  - focus visibile, target touch minimi da 48px, feedback d'interazione e supporto `prefers-reduced-motion`;
  - Player centrato e leggibile su smartphone, header sticky, card di voto/scoring, offerte private, Reveal e stati di attesa;
  - Regia con topbar sticky, pannelli ad alta densità, gerarchia delle azioni e distinzione visiva delle azioni principali;
  - responsive verificato a 390x844, 844x390 e 1440x900.
- `src/pages/player/PlayerShellPage.tsx`
  - classifica finale resa come struttura semantica e leggibile;
  - mantiene punteggi, posizione e `tieGroup` restituiti dal server;
  - nessun vincitore inventato: il badge vincitore compare solo per `rank === 1`, mentre le parità sono indicate dal contratto esistente.
- `src/pages/player/PlayerRevealPanel.tsx`
  - classi di superficie per Reveal, fatti canonici e ruoli, senza cambiare dati o autorizzazioni.

Il logo ufficiale `/logo-ufficiale.png` è rimasto invariato. Non sono stati importati `.env`, token, storage state, trace o configurazioni OrbStack nel codice.

## Schermate coperte

La nuova superficie copre entry/ENTRA, Quick Profile tramite shell esistente, ruolo e offerte private, fasi investigative, evidenze, Table Theory, Final Vote, scoring, attesa, Reveal e classifica. La Regia mantiene il proprio flusso e riceve una gerarchia visiva più leggibile per fase, stato e comandi.

## Screenshot QA privati

Prima/dopo principali:

- Prima Player entry: `output/playwright/milestone-1-2a-before-player-entry.png`
- Dopo Player entry 390px: `output/playwright/milestone-1-2a-after-player-entry-390.png`
- Dopo Player intro 390px: `output/playwright/milestone-1-2a-after-player-intro-390.png`
- Prima Regia login: `output/playwright/milestone-1-2a-before-staff-login.png`
- Dopo Regia login 1440px: `output/playwright/milestone-1-2a-after-staff-login-1440.png`
- Dopo Player landscape: `output/playwright/milestone-1-2a-after-player-landscape.png`

Gli screenshot sono rimasti in `output/playwright/`, non tracciati e destinati al QA locale.

## Verifiche eseguite

### PASS

- Playwright browser smoke locale su `/play/TEST02` a 390x844, con apertura dell'entry form reale.
- Playwright browser smoke su `/admin/login` a 1440x900.
- Playwright responsive smoke landscape a 844x390.
- `scrollWidth === innerWidth` nei tre viewport verificati: nessun overflow orizzontale.
- `prefers-reduced-motion: reduce` applicato durante le catture.
- Test mirati Player/Regia: 33/33 PASS.
- Vitest completo: 109 file PASS, 3 file SKIP; 655 test PASS, 3 SKIP, 0 FAIL.
- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS.
- `npm run build`: PASS.

### SKIP / non rieseguiti in questa milestone

- Non è stata rieseguita una partita E2E completa con 8 Player Anonymous Auth e Staff: la richiesta 1.2A è di restyling e il runtime browser QA completo della 1.1G è stato mantenuto come evidenza precedente, non alterato.
- Non sono stati rieseguiti pgTAP, RLS/RPC, scoring, Reveal server-side o test di privacy: nessun contratto backend è cambiato in questa milestone.
- Non è stato creato un caso runtime nuovo di parità 20,00/20,00; la UI conserva il campo `tieGroup` già persistito dal backend e non calcola risultati nel client.

## Stato sicurezza e regressioni

Le modifiche sono solo di presentazione e classi semantiche. Non modificano Scenario Authority, ruoli segreti, Final Vote lock, RPC, RLS, autorizzazione Staff, pesi 70/20/10 o persistenza della classifica. La classifica continua a dipendere esclusivamente da `tableScoringResults` e dai campi server-side già esistenti.

## Schermate ancora incomplete

Non risultano blocchi visivi nelle schermate coperte. Restano da completare in un successivo ciclo, se richiesto, una prova browser live autenticata della partita completa sul runtime OrbStack e la cattura di una parità reale pubblicata; non sono state simulate nel frontend.

## Esito

**GO per il restyling UI e per la rifinitura grafica controllata.**

**GO condizionato** per dichiarare nuovamente validato il gameplay completo: serve una successiva esecuzione E2E autenticata nel runtime QA isolato, oltre alle evidenze 1.1G già esistenti. Nessuna modifica backend o database è stata richiesta o introdotta.
