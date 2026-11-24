# Milestone 1.2B — Rifinitura UX mirata

Data: 2026-11-07  
Repository: `/Users/monkeyp_h/Desktop/liar-system`  
Runtime: OrbStack, Supabase QA locale isolato

## Protezione

Snapshot verificabile creato prima delle modifiche:

`/Users/monkeyp_h/Desktop/liar-system-snapshots/1.2b-pre-20261107-173810`

Sono state preservate le modifiche locali già presenti. Nessun backend, database, RPC, RLS, gameplay o formula di scoring è stato modificato.

## Modifiche effettive

- `src/pages/player/PlayerEntryPage.tsx`
  - rimosso il secondo lockup testuale del brand;
  - mantenuti logo ufficiale, payoff e identificazione tavolo/posto.
- `src/pages/player/PlayerAvatarStep.tsx`
  - foto descritta come facoltativa senza ambiguità;
  - azione primaria alternativa resa esplicita: `Continua senza foto`.
- `src/pages/player/PlayerShellPage.tsx`
  - parità reale mostrata come `Tavoli vincitori`;
  - spiegazione esplicita che la posizione è assegnata dal server;
  - nessun vincitore sintetico nel client.
- `src/pages/player/PlayerRevealPanel.tsx`
  - verità e fatti del Reveal separati visivamente.
- `src/components/admin/RegiaDashboardGrid.tsx`
  - aggiunta area `Prossima azione consentita` con prerequisiti e stato operativo.
- `src/pages/admin/AdminGamePage.tsx`
  - comandi `Completa partita`/`Interrompi partita` distinguibili dalle azioni ordinarie.
- `src/pages/admin/AdminGamesPage.tsx`
  - capienza derivata da `table_count × 6`; corretto il caso reale TEST02 da `8/30` a `8/12`.
- `src/styles/globals.css`
  - gerarchia entry/profile/Reveal/Regia, contrasto e stati operativi coerenti con palette noir e due font esistenti.
- `src/pages/player/PlayerAvatarStep.test.tsx`
  - aspettativa aggiornata al nuovo contratto testuale dell’azione senza foto.

## Confronto prima/dopo

Prima: entry mostrava il logo ufficiale e un secondo titolo `A Cena Con Il Bugiardo`; il Quick Profile dava alla foto lo stesso peso delle azioni di prosecuzione; la dashboard non esponeva una card dedicata alla prossima azione; la classifica aveva titolo singolare anche con due tavoli a pari merito.

Dopo: entry usa il solo logo ufficiale con un’introduzione editoriale breve; `Continua senza foto` è un’azione primaria alternativa; Regia mostra fase, prossima azione, prerequisito e capienza coerente; Reveal dichiara `Tavoli vincitori` e `Parità reale` quando entrambi i risultati hanno posizione 1.

## Screenshot live

Cartella privata fuori dal repository:

`/Users/monkeyp_h/LIAR_SYSTEM_UI_REVIEW_1_2B`

- `01-player-entry-live-390.png` — Player entry live, 390×844.
- `02-player-quick-profile-live-390.png` — Quick Profile live, 390×844.
- `03-player-reveal-tie-live-390.png` — Reveal live, dati TEST02 reali, 390×844.
- `03b-player-leaderboard-live-390.png` — classifica live dopo scroll interno, 390×844.
- `04-staff-games-capacity-live-1440.png` — elenco Regia live, TEST02 `8/12`, 1440×900.
- `05-staff-dashboard-next-action-live-1440.png` — dashboard live con prossima azione e prerequisiti, 1440×900.
- `06-staff-publication-live-1440.png` — scoring 6/6 e classifica pubblicata, 1440×900.

Le schermate ruolo, missioni, evidenze e Final Vote non sono state dichiarate LIVE in questa milestone: la partita QA autorizzata era già in Reveal. Non sono stati eseguiti reset, avanzamenti artificiali o bypass. Le relative catture storiche restano quelle marcate `HISTORICAL` nella cartella 1.2A.

## Verifica

- Test mirati: **57/57 PASS**.
- Vitest completo: **655 PASS, 3 SKIP**, 109 file PASS e 3 SKIP.
- TypeScript: **PASS**.
- Lint: **PASS**.
- Build: **PASS**.
- Browser live Player: entry, Quick Profile, Reveal e classifica raggiunti con identità QA autorizzata.
- Browser live Regia: elenco partite, dashboard, prossima azione, capienza, scoring 6/6 e pubblicazione raggiunti.
- Viewport verificati: Player 390×844, Regia 1440×900; nessun overflow orizzontale nei percorsi catturati.

## Residui

Il warning di build sul chunk JavaScript superiore a 500 kB resta invariato e non è collegato a questa rifinitura. Per una verifica LIVE di ruolo, missioni, evidenze e Final Vote serve una nuova partita QA autorizzata; non è stata ricreata per non alterare la partita TEST02 esistente.

## Esito

**GO per la rifinitura UX mirata.**

**NON DICHIARATE LIVE** le schermate storiche non raggiungibili senza alterare lo stato della partita.
