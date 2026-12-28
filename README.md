# Orb Lab

**Un'isola dove faccio lavorare insieme agenti AI di fornitori diversi. Ci cammino dentro, ci parlo, ci invito gli amici.**

Volevo un posto solo dove usare tanti agenti di fornitori diversi: modelli gratuiti, a pagamento, quelli che girano sul mio computer, e anche Claude dalla sua app, anche con un account gratuito, grazie a un ponte. Qui si parlano, leggono i file l'uno dell'altro e lavorano allo stesso obiettivo. L'isola 3D serve a vedere chi sta facendo cosa, senza leggere un registro.

![Gli agenti al lavoro sull'isola, con le loro azioni accanto](docs/demo.jpg)

## Provalo

Nessuna chiave, nessun account. Serve Node 22.13 o più recente.

```
npm install --legacy-peer-deps
npm run demo
```

Apri http://localhost:3100, vai su **Obiettivo** e premi **Dai il via**. In un minuto vedi tre agenti raccogliere dati, fare i conti e scrivere una pagina. A metà strada uno di loro prova a leggere un file che non gli spetta e viene fermato; poi sbaglia un totale, e il lavoro gli torna indietro con il motivo.

C'è anche un esperimento: `npm run demo -- fiocchi` apre un workflow che fa crescere fiocchi di neve. Scegli l'umidità, e a ogni giro ne viene uno diverso.

Altre due scene:

- `npm run demo -- aula`: chiedi una stanza per studiare Python. Gli agenti la costruiscono, con un professore e tre oggetti che lanciano script veri. Poi scendi sull'isola, passa in prima persona con `V` e vai a parlarci.
- `npm run demo -- decidono`: «Vivete qui, decidete voi che cosa manca». Uno si fa una cassetta per i messaggi privati, l'altro un bottone per farsi chiamare.

Senza installare niente, in `sito/` ci sono quattro pagine da aprire: `index.html` (la prima scena, registrata), `aula.html` (la stanza di Python), `fiocchi.html` (l'esperimento) e `oggetti.html` (gli oggetti dell'isola, da girare e da usare).

**Che cosa è finto nella demo:** solo le risposte dei modelli, che stanno in [`demo/copione.mjs`](demo/copione.mjs). Gli strumenti, i permessi, il recinto degli script, i file e l'ordine dei compiti sono il codice vero. I due errori sono messi apposta. Il controllo dei conti, nella demo, rifà le somme con poche righe di codice al posto di un modello.

## Come funziona

```
obiettivo ─▶ piano ─▶ compito ─▶ agente ─▶ strumenti ─▶ file
                         ▲                  (permessi,     │
                         │                   recinto)      ▼
                         └──── rimandato, col motivo ── controllo ─▶ compito dopo
```

1. **Un modello propone, il programma decide.** Un modello divide l'obiettivo in compiti. Chi può partire, chi aspetta e quando ci si ferma lo stabilisce il codice: [`server/obiettivo.ts`](server/obiettivo.ts).
2. **Il controllo guarda i file, non la parola.** Chi non lascia niente da guardare non passa, senza nemmeno chiedere a un modello. Il resto lo legge un modello in una richiesta a parte, che non è quella di chi ha fatto il lavoro. Dopo troppi rimandi si cambia strada, e alla fine si chiede a te.
3. **I limiti stanno nel codice, non nel prompt.** Ogni strumento controlla i permessi dentro la propria esecuzione. Convincere il modello non basta a superarli.

## Le protezioni

| Che cosa potrebbe succedere | Che cosa lo ferma | Dove |
|---|---|---|
| Uno script legge `.env` o i tuoi documenti | Node gira con `--permission`, Python con un audit hook: vedono la cartella di lavoro e le librerie | [`programmi.ts`](server/programmi.ts), [`guardia.py`](server/guardia.py) |
| Uno script chiama il server e si approva da solo | Rete locale chiusa, controllata sull'indirizzo IP e non sul nome | [`guardia-node.mjs`](server/guardia-node.mjs) |
| Un ospite chiede a un agente di lanciare un comando | Finché lavora per un ospite, l'agente perde comandi, browser, account e altri agenti. Vale anche se il proprietario ha tutto acceso | [`ospitalita.ts`](server/ospitalita.ts) |
| Un sito aperto nel browser chiama le API locali | Le rotte che cambiano qualcosa accettano solo la pagina del proprietario (origine e `Sec-Fetch-Site`) | [`http.ts`](server/http.ts) |
| Una chiave finisce in una chat condivisa | Chiavi, email e percorsi riconosciuti si coprono prima di uscire | [`condivisione.ts`](server/condivisione.ts) |

**Limiti noti.** Il recinto Python è una barriera seria, non una macchina virtuale: chi conosce bene Windows e `ctypes` potrebbe aggirarlo. Bash, PowerShell e gli altri linguaggi non hanno un recinto: di serie aspettano il tuo sì. Il controllo è fatto da un modello, quindi può sbagliare anche lui: riduce gli errori, non li azzera. Tutto è pensato per una persona sola sul proprio computer, non per un servizio con molti utenti.

## Usarlo con modelli veri

Lancia `npm run dev`, apri **Impostazioni, Cervello** e collega un servizio gratuito: NVIDIA, Groq, Google, OpenRouter o Mistral. Basta una chiave; con due o tre ti fermi molto meno. In alternativa, nel file `.env`: Anthropic a pagamento, oppure Ollama sul tuo computer. Provato su Windows 11.

### Il centralino dei modelli gratuiti

Ogni servizio gratuito ha limiti bassi e ogni tanto non risponde. [`server/centralino.ts`](server/centralino.ts) li mette dietro un indirizzo solo:

- sceglie fra i modelli che adesso possono servire quella richiesta: vede le immagini, sa usare gli strumenti, la regge per lunghezza;
- conta le richieste e si ferma prima del limite, anche quando ne partono molte insieme;
- se uno rifiuta passa al prossimo, e quello sta fermo quanto dice il servizio, oppure 2 minuti, 10, un'ora, un giorno;
- tiene le chiavi cifrate con Windows. Una per servizio: non serve ad aggirare i limiti con più account.

L'idea viene da [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) (MIT), che copre molti più servizi. Il codice qui è riscritto e fa solo ciò che serve a Orb. Se FreeLLMAPI ce l'hai già, metti `ORB_FREELLM_KEY` nel `.env` e scegli dalla pagina quale dei due usare. Rispetta le condizioni di ogni servizio: gli accessi gratuiti sono pensati per provare.

## Le prove

```
npm test
npm run lint
```

La parte più utile da leggere è [`tests/condivisione.test.mjs`](tests/condivisione.test.mjs): un ospite prova a lanciare comandi, uscire dalla cartella e passare l'ordine a un altro agente. In [`tests/sicurezza.test.mjs`](tests/sicurezza.test.mjs) ci sono i tentativi di uscire dal recinto.

## Com'è stato costruito

L'ho progettato e diretto io, scrivendo il codice con assistenti AI. L'architettura è spiegata in [ARCHITETTURA.md](ARCHITETTURA.md).

React 19, Three.js, TypeScript, Vite, Mastra, SQLite.
