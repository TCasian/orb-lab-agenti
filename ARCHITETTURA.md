# Com'è fatto Orb Lab

Un'app React con un server che gira dentro Vite. Il server tiene la vita di Orb; la pagina la mostra e la guida.

## Server

```
orbServer.ts            Solo l'elenco delle aree: monta il router e fa nascere la vita
server/router.ts         Corrispondenza esatta fra metodo + percorso e rotta
server/rotte/            Un file per area
server/vita.ts           Quando si sveglia Orb, coda dei messaggi, consegne alla pagina, fotografia della stanza
server/mondo.ts          L'isola: tempo, meteo, piante, abitanti, costruzioni. Va avanti senza chiamare modelli
server/mondoUsi.ts       Cosa succede usando un oggetto, e parlare con gli altri
server/ospiti.ts         Un Claude Desktop che entra sull'isola: chiave, permessi, estensione .mcpb
claude/ospite.mjs        Il ponte: MCP per Claude Desktop, riga di comando per Desktop Commander
server/orb/turno.ts     Un turno: contesto, modello, azioni, registro
server/orb/             prompt.ts, sessione.ts, creazioni.ts
server/agenti.ts         Gli agenti e le loro missioni (agentSwarm.ts li conserva)
server/obiettivo.ts      L'obiettivo: compiti, ordine, controlli, rimandi. È il cuore: da leggere per primo
server/ospitalita.ts     Che cosa può fare un agente mentre lavora per un ospite
server/diretta.ts        La pagina condivisa in diretta
```

### Il cervello (server/mastra)
```
runOrb.ts       Un turno col modello: strumenti, riserve, promesse non mantenute, corsia rapida per le chiacchiere
models.ts        Quali modelli, in che ordine, quando passare a un altro
tools.ts         Tutti gli strumenti, ognuno con i suoi permessi
contesto.ts      Cosa le si dice a ogni turno
ripetizioni.ts   La stessa chiamata nello stesso turno non riparte
```

### Gli strumenti
```
lavoro.ts        Il piano: un passo per volta, chiuso solo con una prova
programmi.ts     Esegui: ogni linguaggio. Python e Node nel recinto, gli altri con il sì
esecuzioni.ts    Python; guardia.py è il suo recinto, guardia-node.mjs quello di Node
pacchetti.ts     Librerie PyPI e npm
navigatore.ts    Il browser (Edge senza finestra), visto e guidato dalla pagina
accessi.ts       Account e chiavi concessi; cifra.ts li cifra con Windows
vista.ts         Gli occhi: Qwen, poi Gemini
sharedMemory.ts  I ricordi, con copie e ripristino
stanzaFs.ts      Scritture nella stanza, con le ultime 3 versioni di ogni file
github.ts · web.ts · controlloCodice.ts
```

### Chi può fare cosa
- `permissions.ts`: gli interruttori della pagina. `sicurezza.ts`: quelli che vivono sul server.
- `approvazioni.ts`: ciò che aspetta un sì. Se non arriva subito resta in lista e Orb fa altro.
- Le rotte che cambiano qualcosa accettano solo la pagina dell'Architetto.
- Bash, PowerShell, Go, Rust, Java e i comandi NON hanno un recinto: per questo chiedono sempre, finché non si toglie l'interruttore.

## Pagina

```
src/App.tsx                  Solo l'impalcatura
src/lab/useLaboratorio.ts    Mette insieme i pezzi
src/lab/use*.ts              Un argomento per file: corpo, voce, gesti, oggetti, mondi, archivio, diario…
src/lab/useOrb.ts           La conversazione e ciò che Orb fa nella stanza
src/lab/useVita.ts           Il filo con il server: chi guida, cosa salvare, cosa è arrivato
src/components/pannelli/     Un file per scheda; leggono tutto da useLab()
src/lab/useMondo.ts          Il filo con l'isola: la riceve dal server e rimanda solo ciò che cambia qui
src/mondo/                   Catalogo e regole, uguali per server e pagina
src/components/isola/        L'isola 3D: arredi, stanze, cielo, personaggi, schermata di gioco
src/components/three/        Gli oggetti disegnati e il laboratorio che li costruisce
```

### Quanto pesa l'isola sui modelli
`server/orb/quantoMondo.ts` decide per ogni turno: niente durante un lavoro, una riga e lo strumento quando Orb è libera, le istruzioni per disegnare solo a chi prova a costruire qualcosa che nel catalogo non c'è. Meteo, passeggiate e mobili li muove il server senza chiamare modelli.

### Aggiungere un oggetto all'isola
1. Una voce in `src/mondo/catalogo.ts` (nome, usi, dove sta).
2. Il suo aspetto in `src/components/isola/arredi.ts`.
3. Se fa qualcosa di suo, un `case` in `server/mondoUsi.ts`.

Una pagina sola guida per volta: quella toccata per ultima. Le altre guardano.

## File che non vanno nel repository
`.orb-vita.json` (chat, impostazioni) · `.orb-mondo.json` (l'isola) · `.orb-ospiti.json` (la chiave degli ospiti) · `.orb-accessi.json` (cifrato) · `.orb-sicurezza.json` · `.orb-swarm.json` · `.orb-lavoro.json` · `stanza/` · `libreria/` · `archivio/` · `logs/`

## La demo
`demo/avvia.mjs` accende un finto servizio di modelli, compatibile con le API di OpenAI, e lancia il server su uno stato nuovo in `.demo/`. L'app non sa di essere in una demo: cambia solo l'indirizzo del modello. `demo/copione.mjs` decide le risposte guardando la richiesta, senza memoria. `demo/sito.mjs` fa girare tutto da capo e ne ricava `sito/index.html`.

## Prove
`npm test`. Il giro completo con un modello finto: `node tests/turno-finto-check.mjs`, in una copia chiamata `orb-prova`.
