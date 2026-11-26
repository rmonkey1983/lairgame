# Show dal vivo — design della nuova grafica, voce e schermo sala

**Data:** 26 novembre 2026 · **Stato:** in attesa di approvazione · **Branch di partenza:** `feature/table-scoring-v1` (`32e0e02`)

## 1. Intento

Il committente vuole che Liar System abbia **un'anima e una personalità sua** e che la serata abbia **impatto**: più tecnologia e più spettacolo, con un'interfaccia per gli ospiti che resti **semplice e intuitiva**. Questo progetto copre solo la parte visiva e sonora. Automazione della serata, tavoli adattivi, pre-registrazione con caparra e azioni automatiche del Liar Brain sono progetti separati, da fare dopo.

Decisioni prese con il committente:
- **Stile:** "Show dal vivo" (scelto tra Noir teatrale, Dossier e Show): energia da game show, conto alla rovescia, "temperatura" della sala, luci al neon rosse. Mockup di riferimento: `LIAR_SYSTEM/.superpowers/brainstorm/79371-1795694798/content/show-dal-vivo.html`.
- **Voce:** Liar System parla in sala con **voce, musica e suoni**, dallo schermo della sala. I telefoni restano muti.
- **Costruzione:** **a tappe** sull'app esistente, una schermata alla volta, non una riscrittura.

## 2. Obiettivi

1. Lo **schermo della sala** diventa il palco: atto in corso, orologio grande, polso dei tavoli, narratore con voce e sottotitoli, suoni nei momenti chiave.
2. Il **telefono** ha tre momenti forti nello stile Show: arrivo, atto in corso, voto. Ogni schermata ha una sola azione principale.
3. **Liar System è un personaggio**: un conduttore diretto, incalzante, ironico, con frasi scritte per ogni momento e più varianti, così non si ripete.
4. Le altre schermate del giocatore vengono allineate allo stesso linguaggio.
5. Si correggono i difetti UX già trovati (§7).

## 3. Non-obiettivi

- Le fasi **non** avanzano da sole: il MC continua a cambiare atto a mano. Il conto alla rovescia mostra il tempo **suggerito** (`gameActs[*].minutes`), non comanda nulla. L'automazione è il progetto successivo.
- Nessuna azione automatica del Liar Brain, nessuna pre-registrazione, nessun cambio a regole o punteggi.
- Nessuna voce generata in tempo reale durante la serata.
- La Regia non prende lo stile neon: resta uno strumento sobrio e leggibile.

## 4. Anti-obiettivi (fallimento anche se "funziona")

- Gli ospiti passano **più tempo al telefono** di prima. Il principio resta "telefono in tasca": il telefono non manda notifiche, non vibra per la temperatura e mostra il timer solo quando lo apri. Il richiamo continuo è sullo schermo della sala.
- Il narratore **mette in imbarazzo una persona**. Commenta solo tavoli interi e con ironia, mai una persona, mai un ruolo (Game Design V1 §4).
- Il narratore **mente sui fatti** o rivela indizi, ruoli o la soluzione prima del reveal. Mente solo il Bugiardo.
- Lo schermo della sala **perde segreti**: niente ruoli, niente teorie dei tavoli, niente punteggi prima del reveal (vale già oggi in `AdminStagePage`).
- Telefoni modesti che **scattano** per effetti grafici pesanti.
- Musica o suoni **senza licenza** d'uso.

## 5. Vincoli

- `AGENTS.md`: PostgreSQL resta la fonte di verità; Realtime solo per svegliare e poi rileggere; niente segreti nel browser; RLS deny-by-default; nessuna operazione Supabase remota senza richiesta esplicita.
- **Privacy:** la "temperatura" nasce solo da segnali già registrati dal gioco (teorie, missioni, indizi letti, voti), aggregati per tavolo. Mai microfono, fotocamera o posizione.
- **Telefoni:** larghezza 360–430 px, `prefers-reduced-motion` rispettato (già gestito da `motionOk()` in `src/lib/motion.ts`), vibrazioni già presenti in `src/lib/haptics.ts`.
- **Browser e audio:** i browser bloccano l'audio finché non c'è un gesto. Lo schermo sala deve avere un gesto di avvio (il pulsante "Schermo intero" esistente può fare anche da "Accendi il suono").
- **Rete:** l'audio della voce e dei suoni è precaricato all'apertura dello schermo sala, così un calo di rete durante la serata non lo interrompe.
- Testi in italiano. Il logo ufficiale resta invariato.
- Nota di contesto: il brief interno "low smartphone" del 31/10 (`Desktop/26c_acclb_low_smartphone_founder_brief.txt`) toglieva timer e indicatori dal telefono. Questo design li riporta solo come informazione passiva quando il telefono è aperto, senza notifiche; il carico principale va sullo schermo della sala.

## 6. Approcci considerati

| | Approccio | Pro | Contro |
|---|---|---|---|
| **A (scelto)** | A tappe sull'app di oggi: prima i token di stile, poi una schermata alla volta | Risultato visibile dopo ogni tappa; i test esistenti fanno da rete; rischio basso | Per un po' convivono schermate vecchie e nuove |
| B | Prima una libreria di componenti completa, poi migrazione di tutto | Più ordinato | Molto tempo senza risultati visibili; rischio più alto |
| C | Schermo sala come app separata, telefoni con ritocco leggero | Show in sala più potente | Due prodotti da mantenere |

Scelto **A** dal committente: il lavoro è grande e conviene provarlo in sala un pezzo alla volta.

## 7. Cosa si costruisce, a tappe

### Tappa 1 — Linguaggio visivo
- Token in `src/styles/globals.css` per lo stile Show, accanto a quelli esistenti: nero profondo, rosso neon con bagliore, accento arancio, numeri grandi in Archivo 800 a cifre fisse.
- Il naso del Bugiardo diventa la firma: una linea rossa luminosa che "cresce" nei momenti chiave (inizio atto, indizio, verdetto), costruita sull'animazione GSAP già esistente in `PlayerMoments.tsx`.
- Componenti base riusabili: intestazione d'atto, conto alla rovescia, barra "polso", pulsante primario, scheda candidato.
- I bagliori sono solo `box-shadow` e `text-shadow` su pochi elementi; niente filtri o sfocature su aree grandi.

### Tappa 2 — Schermo della sala come palco
- Ricostruzione di `src/pages/admin/AdminStagePage.tsx` sul mockup: atto, titolo, orologio grande, i tavoli con il loro polso, frase del narratore sottotitolata in basso.
- **Motore audio** solo per lo schermo sala: musica di fondo per atto, effetti per i momenti chiave, voce del narratore; volume e "silenzia" controllabili dalla Regia; precaricamento all'avvio.
- Le schermate esistenti dello schermo sala (QR d'ingresso, svelamento, classifica) passano allo stile nuovo con le stesse regole sui segreti.

### Tappa 3 — Il narratore
- Catalogo delle frasi in un modulo di dominio (per esempio `src/domain/narrator/narrator.lines.ts`): per ogni evento più varianti, ognuna con testo e file audio associato.
- Eventi minimi: apertura sala, inizio di ogni atto (I–VIII), indizio rilasciato, tavolo troppo tranquillo, tavolo in fermento, voto aperto, ultimo minuto, voto chiuso, attesa del reveal, pareggio, vincitore.
- La scelta della variante non deve ripetere la stessa frase nella stessa serata.
- I file audio si generano **prima** della serata, con uno script locale (sintesi vocale italiana) o da registrazioni di un doppiatore. Il catalogo non cambia tra le due fonti.

### Tappa 4 — I tre momenti del telefono
- **Arrivo** (sala d'attesa): nome, tavolo e posto, contatore dal vivo di chi è arrivato, frase del narratore.
- **Atto in corso:** intestazione d'atto, conto alla rovescia del tempo suggerito, frase del narratore, eventuale missione, polso del tavolo e della sala.
- **Voto:** schede grandi con nome e tavolo, conto alla rovescia, scelta della confidenza, un solo pulsante.

### Tappa 5 — Le altre schermate del giocatore
Ingresso, profilo, ruolo, indizi, teorie del tavolo, svelamento, feedback: stesso linguaggio, nessun cambio di flusso.

### Tappa 6 — Difetti UX già trovati
- Profilo: il contatore passa da "1/4" a "1/3"; deve essere un solo percorso numerato.
- Profilo: la prima e la terza domanda sono quasi uguali ("Come vuoi partecipare?" e "Come vivi il tavolo?"). Resta la decisione su quale tenere (§10).
- Profilo: il pulsante "Continua" attivo è poco visibile; anche "Continua senza foto" sembra disattivato.
- Liar Brain in Regia: etichette tecniche ("NO_ACTION", "table-1") da tradurre in italiano leggibile, con il numero del tavolo.

## 8. Dati nuovi richiesti

Solo migrazioni additive.
- **Ora di inizio della fase**: oggi il timer della Regia parte dal momento in cui si apre la pagina (`RegiaDashboardGrid.tsx`, `sessionStorage`). Serve un `narrative_phase_changed_at` sul gioco, impostato a ogni cambio di fase, così telefoni, schermo sala e Regia mostrano lo stesso tempo.
- **Contatore degli arrivati** per il telefono: numero di giocatori entrati nella partita, senza nomi.
- **Polso per tavolo**: un indice 0–1 per tavolo calcolato lato server dall'attività recente già registrata (teorie del tavolo inviate o riviste, missioni confermate `brain_missions.acknowledged_at`, conferme del ruolo, voti) in una finestra di tempo. Oggi il database non registra quando un indizio viene letto: non è un segnale disponibile e questo progetto non lo aggiunge. Il giocatore vede solo il proprio tavolo e la sala intera; lo schermo sala vede tutti i tavoli. Mai valori per persona.
- **Limite noto:** il polso misura l'attività sul telefono, non quanto si parla. Un tavolo che discute molto a telefoni chiusi può risultare "tranquillo". Per questo il narratore lo punzecchia con leggerezza e mai prima di metà atto.

## 9. Verifica

- Vitest per i componenti nuovi e per la scelta delle varianti del narratore.
- pgTAP per le RPC nuove (accessi negati ad anon, nessun dato per persona, niente ruoli).
- Prova nel browser a 375×812 e 1920×1080 a ogni tappa, con screenshot.
- Prova con `prefers-reduced-motion` attivo.
- Prova audio: lo schermo sala parte muto, si accende con un gesto e continua senza rete dopo il precaricamento.

## 10. Lasciato al costruttore e decisioni prese da me (Claude)

Decisioni mie, correggibili:
- Titoli in Archivo 800 nello stile Show; Rakkas resta per logo e nomi degli atti nei sipari.
- Il conto alla rovescia, a tempo scaduto, non va in negativo: mostra "Ultimi minuti" con una pulsazione lenta.
- Senza pre-registrazione il contatore mostra solo gli arrivati ("23 a tavola"), non "su 26 attesi".
- Musica ed effetti da librerie con licenza d'uso commerciale gratuita o generati, con l'elenco delle licenze in `public/audio/LICENSES.md`.
- La Regia controlla volume e silenzio dello schermo sala.

Lasciato al costruttore: struttura interna dei componenti, nomi dei token, formato e compressione dei file audio, finestra di tempo del polso (proposta: ultimi 5 minuti).

Da decidere con il committente prima della tappa indicata:
- **Prima della tappa 3:** voce sintetica (quale servizio e con quale costo) oppure doppiatore.
- **Prima della tappa 6:** quale domanda del profilo tenere tra la prima e la terza.
