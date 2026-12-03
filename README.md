# Liar System

Liar System è un Social Deduction Experience Engine di Black Bulls Lab. Orchestrerà esperienze sociali live con ruoli segreti, informazioni frammentate, missioni, indizi, votazioni, reveal e strumenti Regia.

## Primo format

**A Cena Con Il Bugiardo V1**: 30 partecipanti, 5 tavoli da 6, 1 MC/Regia, circa 120 minuti, esperienza prevalentemente offline e meno di 10 minuti medi di telefono per partecipante.

## Stato progetto

Applicazione React/TypeScript implementata con percorsi Player e Regia separati, comandi RPC Supabase e notifiche Realtime private. Il codice include test frontend e test PostgreSQL/RLS/RPC; la presenza del codice non implica un deploy o la verifica della produzione.

## App ufficiale

Questa cartella è l’unica applicazione da avviare e sviluppare:

```bash
cd /Users/monkeyp_h/Desktop/Liar-System
npm run dev
```

La precedente demo standalone `liar-system-webapp-v2` è stata usata come riferimento visivo e funzionale. Il suo layout è stato integrato qui; la demo resta in archivio e non è una seconda app da usare per gli eventi.

## Sviluppo e controlli locali

Usare Node 22.12+ (versione 22), poi `npm ci`. Configurare `.env.local` con `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`: sono valori pubblici; non inserire chiavi segrete nelle variabili `VITE_*`.

- `npm run dev`: applicazione locale.
- `npm run lint`: controllo codice; esclude output e file generati.
- `npm run test:run`: suite Vitest.
- `npm run build`: typecheck e build di produzione.
- `npx supabase test db --local`: test database con Supabase locale avviato e migrazioni applicate. Dopo `npx supabase db reset --local` eseguire prima `npm run qa:test02-fixture`: ricrea lo Staff di test, i cinque Player anonimi di TEST02 (quattro al tavolo 1, uno al tavolo 2) e l'authority pubblicata che i test TEST02 si aspettano. Solo Supabase locale; se trova un fixture parziale si ferma e chiede il reset.
- `npx supabase db lint --local --schema public,private --fail-on error`: controllo funzioni applicative.
- `npx supabase functions serve`: Edge Function locali. Servono alla Regia per «Prepara lo scenario».

`netlify.toml` configura la build e il fallback SPA per i percorsi diretti gestiti da `BrowserRouter`. Nessun deploy viene eseguito da questi controlli.

## Scenari: la soluzione resta sul server

Contenuto e soluzione degli scenari (`src/domain/scenario/scenario.canonical.ts`, risposte finali in `brain.final-theory-v2.ts`, fixture `test0X-authoritative-v2`) non arrivano mai al browser. La Regia chiede «prepara lo scenario» e lo costruisce la Edge Function `prepare-game-scenario`, con la sessione Staff di chi la chiama, quindi le RPC controllano comunque i permessi. Un test (`scenario.preparation.test.ts`) fallisce se un modulo caricato dall'app importa di nuovo questi file.

Dopo aver modificato uno scenario o il suo builder:

1. `npm run build:scenario-fn`: rigenera `supabase/functions/prepare-game-scenario/generated/scenario-preparation.js`.
2. `npx supabase functions deploy prepare-game-scenario`: va eseguito anche al primo rilascio di questa funzione, prima della serata. Senza la funzione la Regia non può preparare nuovi scenari.

## Documentazione

- `AGENTS.md`: contratto permanente di lavoro.
- `docs/PRODUCT_PRD.md`: prodotto, scope e criteri di accettazione.
- `docs/ARCHITECTURE.md`: confini e flussi tecnici.
- `docs/DOMAIN_MODEL.md`: entità e invarianti.
- `docs/DATABASE.md`: piano schema, RLS, RPC e migrazioni.
- `docs/SECURITY.md`: modello minacce e controlli.
- `docs/REALTIME.md`: Broadcast privato e refetch.
- `docs/UX_SPEC.md`: Player Terminal e Control Room.
- `docs/TEST_STRATEGY.md`: gate di validazione.

## Audit locale

Risultati e limiti della revisione del 3 ottobre 2026: `docs/CODE_AUDIT_2026-10-03.md`.
