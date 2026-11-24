# Milestone 1.1B — TEST02 browser multi-player QA

Data: 2026-11-01  
Branch: `feature/table-scoring-v1`  
Runtime: OrbStack, Docker context `orbstack`  
Target: QA clone only, local Supabase API on ports `59421–59424`

## Esito

**NO-GO per proclamazione completa e integrazione classifica UI.**

Partita reale avanzata via browser isolati da registrazione a `reveal`. Il gate di Reveal Player resta correttamente chiuso perché il frontend/harness non espone ancora il percorso per compilare e inviare le risposte di scoring server-side (`submit_final_scoring_answer`). Non ho invocato RPC manualmente, assegnato ruoli via DB, modificato gate o inserito risultati inventati.

## Preparazione e isolamento

- Snapshot modifiche non committate:
  `/tmp/liar-system-1_1b-snapshot-20261101-113036/`
- Nessun commit, push, merge, deploy o accesso remoto.
- Eseguito un solo `DOCKER_CONTEXT=orbstack npx supabase db reset --local --yes --debug` nel clone QA isolato, dopo aver rilevato stato precedente non riutilizzabile: 6 Player, offerte residue, partita già avviata.
- Reset completato; migrazioni applicate fino a `20261031154032_scoring_final_answers_and_publication.sql`.
- TEST02: 2 tavoli, 8 Player esatti, tutti con sessioni Supabase Anonymous Auth indipendenti.
- Browser contexts separati: `mb-p1` … `mb-p8`; Staff separato: `mb-staff`.
- Nessun token o sessione condivisa.

## Percorso browser superato

| Percorso | Esito |
|---|---|
| ENTRA + Anonymous Auth reale | PASS — 8/8 |
| Quick Profile | PASS — 8/8 |
| Staff login e Control Room | PASS |
| Avvio partita | PASS |
| Selezione consensuale | PASS — offerte private Bugiardo/Complice; countdown UI e vincolo DB 30s |
| Capro Espiatorio | PASS — UI Player mostra interfaccia Investigatore, senza esposizione del ruolo |
| Role reveal e acknowledgement | PASS — 8/8 confermati |
| Briefing → Discovery → Comparison → Pressure → Deliberation | PASS |
| Table Theory checkpoint 1 | PASS — 2 tavoli persistiti |
| Table Theory checkpoint 2 | PASS — 2 tavoli persistiti |
| Final Vote | PASS — 8/8 voti persistiti e bloccati dal server |
| Transizione a Reveal | PASS |
| Reveal Player | BLOCKED — scoring publication non pronta |
| Classifica tavoli | NON ESEGUITA — dipende da scoring publication |

## Evidenze DB post-run

Stato TEST02:

- `lifecycle = live`
- `narrative_phase = reveal`
- 8 Player, 2 tavoli
- 8 final votes distinti
- `final_vote_locked_at` valorizzato
- 4 righe Table Theory persistite (2 checkpoint × 2 tavoli)
- truth canonica: 1 riga `LOCKED`
- `game_final_scoring_answers = 0`
- `game_table_scoring_results = 0`

Reveal Player mostrava: `La rivelazione è in preparazione`.

## Causa dimostrata del blocco finale

La migrazione scoring richiede risposte finali server-side prima di `publish_table_scoring`. Il percorso UI corrente esegue il vecchio `submit_final_vote`, ma non presenta il form canonico per `central_lie_id`, `evidence_ids` e confidence né chiama `submit_final_scoring_answer`.

La Control Room espone `Completa partita`, ma la conferma informa che l'operazione rimuove i partecipanti e prepara una nuova serata. Ho annullato il dialogo: nessuna operazione distruttiva non autorizzata.

## Sicurezza verificata

- Anonymous Auth reale: PASS.
- Sessioni Player isolate: PASS.
- Ruoli segreti privati prima del Reveal: PASS osservazionale; Player vede solo propria proiezione.
- Capro Espiatorio non esposto come colpevole: PASS.
- Staff separato da Player: PASS.
- Voto finale non modificabile dopo lock: PASS osservazionale/DB.
- Verità canonica pre-Reveal protetta e LOCKED: PASS.
- Scoring server-side: contratto presente, runtime publication NON ESEGUITA.

## Test tecnici

- Vitest mirati: **PASS — 16/16** (`player.auth`, `table-scoring`).
- Lint: **PASS**.
- Build: **PASS**; warning non bloccante su chunk JS >500 kB.
- pgTAP completo: **NON ESEGUITO in questo run**; nessun contratto SQL modificato durante 1.1B.

## File modificati

- Nessuna modifica applicativa permanente durante 1.1B.
- Report aggiunto: `MILESTONE_1_1B_BROWSER_E2E_REPORT.md`.
- Script provisioning temporaneo per package QA creato solo in `/tmp`, non nel repository.
- Modifiche precedenti e dirty worktree preservati.

## Next gate

Implementare integrazione UI minima per final scoring: form Player con dati canonici, RPC `submit_final_scoring_answer`, lock/readback, quindi autorizzazione Staff a `publish_table_scoring`, Reveal e classifica. Ripetere con stessi 8 browser contexts isolati. Non usare `Completa partita` come scorciatoia: la sua rimozione partecipanti richiede autorizzazione separata.

**Decisione:** NO-GO per UI completa/classifica; GO limitato per autenticazione reale, privacy, role gate, progressione narrativa, Table Theory e Final Vote.
