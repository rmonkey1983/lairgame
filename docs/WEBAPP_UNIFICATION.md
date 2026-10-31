# Unificazione delle web app

## Decisione

`/Users/monkeyp_h/Desktop/liar-system` è l’unica app ufficiale di Liar System.

La cartella `/Users/monkeyp_h/Downloads/liar-system-webapp-v2` resta un archivio legacy per:

- riferimenti visuali della demo;
- screenshot e direzione artistica;
- materiale PRD e handoff;
- confronto durante la QA.

## Cosa è stato unificato

- direzione visiva Home: nero, rosso, avorio, tipografia editoriale;
- composizione responsive Home;
- shell Player e accesso Regia coerenti con la demo;
- asset ufficiale del logo in `public/logo-ufficiale.png`.

## Cosa non va trasferito

`app.js`, `domain.mjs` e `preview-standalone.html` della demo usano uno stato locale simulato. Non devono diventare una seconda autorità applicativa: per l’app reale restano autoritativi PostgreSQL, RPC, RLS e le sessioni Supabase.

## Comando unico

```bash
cd /Users/monkeyp_h/Desktop/liar-system
npm run dev
```
