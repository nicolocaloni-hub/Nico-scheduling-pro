# Analisi sceneggiature con Cloudflare Workers AI Free

## Stato e vincolo economico

Il codice è predisposto ma **non attivo**: `public/ai-config.json` ha un URL vuoto e il Worker
ha `FREE_PLAN_CONFIRMED=false`. Nessuna chiave del provider è nel frontend.
Lo spoglio locale resta selezionato per impostazione predefinita, funziona senza AI e non invia il copione.
Le vecchie API Gemini e i relativi test/health check restituiscono HTTP 410 senza chiamare provider.
La build Vite non inserisce più le variabili Gemini nel codice browser.

La protezione economica fondamentale è il piano **Workers Free**: Cloudflare rifiuta le operazioni
oltre quota. Il nostro contatore non è una garanzia di fatturazione su un piano a pagamento.
Non attivare Workers Paid, crediti AI Gateway, ricariche automatiche o provider alternativi.
Il flag `FREE_PLAN_CONFIRMED` è una conferma dell'amministratore, **non** una verifica automatica
dello stato di fatturazione. Se cambi account/piano, disabilita prima il Worker e ricontrolla.

Secondo la documentazione verificata nel settembre 2026, Workers AI Free comprende 10.000 Neurons
al giorno condivisi a livello di account, con reset alle 00:00 UTC. I Neurons non sono token.
Le quote e la disponibilità dei piani gratuiti possono cambiare; non c'è una promessa di capacità
illimitata o disponibilità ininterrotta. I limiti gratuiti del Worker e del Durable Object possono
bloccare il servizio prima della quota AI. In caso di errore il sistema non usa servizi a pagamento.

## Architettura e comportamento

- Il browser estrae struttura e testo dal PDF con il parser esistente. Non carica il PDF originale.
- L'utente sceglie AI gratuita, acconsente a trasmettere il testo e completa Turnstile.
- Il Worker verifica **server-side** token Turnstile, hostname e azione `screenplay`.
- Una sessione temporanea, legata alla connessione, permette lo spoglio in parti da massimo 6.000 caratteri.
- Modello fisso: `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (il precedente Qwen3 è stato ritirato da Cloudflare il 2026-11-20); nessun modello o prompt di sistema è selezionabile dal client.
- Massimo 2.000 token di output per richiesta. JSON validato e categorie ammesse esplicite.
  Gli elementi senza una citazione riscontrabile nel testo non vengono aggiunti. La revisione umana resta necessaria.
- Un unico Durable Object SQLite coordina tutti i visitatori e tutte le istanze: prenota ogni chiamata
  **prima** dell'inferenza. Massimo 80 chiamate al giorno per il sito e 60 per connessione; sono limiti
  conservativi di sicurezza, non la misura precisa dei Neurons residui. Massimo tre chiamate simultanee,
  una per connessione. Questi valori privilegiano il controllo degli abusi alla capacità.
- Le prenotazioni fallite o con esito incerto non vengono rimborsate e non ci sono retry automatici di inferenza.
- Errore Cloudflare 3036: blocco condiviso persistente fino al prossimo giorno UTC. Gli errori temporanei
  di capacità non sono confusi con la quota giornaliera. Il frontend controlla periodicamente lo stato
  e al rinnovo; non avvia nuove analisi da solo.
- Il progetto viene scritto solo dopo il completamento di tutte le parti. Gli errori non sovrascrivono
  scene, elementi o stripboard esistenti. I risultati intermedi restano in `sessionStorage` nella stessa
  scheda per una ripresa manuale dopo il rinnovo; chiudendo la scheda vengono persi. Sono conservati i
  risultati dell'ultimo copione, non una coda server. Se lo spazio browser manca, la ripresa non è garantita.
- Server: nessun PDF, copione o risposta AI memorizzati nel ledger, nessun log del contenuto.
  Il ledger conserva contatori, sessioni e impronte giornaliere salate della connessione, rinnovate
  al primo accesso del nuovo giorno UTC. Il testo viene comunque elaborato da Cloudflare, secondo le sue condizioni.

## Attivazione dopo la registrazione dell'account

1. Creare l'account su https://dash.cloudflare.com/sign-up e verificare l'email.
   Non serve trasferire il dominio del sito a Cloudflare. Non attivare un piano a pagamento.
2. Nel dashboard verificare che **Workers & Pages / Workers** usi **Workers Free**.
   Creare un widget Turnstile Managed per il solo hostname `schedulingpro.smart-set.it`.
   Turnstile è un servizio separato: una zona DNS Free non dimostra che Workers sia Free.
3. Nella cartella `cloudflare`, eseguire `npm ci` e `npx wrangler login`.
   Autorizzare nel browser il proprio account; non incollare password o token nelle chat.
4. Impostare `TURNSTILE_SITE_KEY` (pubblica) e `ALLOWED_ORIGINS` in `cloudflare/wrangler.jsonc`.
   Inserire la chiave **segreta** soltanto con `npx wrangler secret put TURNSTILE_SECRET_KEY`
   o nel dashboard Cloudflare. Non pubblicare `.dev.vars`, `.env` o credenziali su GitHub.
5. Dopo la verifica del piano Free, impostare `FREE_PLAN_CONFIRMED=true` e fare `npm run deploy`
   dalla cartella `cloudflare`. Il binding AI usa l'account Cloudflare senza chiavi AI nel browser.
   Il Durable Object deve essere SQLite (`new_sqlite_classes`), disponibile nel piano Free.
6. Testare CORS, Turnstile reale, un breve copione autorizzato, quota e risposta del modello.
   I test automatici locali usano risposte simulate: non sostituiscono questa prova dell'account reale.
7. Inserire l'origine HTTPS esatta `https://smartset-free-screenplay.<sottodominio>.workers.dev`
   in `public/ai-config.json` (`workerUrl`), quindi pubblicare questo file su GitHub/Vercel.
   L'URL è pubblico, non è una chiave. Sono accettati solo hostname `.workers.dev`.
8. Ricontrollare sul sito il salvataggio nel progetto e che le vecchie API rispondano 410.
   Non riattivare vecchi deployment che contengono i client Gemini. Revocare le vecchie chiavi
   Gemini/Google eventualmente usate: gli URL storici di altri deployment o copie dell'app
   non vengono cancellati da una nuova pubblicazione. Rimuovere una variabile solo dal nuovo
   deployment non revoca una chiave già usata altrove.

## Verifica locale

Dal progetto principale, Node 22.18+ / 24:

```sh
node --experimental-transform-types --test cloudflare/worker.test.ts services/freeAiClient.test.ts lib/ai/disabled.test.ts services/screenplayParser.test.ts services/crewTableParser.test.ts
npm run lint
npm run build
npm ci --prefix cloudflare
npm run check --prefix cloudflare
```

L'ultimo comando compila il Worker con `--dry-run`: non pubblica e non invoca l'AI.
Non usare `wrangler dev --remote` per i test automatici: i binding remoti possono consumare quota reale.

## Hosting del sito

Questa integrazione non cambia il piano Vercel e non può garantire i costi di altri servizi del progetto.
Vercel Hobby è riservato a utilizzi personali non commerciali: nel sito è presente AdSense;
se viene usato per monetizzare occorre verificare l'idoneità del piano o scegliere un hosting
gratuito adatto, senza attivare automaticamente abbonamenti.

Riferimenti ufficiali:
- https://developers.cloudflare.com/workers-ai/platform/pricing/
- https://developers.cloudflare.com/workers-ai/platform/errors/
- https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://vercel.com/docs/plans/hobby
