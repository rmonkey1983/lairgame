# LIAR SYSTEM — MILESTONE 1.0A
# Motore di punteggio competitivo tra tavoli

Data: 2026-10-31  
Branch: `feature/table-scoring-v1`  
Base: `1968e8c785898f37d0d1c885b44aa387021723e6`

## 1. Implementazione

File creati:

- `src/domain/game/table-scoring.ts`
- `src/domain/game/table-scoring.test.ts`

Nessun file Supabase, migration, RPC, componente React o schema database è stato modificato.

Il modulo è puro TypeScript: nessuna dipendenza da Supabase, Auth, Realtime o UI.

## 2. Contratto TypeScript

Input principale: `TableScoringInput`.

- `truth`: `liarPlayerId`, `centralLieId`, `canonicalEvidenceIds`.
- `tableIds`: tavoli della sessione.
- `participants`: `playerId`, `tableId`, ruolo interno.
- `answers`: `playerId`, `votedLiarPlayerId`, `identifiedCentralLieId`, `identifiedEvidenceIds`.
- `weights` opzionali, default `70/20/10`.
- `requiredEvidenceCount` opzionale, default `2`.

Output: `TableScoringResult`.

- Punteggi individuali solo per investigatori e Capro Espiatorio.
- Punteggio normalizzato e conteggio eleggibili per tavolo.
- Tavolo senza eleggibili: `competitive: false`, `normalizedScore: null`, escluso dalla classifica.
- Ranking con `rank`, `tieGroup` e `normalizedScore`.
- Nessun ruolo, verità canonica o assegnazione segreta nell’output pubblico.

Gli input sono validati e non vengono mutati. Errori strutturali producono `TableScoringValidationError` con codici deterministici.

## 3. Formula

Per ogni giocatore eleggibile:

```text
individualScore = liarPoints + centralLiePoints + evidencePoints
```

Con default:

```text
liarPoints       = 70 se il Bugiardo è identificato correttamente, altrimenti 0
centralLiePoints = 20 se la menzogna centrale è corretta, altrimenti 0
evidencePoints   = 10 × min(evidenze canoniche distinte corrette, 2) / 2
```

Il punteggio del tavolo è:

```text
tableScore = round2(sum(individualScore) / eligibleInvestigatorCount)
```

Il Bugiardo e il Complice sono esclusi. Il Capro Espiatorio è incluso come investigatore. La velocità non entra nella formula.

I pesi devono essere interi, non negativi e sommare a 100; il massimo resta quindi 100.

Ex aequo: stesso `normalizedScore` implica stesso `rank` e stesso `tieGroup`; l’ordine di presentazione è stabilizzato dal `tableId` lessicografico. Nessun vantaggio temporale.

## 4. Esempio classifica a cinque tavoli

Con 30 partecipanti, 5 tavoli da 6, un Bugiardo, un Complice, un Capro e 27 investigatori:

| Tavolo | Eleggibili | Totale | Media normalizzata | Rank |
|---|---:|---:|---:|---:|
| T1 | 4 | 400 | 100 | 1 |
| T2 | 6 | 600 | 100 | 1 |
| T3 | 6 | 600 | 100 | 1 |
| T4 | 6 | 600 | 100 | 1 |
| T5 | 6 | 600 | 100 | 1 |

La media evita che T2–T5 ricevano un vantaggio solo per il numero di investigatori eleggibili.

## 5. Test eseguiti

Test mirati:

- `npx vitest run src/domain/game/table-scoring.test.ts --maxWorkers=1 --no-file-parallelism`
- Risultato: **12/12 PASS**.

Copertura inclusa: risultato corretto; Bugiardo errato; menzogna centrale corretta con Bugiardo errato; evidenze corrette/scorrette; tavoli di dimensioni differenti; Bugiardo e Complice nello stesso tavolo; Capro conteggiato; tavolo senza eleggibili; voto mancante/input incompleto; ex aequo; ordine input; immutabilità; simulazione 5 tavoli/30 partecipanti; pesi configurabili.

Suite completa:

```text
npx vitest run --maxWorkers=1 --no-file-parallelism
Test Files 109 passed | 2 skipped (111)
Tests      655 passed | 2 skipped (657)
```

Verifiche aggiuntive:

- `npm run lint`: **PASS**.
- `npm run build`: **PASS**; warning non bloccante chunk JS circa 735 kB.
- Database/migrazioni: **non eseguiti**, come richiesto.

## 6. Equità e limiti

La normalizzazione risolve il vantaggio aritmetico dei tavoli più numerosi, ma non tutti gli squilibri: qualità degli indizi, difficoltà informativa e distribuzione delle evidenze possono ancora differire. Un tavolo con zero eleggibili è escluso, non trasformato artificialmente in zero competitivo. Non sono state introdotte compensazioni arbitrarie; la distribuzione canonica resta responsabilità di Scenario Authority.

## 7. Dati mancanti per Final Vote e Reveal

Il codice esistente fornisce Final Vote con target/confidenza, Final Theory V2 con `whoPlayerId`/`whatChoiceId`/`whyChoiceId`, Reveal con aggregati e Scenario Authority con verità/fact ID/ruoli.

Manca ancora un contratto unico persistito per risposta finale strutturata, evidenze selezionate, associazione server-authoritative risposta/tavolo/fase, snapshot immutabile dei risultati e pubblicazione atomica dopo lock voti e Reveal.

Per questo motivo il motore accetta un DTO puro e non legge direttamente Final Vote, Final Theory o Supabase.

## 8. Proposta Milestone 1.0B

1. Approvare il contratto server-authoritative delle risposte finali riusando gli ID Final Theory V2 e Final Vote.
2. Collegare il catalogo evidence canonico già pubblicato da Scenario Authority, senza nuovi fatti TEST02.
3. Aggiungere RPC transazionale di valutazione dopo chiusura voti, con idempotency/correlation key.
4. Persistire snapshot di scoring immutabile per game e tavolo.
5. Applicare RLS: Player solo stato consentito; Control Room dettaglio; pubblico classifica solo dopo Reveal.
6. Collegare il risultato puro a Reveal e Control Room tramite adapter.
7. Aggiungere test SQL/RLS, concorrenza sulla chiusura voti e E2E della pubblicazione ritardata.

## Stato finale

Branch creato: `feature/table-scoring-v1`.  
Commit eseguiti: **nessuno**.  
Database modificato: **no**.  
Push/merge/deploy: **no**.

La Milestone 1.0A è pronta per review del contratto e progettazione 1.0B; il motore non è ancora collegato al gameplay live.
