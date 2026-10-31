# Smart Role Selection V1.2

## Stato trovato

Il Quick Profile salva già `participation_level`, `exposure_level` e `social_style` in `player_game_profiles`. La precedente RPC `assign_game_roles` assegnava in un'unica transazione Bugiardo, Complice, Capro Espiatorio e Investigatori con ordinamento hash, senza consenso. Il ruolo restava nascosto in Lobby e il gate verso `role_reveal` richiedeva un'assegnazione per ogni Player. Il reset locale più recente elimina il runtime del run e preserva ScenarioTruth riutilizzabile.

## Comportamento V1.2

- Una `role_selection_session` identifica un run separato; una sola sessione può essere attiva per game.
- Una `role_selection_offer` conserva ogni tentativo e distingue `DECLINED` da `EXPIRED`. Una sola offerta è pending; la deadline è `clock_timestamp() + 30 seconds`.
- La Regia avvia da `live/lobby`, poi esegue un tick ogni circa 2 secondi. Un tick scade l'offerta e propone il candidato successivo; un ritorno online recupera i timeout.
- Ranking server: stile sociale, partecipazione ed esposizione già persistiti, tie-break deterministico per sessione. Un profilo mancante riceve score fallback zero ed è segnalato solo nel riepilogo Staff.
- Il Bugiardo accettato viene riservato senza creare `game_role_assignments`. Il Complice è scelto esclusivamente tra gli altri Player dello stesso tavolo.
- Alla seconda accettazione vengono create atomicamente tutte le assegnazioni. Capro Espiatorio e Investigatori mantengono la regola deterministica precedente sui rimanenti; il trigger esistente riallinea ScenarioTruth.
- La vecchia RPC one-shot fallisce con `ROLE_SELECTION_CONSENT_REQUIRED`. `role_reveal` richiede sessione completata e copertura completa del roster.
- Il reset cancella l'offerta attiva e la sessione, conserva l'audit e rimuove i riferimenti Player tramite FK `SET NULL`.

## Invarianti

PostgreSQL è autoritativo. Il Player non invia mai Player, ruolo, tavolo, score o deadline. Le risposte sono vincolate ad `auth.uid()`, serializzate con lock e idempotenti per `command_id`. Offerte e score non hanno policy di lettura diretta: l'accesso avviene solo tramite RPC. Realtime trasporta soltanto un wake-up minimale. Nessun ruolo è mostrato in Lobby e nessun partner è rivelato prima del normale `role_reveal`.

## Procedura Regia

1. Chiudere check-in, rendere definitivi tavoli/posti e portare la partita a `live/lobby`.
2. Premere **Avvia selezione ruoli**.
3. Attendere Bugiardo, poi Complice. Il pannello mostra fase, stato e numero tentativi, senza esporre identità sul display.
4. Se compare `BLOCKED`, non avanzare: serve riconfigurazione/manual restart Staff in un intervento successivo e auditato.
5. Solo dopo **Selezione completata** avanzare a `role_reveal`.

## Assunzioni e limiti aperti

Il database non possiedeva un epoch del run: l'UUID della sessione è l'epoch V1.2. Non è stata aggiunta una procedura di annullamento/restart manuale, perché richiede una decisione prodotto distinta sul trattamento degli accettati. La verifica su iPhone/Android fisici resta un gate operativo pre-evento, non sostituibile dai test JSDOM.
