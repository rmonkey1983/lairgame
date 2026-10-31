# TEST02 PRESSURE — diagnosi e correzione locale

Verifica dello stato live del 3 ottobre 2026. TEST02 è rimasto `live / pressure`, con gli stessi cinque Player. Nessun reset, avanzamento, modifica di Player, consegna o comando del run corrente; nessun commit, push o accesso remoto.

## Le tre righe realmente create

Il comando `d67a1600-bb39-4450-8867-d06d06770381` ha registrato `delivered_count = 3` alle `2026-10-03 08:30:48.457728+00`. Il numero indica **righe nuove in `player_evidence_deliveries`**, non tre elementi canonici PRESSURE e non missioni. Tutte hanno `game_id = a0000000-0000-0000-0000-000000000051` e suffisso `:pressure` nel `projection_fingerprint`.

| Elemento | Canonical evidence ID | Tipo di presentazione | Fase canonica | Pool | Destinatario effettivo | Delivery ID | Resolver prima del fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| E5: conoscenza precedente della busta | `scenario-player-evidence:ca1a5bde4a66a634` | DOUBT | PRESSURE | Tavolo 1 | Luca, posto 2, `cddc8ea4-b529-44e2-a3f2-447a56b5958e` | `51660228-39a9-4409-ab0f-5a3f78045abb` | Contenuto disponibile al destinatario |
| E6: messaggio dell'organizzatore | `scenario-player-evidence:5611b55ce5c73a1c` | INFORMATION | PRESSURE | Tavolo 2 | gheni, posto 3, `73be2952-2a4d-497e-aea5-8f177a1e7267` | `6c08fe94-79d3-4eee-8ebc-38b162c8868a` | Contenuto disponibile al destinatario |
| Vecchio indizio del barista/nastro | `scenario-player-evidence:f9244085ccb39005` | INFORMATION | DISCOVERY | Tavolo 1 | julian, posto 1, `e36d9d3f-a1b0-4d4d-b4ce-56680e7f493b` | `1ee3680e-46b7-4e6e-b059-f63b458499eb` | Delivery e contenuto presenti; è una riconsegna |

La terza riga non è E7 o E8. Lo stesso evidence ID era già stato consegnato a Luca, tavolo 1 posto 2, in Discovery (`da08a761-625b-4682-8204-d7f81fad8200`, alle `08:18:52.653875+00`). La riga storica extra è stata conservata: la richiesta vieta modifiche ai record correnti.

Il database non ha colonne separate `phase` o `status` sulla delivery: la fase del comando/projection e la presenza della delivery sono i dati runtime disponibili. Il resolver verifica ownership e delivery; la visibilità non è un flag modificabile dal client.

## Discovery e destinatari correnti

| Evidence ID | Destinatario Discovery | Delivery ID |
| --- | --- | --- |
| `scenario-player-evidence:49723f0fecd9ff68` | julian, tavolo 1 posto 1 | `d2f7686b-ea26-421a-9d0c-12a418a41954` |
| `scenario-player-evidence:f9244085ccb39005` | Luca, tavolo 1 posto 2 | `da08a761-625b-4682-8204-d7f81fad8200` |
| `scenario-player-evidence:2178f5962fde8736` | luca, tavolo 2 posto 1 (`93495931-8f1c-4ddb-9c14-27381762e90b`) | `2a342336-450a-49a4-87f7-58e0d40e3964` |
| `scenario-player-evidence:3151741efed11d09` | luana, tavolo 2 posto 2 (`25628827-b3fc-482d-bca2-16e94343750b`) | `ad37d6f1-cbfd-4556-b6c5-37d9a96f6c59` |

Il catalogo pubblicato conserva E2 con marker COMPARISON; il percorso di compatibilità già esistente ne permette la consegna Discovery. Non è stato riscritto il catalogo.

## E5–E8 nel package effettivo

Catalogo e `scenarioReleasePlan` correnti concordano:

- E5, unit `s02-b-prior-knowledge`: PRESSURE, DOUBT → archivio personale, etichetta “Dubbio”.
- E6, unit `s02-b-organizer-message`: PRESSURE, INFORMATION → archivio personale, etichetta “Indizio”.
- E7, unit `s02-a-access-distinction`, evidence `scenario-player-evidence:b75e68971c7043a5`: DELIBERATION, PROMPT → schermata principale di conversazione, senza inclusione nell'archivio dei fatti.
- E8, unit `s02-b-reseal`, evidence `scenario-player-evidence:dd9ff64647f4231d`: DELIBERATION, DOUBT → archivio personale.

E7 ed E8 non hanno delivery nel run attuale e non vengono anticipati. Il catalogo precedente non esponeva INFORMATION/DOUBT/PROMPT come campo di presentazione: la nuova proiezione sicura distingue esplicitamente queste semantiche S02 richieste, senza mutare package, truth o fingerprint e senza esporre la lineage interna.

## Punto esatto di rottura

1. **Frontend:** `PlayerShellPage` escludeva `pressure` da `showEvidenceHistory`, smontando `PlayerEvidencePanel`. Nessuna lettura, archivio o subscription del pannello in PRESSURE; un refresh con quel codice non avrebbe risolto il problema.
2. **Allocazione:** l'indice round robin veniva calcolato soltanto sulle entry già eleggibili. L'ingresso di E5 modificava la posizione del vecchio indizio del barista; il controllo di duplicazione riguardava soltanto `(game, nuovo destinatario, evidence)` e permetteva la riconsegna a julian.
3. **Realtime:** il pannello cercava l'identità con `getMyJoinState(gameId)`, ma `get_my_join_state` confronta `g.code` con il parametro. Il UUID non è `TEST02`: la subscription personale non veniva avviata.
4. **Presentazione:** tutte le entry erano rese come “Indizio”; nessuna distinzione strutturata per PROMPT. Il fix separa l'invito alla conversazione dai contenuti archiviati.

Il resolver originale `resolve_my_player_safe_evidence_content` **non filtra per fase o tipo**. I predicati rilevanti sono `p.game_id = p_game_id AND p.auth_user_id = auth.uid()` e `d.game_id = p_game_id AND d.player_id = v_player_id AND d.evidence_id = btrim(p_evidence_id)`, seguiti dalla ricerca del contenuto per game/evidence. Letture SQL con ruolo `authenticated` e claim del destinatario hanno restituito E5 per Luca ed E6 per gheni prima della correzione; non sono state create sessioni né usate chiavi Staff come sessioni Player.

## Correzione minima applicata

- Archivio disponibile anche in PRESSURE; durante la lettura principale il pannello resta montato e viene nascosto, preservando la subscription.
- Identità ricavata dal game code `TEST02` per la subscription personale.
- Indice deterministico su tutto il pool canonico del tavolo, indipendente dalla fase; una delivery esistente nel pool impedisce la riassegnazione dello stesso evidence.
- RPC **additiva** `resolve_my_player_safe_evidence_content_v2`: richiama il resolver autorizzato originale e aggiunge soltanto `presentation_kind`. Nessun indebolimento RLS o modifica al contratto della vecchia RPC.
- INFORMATION/DOUBT archiviati; PROMPT mostrato come spunto principale una sola volta per montaggio del pannello. Errori di risoluzione rimangono espliciti.
- Messaggio Regia: “N consegne personali registrate dal comando per la fase …”. Un retry con lo stesso command ID restituisce il conteggio storico del comando; un nuovo command ID, senza nuove entry, restituisce zero.

Migrazione: `supabase/migrations/20261003083736_fix_pressure_evidence_visibility_and_allocation.sql`. Definizioni applicate al solo database locale con `psql`; nessuna nuova voce nel ledger delle migrazioni tramite questa verifica.

## Stato e test

- Run reale conservato: `live / pressure`, 5 Player, 7 delivery originali = 4 Discovery + 2 nuove PRESSURE + 1 riconsegna storica. Nessuna cancellazione o nuova delivery.
- La nuova RPC restituisce E5/DOUBT a Luca ed E6/INFORMATION a gheni.
- Regressione su clone transazionale separato: 5 Player, 2 tavoli, Discovery 4 → PRESSURE 2; retry senza duplicati, destinatari deterministici, letture proprie, rifiuto cross-user, E7/PROMPT ed E8/DOUBT verificati in DELIBERATION **soltanto nel clone**. Checksum dei Player e delle delivery reali invariato. Nessun reset, nemmeno nel test.
- DB: 57 controlli passati in 4 file, inclusi 26 nuovi controlli della regressione.
- Player evidence/PlayerShell/adapter/Regia: 74 test passati in 8 file.
- `eslint src`, build TypeScript/Vite e `git diff --check`: passati. DB lint applicativo senza errori; warning preesistenti non modificati.
- Verifica browser del Player Luca già autenticato: richiesta al proprietario della sessione dopo il fix; esito da riportare quando disponibile. Non viene sostituita con un nuovo Player o un accesso che aggira Auth.
