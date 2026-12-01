# Realtime Plan

## Topics

- `game:{game_id}`: wake-up privato condiviso per lo stato lifecycle/phase del Game.

Producer: trigger PostgreSQL dopo una modifica reale a lifecycle, narrative phase o inserimento Player. Consumer: Regia collegata. Evento `game_state_changed`; payload `{ "kind": "game_state_changed" }`, senza valori autoritativi.

## Flow

RPC command commit → Broadcast → Regia refetch `get_staff_game_overview()` → aggiorna UI. Eventi persi non cambiano autorità: reconnect/refetch iniziale riallinea lo snapshot.

## Authorization and resilience

Il topic è private e il receive è autorizzato su `realtime.messages`: Staff attivo per ogni Game; Player corrente solo per il proprio Game. Non esiste policy client `INSERT`, quindi i client non possono broadcastare. Unsubscribe su unmount/game change/logout; una subscription per topic/key.

Realtime comunica cambiamento, non stato. Nessun polling o Presence in questa milestone; il fallback è il refetch iniziale/azione manuale della Regia.

I wake-up arrivano a raffica (voti, teorie, ingressi): Control Room e telefoni li raggruppano con `coalesceWakeups` (`src/lib/realtime/coalesce.ts`). Il primo wake ricarica subito, i successivi nella finestra diventano un solo ricaricamento finale (Regia 750 ms; Player 600 ms più fino a 400 ms casuali per non colpire il server tutti insieme). Il via alla rivelazione (`unveil_liar`) invia il normale `game_state_changed` sul topic del Game.

L’assegnazione ruoli invia un solo Broadcast privato `game_state_changed` sul topic `game:<game_id>` dopo il commit logico; il payload contiene solo `kind` e non è fonte di verità.

Anche la submission di un final vote invia soltanto il wake-up `staff_progress_changed`, ascoltato solo dalla Regia; la Regia ricarica il read model Staff e il Player, se necessario, ricarica esclusivamente il proprio voto. Il lock finale registra uno snapshot DB, ma non introduce un nuovo evento Realtime.
Il bootstrap runtime BBL v0.72 non introduce eventi Realtime: il gate e la
proiezione leggono autorità già persistita. Qualsiasi futuro consumer dovrà
refetchare lo snapshot autorizzato; il runtime adapter non tratta Broadcast
come stato.

v0.73 reuses the existing private `player_evidence_delivery` topic for
committed BBL delivery rows. The release command broadcasts no catalog,
release, table-route or mission metadata. Mission activation and completion
continue to use the existing `mission_state_changed` wake-up.
### v0.73A — Table-target Missions

Table-target Missions reuse `mission_state_changed` on the existing private game channel. Only the Mission owner receives the Player projection and wake-up; target-table membership does not create a subscription or delivery path.
### v0.74 — Final Theory V2

Final Theory V2 reuses `game_state_changed` on the existing private game topic.
Submission and lock payloads contain no answer, choice, truth or correctness;
Player and Regia refetch their authorized projections after the wake-up.

`staff_progress_changed` (topic `game:<game_id>`, payload solo `kind`) segnala voti, risposte scoring, recovery ed esclusioni Player. I Player non lo ascoltano, così un voto non provoca refetch su tutti i telefoni. La pubblicazione della classifica usa `game_state_changed`.
