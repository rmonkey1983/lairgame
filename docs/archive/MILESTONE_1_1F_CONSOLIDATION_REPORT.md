# Milestone 1.1F — Consolidation Report

Data: 2026-11-07
Repository: `/Users/monkeyp_h/Desktop/liar-system`
Branch: `feature/table-scoring-v1`
Runtime QA: OrbStack, Docker context `orbstack`

## Decisione

**GO tecnico per il consolidamento locale e la regressione SQL/frontend.**
**NO-GO per certificare il full E2E 8 Player sul checkout consolidato.**

Il codice è stato integrato in quattro tranche locali, senza push, merge su main, deploy o database remoto. Il full E2E non è stato dichiarato PASS: la fixture canonica permanente crea 5 Player, mentre il percorso 1.1D richiede 8 Player. Il browser smoke ha riprodotto il conflitto sul primo posto (`Posto già occupato`) e si è arrestato prima della partita.

## Protezione

Snapshot completo del checkout principale, inclusi file non tracciati non ignorati:

`/tmp/liar-system-pre-1.1f-20261107-141347/`

Contiene archivio del worktree, patch staged/unstaged, manifest e `SHA256SUMS`. Il worktree precedente dell’utente è stato preservato; i report, output e `.playwright-cli/` preesistenti sono rimasti non staged.

## Commit locali

1. `b1759ac` — `sql: consolidate scoring and player-safe reveal`
2. `74b2d40` — `ui: add player final scoring flow`
3. `f2d2ef9` — `ui: gate reveal and publish leaderboard`
4. `1121ab9` — `qa: add isolated TEST02 harness and scoring coverage`

Staging sempre esplicito. Nessuna credenziale, storage state, trace, screenshot, log o configurazione OrbStack è inclusa nei commit.

## File integrati

### Backend, scoring e sicurezza

- `src/domain/game/table-scoring.ts`
- `src/domain/game/table-scoring.test.ts`
- `src/domain/player/player.final-scoring.ts`
- `src/domain/player/player.reveal.ts`
- `src/domain/session/staff.game.read.ts`
- `scripts/provision-test02-isolated.ts`
- `supabase/migrations/20261031154032_scoring_final_answers_and_publication.sql`
- `supabase/migrations/20261101105718_final_scoring_player_safe_options.sql`
- `supabase/migrations/20261107130000_v2_player_reveal_compatibility.sql`
- `supabase/seed.sql`, con grant minimi al client service-role locale per la fixture isolata

### UI Player/Regia

- `src/pages/player/PlayerFinalScoringPanel.tsx`
- `src/pages/player/PlayerShellPage.tsx`
- `src/pages/admin/AdminGamePage.tsx`
- `src/components/admin/RegiaDashboardGrid.tsx`
- `src/styles/globals.css`

### Test e harness

- `src/pages/admin/AdminGamePage.test.tsx`
- `src/pages/player/PlayerFinalVotePanel.test.tsx`
- `supabase/tests/database/final_theory_v2_test.sql`
- `scripts/provision-test02-isolated.test.ts`
- `scripts/test02-browser-harness.mjs`

La correzione del test avatar è asincrona e contrattuale: l’aspettativa ora attende la signed URL reale (`waitFor`), senza indebolire il comportamento applicativo.

## Database QA effimero

Checkout effimero derivato dal repository principale consolidato:

`/tmp/liar-system-1-1f-main-qa-5Pm1vM`

Project ID: `liar-system-1-1f-main-qa-20261107`
Porte: API `65421`, DB `65422`, SMTP `65424`, OrbStack context `orbstack`.

Verifiche:

- 77 migrazioni applicate da zero;
- `supabase db reset --local --yes` eseguito solo sul runtime effimero;
- provisioning canonico Anonymous Auth riuscito dopo l’integrazione dei grant minimi;
- TEST02: 1 game, 2 tavoli, 5 identità Anonymous, 1 package V2, 1 truth, 8 contenuti evidence;
- nessun database remoto toccato.

Il primo provisioning ha riprodotto `TEST02_GAME_MISSING`: il seed originale non concedeva al client service-role locale `SELECT` su `games`, né i privilegi minimi di fixture su `players`, `staff_members` e `game_postgame_archives`. La correzione è stata limitata a quei grant nel seed locale; il reset effimero successivo e il provisioning sono passati.

## pgTAP e sicurezza

**PASS — 50 file, 954/954 assert.** La baseline non cambia.

Controlli mirati sul runtime consolidato:

- Reveal V2 pre-Reveal: `UNAVAILABLE`;
- wrapper pubblico `load_my_final_reveal_v2_compat`: `SECURITY INVOKER`;
- implementazione privilegiata solo in schema `private`;
- `anon` senza EXECUTE, `authenticated` con EXECUTE;
- package/truth/catalog authority presenti;
- RLS/RPC, Final Vote, scoring, freeze e gate Reveal coperti dalla suite PASS.

Il risultato è server-authoritative: il Player invia risposte, il server valida e calcola; il client non scrive risultati tavolo.

## Frontend

- Vitest: **109 file PASS, 655 PASS, 3 SKIP**;
- TypeScript `npx tsc --noEmit`: **PASS**;
- lint: **PASS**;
- build: **PASS**;
- warning non bloccante: chunk JS principale circa 747 kB.

Skip giustificati:

1. prova runtime S01 authoritative V2 opt-in;
2. prova runtime S01 BBL v073b opt-in;
3. provisioning TEST02 reale, opt-in tramite `RUN_ISOLATED_TEST02=1` per evitare side effect nel run generico.

## E2E consolidato

**NON ESEGUITO fino a Reveal/classifica; smoke iniziale FAIL per precondizione fixture.**

Il browser smoke ha usato il checkout consolidato servito su porta temporanea e un runtime QA effimero. Il primo Player ha incontrato il messaggio UI `Posto già occupato`; il trace si è arrestato aspettando `/profile`. Il DB è rimasto con i 5 Player del provisioning canonico. Non sono stati creati sostituti, non sono stati scritti ruoli o risposte via SQL e non sono stati riutilizzati storage state del clone.

Di conseguenza non sono certificati sul checkout consolidato:

- 8/8 Final Vote;
- 6/6 scoring answers;
- scoring server-side pubblicato;
- freeze, Reveal e classifica dopo refresh;
- Staff E2E completo.

Le evidenze 8 Player / 6 scoring / Reveal / classifica della Milestone 1.1D restano valide nel runtime QA separato, ma non sostituiscono questa prova sul checkout consolidato.

## Rischi e lavoro residuo

- Allineare la fixture canonica permanente al contratto E2E: 8 Player, 2 tavoli e ruoli completi, oppure documentare formalmente che il provisioning a 5 è solo fixture SQL.
- Ripetere smoke ed E2E completo sul checkout consolidato dopo tale allineamento, con 8 context Player e 1 Staff.
- Implementare recovery Staff sicuro per sessioni Anonymous perse; il nickname non è una prova d’identità.
- Valutare code-splitting del chunk principale prima di un evento commerciale.

## Stato finale

**Consolidamento locale: GO.**
**Regression SQL/frontend: GO — 954/954 e suite verde.**
**Full E2E 8 Player e classifica sul checkout consolidato: NO-GO / NON ESEGUITI per mismatch dimostrato della fixture.**
**Evento commerciale/deploy: NO-GO.**
