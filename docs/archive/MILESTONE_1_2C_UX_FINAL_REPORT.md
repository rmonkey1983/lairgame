# Milestone 1.2C — UX final corrections

Data aggiornamento QA: 8 novembre 2026, chiusura QA 1.2C  
Branch: `feature/table-scoring-v1`  
Repository: `/Users/monkeyp_h/Desktop/liar-system`

## Esito

Le correzioni frontend sono state implementate senza modificare database, migrazioni, RPC, RLS, Scenario Authority, Liar Brain, Final Vote o scoring.

Stato: **GO per codice UX e superfici Player pubbliche; NO-GO per approvazione browser completa**, perché il runtime autorizzato OrbStack/API non è disponibile. Nessun riavvio, reset o modifica dati eseguito.

## Chiusura QA 1.2C — probe OrbStack

- OrbStack risultava già avviato al controllo (`/Applications/OrbStack.app/.../OrbStack`); nessun nuovo avvio è stato eseguito.
- Context attivo: `orbstack`; socket presente: `/Users/monkeyp_h/.orbstack/run/docker.sock`.
- L’API non è però operativa: `docker --context orbstack info` e `docker --context orbstack ps` non restituiscono risposta entro timeout controllato.
- Tre probe indipendenti dell’endpoint `/_ping` sul socket Unix hanno restituito timeout dopo circa 3 s, senza risposta HTTP.
- Processo OrbStack presente, ma daemon/VM Docker non responsivo. Causa concreta della mancata verifica LIVE: **runtime OrbStack avviato ma API Docker bloccata/non pronta**.
- Nessun riavvio aggiuntivo, reset, prune, cancellazione o uso di Docker Desktop per i test.

Con runtime non responsivo, verifica LIVE chiusa senza tentativi ulteriori.

## QA browser 1.2C-QA — 8 novembre 2026

### Runtime e isolamento

- Context Docker corrente: `desktop-linux`.
- Context `orbstack` presente ma non operativo: socket `/Users/monkeyp_h/.orbstack/run/docker.sock` assente; `docker --context orbstack version` fallisce con `connect: no such file or directory`.
- Processo OrbStack non rilevato.
- Docker Desktop risponde, ma non è stato usato: non è il runtime QA autorizzato per questa verifica.
- `supabase status` identifica l’istanza locale del checkout come `project_id=liar-system` su porte 54321–54324; stato non promosso a evidenza OrbStack.
- Endpoint locali osservati rispondere su Docker Desktop: REST/Auth/Storage `200`; nessuna operazione mutante eseguita.
- Nessun reset, prune, cancellazione o riavvio.

### LIVE verificato

Browser reale, Vite locale, dati pubblici senza autenticazione/backend:

- ingresso Player: `08-player-entry-live-320x720-20261108.png`, `08-player-entry-live-375x812-20261108.png`, `08-player-entry-live-390x844-20261108.png`;
- form ingresso dopo `ENTRA`: `09-player-form-live-320x720-20261108.png`, `09-player-form-live-375x812-20261108.png`, `09-player-form-live-390x844-20261108.png`.

Probe DOM a 390×844: `scrollWidth=390`, `clientWidth=390`, `overflowX=false`; errori console livello error: 0.

Queste catture confermano layout responsive e percorso pubblico; non confermano Quick Profile reale, Reveal/classifica o Control Room.

### Non eseguito / storico

- Quick Profile con `Continua senza foto`: NON ESEGUITO LIVE; il percorso richiede Auth/backend.
- Classifica scorrevole, parità e più tavoli vincitori: NON ESEGUITI LIVE.
- Control Room 1440×900, Danger Zone, stato `Classifica pubblicata` e prerequisiti: NON ESEGUITI LIVE.
- Nessun nuovo screenshot autenticato è stato generato in questa chiusura: il runtime non ha superato i probe API.
- `03-quick-profile-nonverified-390.png` resta fallback non verificato.
- File con nome `HISTORICAL` restano riferimenti 1.2B, non prove della 1.2C.

## Protezione

Snapshot creato prima degli interventi:

`/Users/monkeyp_h/Desktop/liar-system-snapshots/1.2c-pre-20261107-210026`

Include HEAD, status, patch worktree/index, elenco file non tracciati, archivio worktree e checksum SHA-256. Nessun commit, push, merge, deploy o reset di partita.

## Correzioni applicate

### P0 — Classifica Player

- Il contenuto scrollabile `.player-app-main` ora riserva spazio di coda dinamico con `env(safe-area-inset-bottom)`.
- `scroll-padding-bottom` protegge l’ultima riga anche con footer e barra mobile.
- La soluzione non dipende da un margine fisso o da una sola altezza viewport.
- Parità e più vincitori restano gestiti dai dati server-side già presenti.

### P1 — Comandi irreversibili Regia

- `Completa partita` e `Interrompi partita` sono stati rimossi dai controlli operativi Dashboard/Esperienza.
- Sono disponibili solo nella route `Danger zone`, ora presentata come `Operazioni irreversibili`.
- La sezione esplicita archiviazione, interruzione e reset e chiarisce che Reveal/pubblicazione restano nell’area Esperienza.
- Le conferme e le RPC esistenti sono rimaste invariate.

### P1 — Classifica pubblicata

- Prima della pubblicazione resta visibile solo l’azione consentita con prerequisiti e numero di risposte mancanti.
- Dopo la pubblicazione il pulsante viene sostituito da un indicatore non interattivo `Classifica pubblicata`.
- Il risultato continua a essere mostrato esclusivamente da `tableScoringResults` restituito dal server.
- Nessun doppio click o comando aggiuntivo è esposto dall’interfaccia pubblicata.

### P2 — Quick Profile/avatar

- Avatar ridotto da 7rem a 5.25rem.
- Area preview ridotta senza rimuovere fotocamera o galleria.
- `Continua senza foto` è la prima scelta visiva e resta sempre disponibile con target minimo 48px.
- Nessun permesso fotocamera è richiesto per continuare senza foto.

## File modificati in questa milestone

- `src/pages/admin/AdminGamePage.tsx`
- `src/pages/admin/AdminGamePage.test.tsx`
- `src/components/admin/RegiaDashboardGrid.tsx`
- `src/pages/player/PlayerAvatarStep.tsx` e relativo stile già in `src/styles/globals.css`
- `src/styles/globals.css`

Le altre modifiche già presenti nel worktree sono state conservate.

## Test automatici

- Vitest completo: **655 PASS, 3 SKIP**, 109 file passati, 3 skipped.
- Test mirati Admin/Player/avatar: passati dopo l’aggiornamento delle aspettative al nuovo percorso `Danger zone`.
- TypeScript: PASS.
- ESLint: PASS.
- Build Vite: PASS.
- `git diff --check`: PASS.
- Warning build già noto: chunk JavaScript oltre 500 kB.

## Browser e screenshot

Cartella: `/Users/monkeyp_h/LIAR_SYSTEM_UI_REVIEW_1_2C`

### LIVE

- `01-player-entry-live-320.png`
- `01-player-entry-live-375.png`
- `01-player-entry-live-390.png`
- `02-player-entry-form-live-320.png`
- `02-player-entry-form-live-375.png`
- `02-player-entry-form-live-390.png`

Le schermate LIVE mostrano l’ingresso reale e il form dopo ENTRA. Sono stati verificati layout responsive, assenza di overflow orizzontale e percorso «Hai perso la sessione?».

### NON VERIFICATO

- `03-quick-profile-nonverified-390.png` è una cattura del fallback senza backend disponibile, non una validazione del Quick Profile.
- Quick Profile reale, Reveal/classifica e Control Room non sono stati raggiunti LIVE in questa sessione.
- Non sono stati usati dati fittizi per simulare quelle schermate.

### HISTORICAL

Restano disponibili come riferimento, ma non sono evidenza LIVE di questa milestone, gli screenshot in `/Users/monkeyp_h/LIAR_SYSTEM_UI_REVIEW_1_2B`, inclusi Reveal/classifica e Regia pubblicata.

## Problemi residui

- OrbStack risultava non raggiungibile: socket `/Users/monkeyp_h/.orbstack/run/docker.sock` assente. Il runtime non è stato riavviato.
- Navigando il fallback `/play/TEST02/profile`, Vite ha registrato un errore console HMR `Duplicate export of 'YoutubeLogoIcon'`; la build di produzione resta PASS e il simbolo non è trovato nel codice sorgente corrente. Da verificare separatamente quando il runtime QA sarà operativo.
- La non sovrapposizione della classifica è coperta dal layout/CSS e dai test statici, ma non è stata confermata su Reveal LIVE alle tre larghezze perché TEST02 non era raggiungibile.

## GO / NO-GO

**GO** per codice UX, test automatici e schermate Player pubbliche.  
**NO-GO** per approvare definitivamente la Milestone 1.2C-QA: OrbStack è avviato ma il daemon/API non risponde. Servono prima `docker --context orbstack info`, `ps` e `/_ping` stabili; solo dopo si possono catturare LIVE Quick Profile, Reveal/classifica e Control Room.
