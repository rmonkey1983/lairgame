# LIAR SYSTEM — Milestone 1.3C

## Recovery Player: verifica finale

Data: 2026-11-08  
Repository: `/Users/monkeyp_h/Desktop/liar-system`  
Branch: `feature/table-scoring-v1`  
Runtime: Supabase locale effimero su OrbStack, poi arrestato senza backup

## Esito sintetico

Il blocco `Caricamento…` non era un hang di React o Auth. Il primo harness leggeva il DOM subito dopo la navigazione e prima del completamento dell'effetto che carica lo snapshot Player. La riproduzione con attesa DOM corretta ha mostrato `get_my_player_state` HTTP 200 e il nuovo dispositivo ha ripreso il Player esistente.

È stata inoltre isolata una race reale: due hook accessori partivano prima dello snapshot autorevole e producevano 400/P0001 (`get_my_role_partner` e `load_my_table_theory_candidates`). Il fix impedisce tali chiamate finché `state` non è disponibile.

Decisione: **NO-GO per certificazione evento reale del Player Recovery** finché non vengono eseguiti i casi concorrenti, Final Vote, challenge scaduta/replay e il test diretto di un canale Realtime già aperto dal vecchio UID. Il difetto di caricamento è corretto e il percorso base di recupero è PASS.

## Protezione e snapshot

Snapshot creato prima delle modifiche 1.3C:

`/Users/monkeyp_h/Desktop/liar-system-snapshots/1.3c-pre-20261108-111012`

Include stato Git, patch completa, file Player/recovery interessati, report 1.3B e checksum. Nessun commit, push, merge, deploy, database remoto o reset di partite QA conservate.

## Causa riproducibile

La sequenza osservata prima della correzione era:

1. il componente entrava nello stato iniziale `Caricamento…`;
2. la navigazione del test veniva verificata troppo presto;
3. gli hook accessori venivano eseguiti con `state === undefined`;
4. il caricamento dello snapshot Player completava correttamente con HTTP 200;
5. il test concludeva erroneamente che la UI fosse bloccata.

Le richieste accessorie premature restituivano:

- `get_my_role_partner`: HTTP 400 / `PLAYER_NOT_JOINED`;
- `load_my_table_theory_candidates`: HTTP 400 / `PLAYER_NOT_JOINED`.

Non sono stati osservati timeout, 401, 403 o promise irrisolte nel percorso corretto di recovery.

## Correzione applicata

File modificati per 1.3C:

- `src/pages/player/PlayerShellPage.tsx`
  - `getMyRolePartner` attende lo snapshot Player e non parte in lobby;
  - Table Theory attende lo snapshot Player prima di caricare teoria e candidati;
  - dipendenze degli effect/useCallback allineate al valore `state`.
- `src/pages/player/PlayerShellPage.test.tsx`
  - aggiunto test che dimostra che i dati privati accessori non vengono richiesti prima dello snapshot autorevole.

Non sono state modificate migrazioni, RPC, RLS, scoring, Reveal Authority o gameplay.

## Prova browser reale

Run QA nuovo: `RECOV13G`, creato nel database effimero separato. Sono stati usati tre context Playwright indipendenti:

- Browser A: Player originale;
- Browser B: nuova identità Supabase Anonymous Auth;
- Browser Staff: Regia autenticata separatamente.

Sequenza eseguita via UI:

1. ingresso del Player originale a tavolo 1, posto 1;
2. creazione challenge Staff;
3. richiesta recovery dal Browser B;
4. approvazione Staff;
5. riapertura del Browser B sulla sessione Player;
6. refresh e attesa dello stato autorevole;
7. verifica del Browser A ancora aperto.

Risultati:

- challenge, request e approval: HTTP 200;
- nuovo UID: `Sei dentro`, tavolo 1, posto 1, profilo originale;
- ruolo, missioni, evidenze e stato logico recuperati tramite RPC autorizzate;
- vecchio Browser A: nessun Player state e redirect alla pagina di ingresso;
- nuovo run dopo il fix: zero errori console e nessuna chiamata accessoria prematura;
- refresh del nuovo Browser B: associazione mantenuta;
- nessuna duplicazione di Player o assegnazione di posto.

Timeline redatta e trace privati:

`/tmp/liar-recovery-13c-artifacts/`

Contiene solo screenshot/trace locali del QA; non contiene token nel report e non è destinata al commit.

## Vecchio UID e Realtime

Evidenza browser: dopo il trasferimento il vecchio contesto non visualizza più la sessione Player e torna al join. La matrice completa di accesso vecchio UID a dati privati/RPC e il blocco del doppio voto erano già PASS nella suite recovery 1.3B; non sono stati riscritti o alterati in 1.3C.

Verifica Realtime eseguita sul database effimero:

- `player_recovery_requests` non appartiene alla publication `supabase_realtime`;
- le richieste di recovery sono rimaste fuori dal canale Realtime pubblico;
- non è stata dimostrata in questo run la revoca di un canale Player già autorizzato e ancora aperto prima del trasferimento.

Questa ultima verifica resta un limite di certificazione e impedisce il GO per un evento reale.

## Database e pgTAP

Database effimero separato, migrazioni applicate da zero: 78 file applicati.

Comando eseguito:

```text
supabase test db --workdir /tmp/liar-recovery-13c-FTnB751m
```

Risultato effettivo:

- suite recovery: **26/26 PASS**;
- suite generale: **955 assert enumerati**;
- i test ordinari passano;
- `test02_pressure_evidence_test.sql`: FAIL perché il database da zero non contiene il provisioning/authority TEST02 (`SCENARIO_NOT_READY`);
- `test02_reusable_authority_reset_test.sql`: FAIL perché il TEST02 canonico non è stato provisionato nell'effimero (`GAME_NOT_COMPLETABLE`, authority/truth assenti).

Il delta rispetto alla baseline storica 954 è **+1 assert netto**, coerente con l'aggiunta della copertura recovery. I fallimenti TEST02 sono limiti di fixture/provisioning del database pulito, non una modifica ai vincoli FK o alla sicurezza recovery.

Non sono stati disabilitati gate, RLS, foreign key o controlli di integrità.

## Frontend e static checks

- Test mirato PlayerShell: **23/23 PASS**.
- Vitest completo: **656 PASS, 3 SKIP**, 109 file passati, 3 saltati.
  - Il precedente conteggio 655 PASS è aumentato di un test per la nuova guardia contro la race.
- TypeScript: **PASS**.
- ESLint: **PASS**, nessun errore o warning residuo.
- Build Vite: **PASS**. Rimane solo il warning informativo sulla dimensione del chunk JavaScript.
- `git diff --check`: **PASS**.

## Scenari richiesti non certificati in 1.3C

- recovery durante Discovery: NON ESEGUITO;
- recovery durante Final Vote: NON ESEGUITO;
- recovery dopo voto bloccato: NON ESEGUITO;
- challenge scaduta/replay e due richieste concorrenti: coperti dalla suite SQL 1.3B, non ripetuti browser in questo run;
- vecchio canale Realtime già aperto: NON ESEGUITO direttamente;
- Playwright E2E completo TEST02 con scoring/reveal: NON ESEGUITO in questa milestone;
- provisioning canonico TEST02 su database effimero: NON ESEGUITO, per non inventare authority o dati narrativi.

## GO / NO-GO

**GO tecnico per la correzione del caricamento:** il nuovo UID riprende il Player corretto e la race degli hook accessori è coperta da test.

**NO-GO per dichiarare il Player Recovery pronto a un evento reale:** mancano ancora i casi di recupero in Final Vote, concorrenza/replay via browser e la verifica esplicita di invalidazione di un canale Realtime già aperto dal vecchio UID.

Prossimo passo sicuro: eseguire soltanto quei casi su un nuovo database effimero provisionato con TEST02 canonico, senza modificare le partite QA conservate.
