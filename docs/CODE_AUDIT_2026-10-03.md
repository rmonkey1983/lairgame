# Audit locale del codice — 3 ottobre 2026

## Ambito e metodo

Revisione del repository corrente, conservando le modifiche già presenti nel worktree. Controlli automatici sull'intero codice TypeScript, suite Vitest, suite pgTAP, lint PostgreSQL e dipendenze npm; revisione mirata di autenticazione, avatar, pagine Player/Regia, routing, RPC e migrazioni. Ricerca di file identici per SHA-256 in `src`, `scripts`, `public` e `supabase/migrations`: nessun duplicato esatto trovato. Le migrazioni successive che sostituiscono funzioni sono una cronologia additiva, non file da eliminare.

Non è una certificazione dell'assenza di ogni possibile bug. La verifica manuale si concentra sui flussi e sulle anomalie emerse dai controlli.

## Problemi corretti

| Area | Problema | Correzione |
| --- | --- | --- |
| Lint | 208 errori provenienti da un file generato in `supabase/.temp` | Esclusi file generati e artefatti; le regole sul codice applicativo restano attive |
| Avatar | Dopo un cambio di giocatore o la rimozione dell'anteprima poteva apparire la foto precedente | URL associato al percorso corrente; fallback immediato mentre cambia il percorso |
| Avatar | “Cambia foto” cercava di aprire un input smontato | Riapertura della fotocamera e input di fallback sempre presenti; input file azzerati dopo la selezione |
| Immagini | L'ultimo tentativo poteva restituire più di 300 KB o un formato diverso da WebP | Verifica di formato/dimensione a ogni tentativo e rilascio del bitmap anche in caso di errore canvas |
| Staff | Una risposta positiva arrivata dopo il timeout poteva cambiare nuovamente l'esito del gate | Esito della verifica conclusivo; ignorate le risposte tardive |
| Accessibilità | Gruppi dichiarati radio contenevano pulsanti toggle; un'etichetta puntava a un input inesistente | Gruppi di pulsanti con nome accessibile e `fieldset`/`legend` per il sospetto |
| Regia | Briefing e Discovery apparivano due volte nella pagina Esperienza | Rimossa la seconda presentazione duplicata, mantenendo indizi e contenuti |
| Test UI | Aspettative riferite alle vecchie pagine, mock di readiness contaminato tra test e chiamate rete non simulate | Test allineati ai percorsi attuali, readiness inizializzata e missioni simulate |
| RPC indizi | `INSERT … RETURNING` non aveva destinazione: errore SQL 42601 | `RETURN QUERY INSERT … RETURNING`, conservando sequenza e idempotenza |
| RPC lifecycle | Lo stato privato di readiness veniva letto prima dell'autorizzazione Staff | Controlli uid, sessione anonima e membership prima della lettura; readiness ancora obbligatoria |
| RPC missioni | Retry di un'esecuzione completata restituiva successo e poi un secondo risultato | Uscita immediata dopo il risultato idempotente |
| Test DB | Conteggi globali includevano TEST02, ID collidevano con il seed, fixture e fase `auction` erano obsolete | Conteggi per game/sessione, ID distinti, readiness reale e fase `deliberation` |
| Dipendenze | `brace-expansion` transitiva di sviluppo segnalata da npm audit | Aggiornamento mirato nel lockfile; audit npm senza vulnerabilità segnalate |
| Hosting | Nessun fallback SPA versionato per i link diretti su Netlify | `netlify.toml` con build, cartella `dist` e rewrite a `index.html` |
| Browser | Richiesta automatica `/favicon.ico` in 404 | Collegato il logo PNG già presente |
| Documentazione | README dichiarava che l'app non era implementata | Descritto lo stato attuale e i comandi di verifica |

## Migrazione e database locale

Le tre correzioni RPC sono in `supabase/migrations/20261003072432_fix_audit_rpc_authorization_and_evidence_delivery.sql`. SQL verificato sul database Docker locale; nessuna migrazione storica modificata e nessuna operazione remota. Le definizioni sono state caricate direttamente con `psql` per la verifica: questo non registra una nuova voce nel ledger delle migrazioni.

La fixture di readiness è in `supabase/tests/helpers/test01_ready_authority.inc` e viene inclusa soltanto nelle transazioni dei test. Durante la verifica iniziale era stata riconosciuta come test autonomo: rimossi esclusivamente i due record `gate-truth`/`gate-package` creati da quell'esecuzione e cambiata l'estensione per impedirne l'esecuzione diretta. Nessun reset del database.

Nuove prove del salvataggio indizi verificano risultato restituito, sequenza, retry senza duplicati, divieto di scrittura Player, lettura esclusiva del destinatario e rifiuto cross-game. I test già presenti verificano il retry missioni e l'autorizzazione lifecycle.

Riferimento tecnico consultato: [Database Functions — Supabase](https://supabase.com/docs/guides/database/functions).

## Validazione

- `npm run lint`: PASS, zero errori.
- `npm run test:run`: PASS, 106 file passati, 629 test passati; 2 file/test opt-in saltati.
- `npm run build`: PASS, typecheck TypeScript e build Vite.
- `supabase test db --local`: PASS, 48 file e 883 controlli pgTAP.
- `supabase db lint --local --schema public,private --fail-on error`: PASS, nessun errore; warning descritti sotto.
- `npm audit`: nessuna vulnerabilità segnalata dopo l'aggiornamento mirato; anche l'audit delle sole dipendenze di produzione è pulito.
- `git diff --check`: PASS.
- Browser Playwright: check-in reale `/play/TEST01` a 390×844 senza overflow orizzontale; invio del modulo vuoto verificato con messaggio di validazione. Nessun nuovo Player creato.
- Browser Playwright: accesso diretto a `/admin/games` senza sessione Staff reindirizzato a `/admin/login`; nuova navigazione senza errori console.
- Configurazione Netlify e presenza del logo favicon nella build verificate localmente.

I due test opt-in sono `authoritative-v2.local-proof.test.ts` e `bbl-scenario-v073b.local-proof.test.ts`: richiedono credenziali/fixture dedicate e scrivono sul runtime TEST01. Non sono stati abilitati per preservare lo stato locale esistente.

## Limiti

- Nessun deploy, commit, push, reset o accesso Supabase remoto.
- Il bundle produce un avviso oltre 500 KB: ottimizzare il caricamento richiederebbe un intervento distinto; non è un errore di compilazione.
- Il lint DB conserva warning su variabili/parametri inutilizzati; la verifica degli schemi applicativi distingue questi warning dagli errori. Le estensioni pgTAP generano inoltre warning propri quando incluse nel lint.
- La configurazione Netlify è verificata come file locale; il comportamento dell'hosting pubblicato non è stato provato.
- Nessuna nuova simulazione di un'intera serata con 30 browser, né verifica completa dei flussi autenticati sul browser o della fotocamera fisica. I test automatici coprono i casi indicati, non ogni combinazione di dispositivo e rete.
