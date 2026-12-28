import type { Ritocchi } from './terreno.ts';
import type { Modello } from './modelli.ts';
import { SCUOLA } from './scuola.ts';

/**
 * Il catalogo dell'isola: oggetti e luoghi.
 * Lo leggono sia il server (che fa valere le regole) sia la pagina (che disegna):
 * un oggetto nuovo si aggiunge qui e in components/isola/arredi.ts.
 */
export type Uso = { id: string; nome: string; /** Cosa va detto insieme all'uso, se serve. */ chiede?: string };
export type Voce = {
  nome: string; cosa: string; /** Ingombro in unità di stanza (una stanza è larga 360). */ raggio: number;
  /** Arriva da solo sull'isola: non si costruisce. */ trovato?: boolean; dove: 'dentro' | 'fuori' | 'ovunque'; usi: Uso[];
};
const u = (id: string, nome: string, chiede?: string): Uso => ({ id, nome, ...(chiede ? { chiede } : {}) });

export const OGGETTI = {
  desk: { nome: 'Scrivania', cosa: 'Qui si scrive e si programma. Mostra i lavori aperti.', raggio: 52, dove: 'dentro', usi: [u('lavora', 'Guarda i lavori')] },
  obsidian: { nome: 'Libreria dei ricordi', cosa: 'Gli appunti veri del vault: ne apre uno a caso, per ritrovare idee dimenticate.', raggio: 40, dove: 'dentro', usi: [u('leggi', 'Apri un appunto')] },
  python: { nome: 'Banco degli script', cosa: 'Gli script veri scritti nei progetti, dal più recente.', raggio: 44, dove: 'dentro', usi: [u('ispeziona', 'Guarda gli script')] },
  netbridge: { nome: 'Antenna', cosa: 'Il collegamento con internet: si illumina quando qualcuno naviga.', raggio: 32, dove: 'ovunque', usi: [u('ascolta', 'Ascolta il segnale')] },
  systasks: { nome: 'Bacheca', cosa: "Le ultime novità dell'isola.", raggio: 40, dove: 'ovunque', usi: [u('leggi', 'Leggi le novità')] },
  bed: { nome: 'Letto', cosa: 'Per dormire, soprattutto di notte.', raggio: 54, dove: 'dentro', usi: [u('dormi', 'Riposa')] },
  espresso: { nome: 'Macchina del caffè', cosa: 'Una pausa fra un lavoro e l\'altro.', raggio: 28, dove: 'dentro', usi: [u('bevi', 'Prendi un caffè')] },
  cucina: { nome: 'Cucina', cosa: 'Fornelli, pentole e barattoli.', raggio: 52, dove: 'dentro', usi: [] },
  tavolo: { nome: 'Tavolo', cosa: 'Per sedersi e parlare insieme.', raggio: 44, dove: 'ovunque', usi: [u('siedi', 'Siediti')] },
  poltrona: { nome: 'Poltrona', cosa: 'Comoda per leggere e pensare.', raggio: 30, dove: 'dentro', usi: [u('siedi', 'Siediti')] },
  camino: { nome: 'Camino', cosa: 'Fuoco vero che scoppietta. Ci si siede davanti e si stacca.', raggio: 52, dove: 'dentro', usi: [u('rilassati', 'Siediti al fuoco'), u('accendi', 'Accendi o spegni')] },
  divano: { nome: 'Divano', cosa: 'Morbido, con i cuscini e la coperta.', raggio: 46, dove: 'dentro', usi: [u('siedi', 'Siediti')] },
  tavolino: { nome: 'Tavolino da tè', cosa: 'Teiera, tazze e una candela.', raggio: 26, dove: 'dentro', usi: [u('bevi', 'Bevi un tè')] },
  cuccia: { nome: 'Cuccia del gatto', cosa: 'Il posto preferito del gatto, meglio se vicino al fuoco.', raggio: 20, dove: 'dentro', usi: [] },
  lucine: { nome: 'Lucine', cosa: 'Un filo di luci calde fra due pali. La sera cambia tutto.', raggio: 44, dove: 'ovunque', usi: [] },
  amaca: { nome: 'Amaca', cosa: 'Per dondolare guardando il cielo.', raggio: 56, dove: 'fuori', usi: [u('siedi', 'Sdraiati')] },
  tappeto: { nome: 'Tappeto', cosa: 'Scalda la stanza. Si mette dove vuoi, o non si mette.', raggio: 60, dove: 'ovunque', usi: [] },
  lamp: { nome: 'Lampada', cosa: 'Luce calda, si accende e si spegne.', raggio: 22, dove: 'dentro', usi: [u('accendi', 'Accendi o spegni')] },
  plant: { nome: 'Pianta', cosa: 'Un po\' di verde.', raggio: 24, dove: 'ovunque', usi: [] },
  telescopio: { nome: 'Telescopio', cosa: 'La luna vera di stanotte e le costellazioni della stagione.', raggio: 32, dove: 'ovunque', usi: [u('osserva', 'Guarda il cielo')] },
  globo: { nome: 'Mappamondo', cosa: 'Fermalo con un dito: esce un posto vero da studiare.', raggio: 26, dove: 'dentro', usi: [u('gira', 'Fallo girare')] },
  cavalletto: { nome: 'Cavalletto', cosa: 'Dipinge ciò che descrivi. Il quadro resta appeso lì.', raggio: 28, dove: 'ovunque', usi: [u('dipingi', 'Dipingi', 'che cosa')] },
  giradischi: { nome: 'Giradischi', cosa: 'Musica per tutta la stanza.', raggio: 26, dove: 'ovunque', usi: [u('suona', 'Metti un disco')] },
  acquario: { nome: 'Acquario', cosa: 'Pesci colorati che girano piano.', raggio: 34, dove: 'dentro', usi: [u('guarda', 'Guarda i pesci')] },
  aiuola: { nome: 'Aiuola', cosa: 'Fiori sempre aperti.', raggio: 34, dove: 'fuori', usi: [] },
  albero: { nome: 'Albero', cosa: 'Fa ombra.', raggio: 34, dove: 'fuori', usi: [] },
  alveare: { nome: 'Alveare', cosa: 'Le api girano intorno ai fiori.', raggio: 24, dove: 'fuori', usi: [] },
  stagno: { nome: 'Stagno', cosa: 'Acqua ferma, ninfee e canne.', raggio: 92, dove: 'fuori', usi: [u('guarda', 'Guarda l\'acqua')] },
  panchina: { nome: 'Panchina', cosa: 'Per stare a guardare il mare.', raggio: 32, dove: 'fuori', usi: [u('siedi', 'Siediti')] },
  falo: { nome: 'Falò', cosa: 'Il posto dove ci si ritrova la sera.', raggio: 40, dove: 'fuori', usi: [u('riuniti', 'Chiama tutti'), u('accendi', 'Accendi o spegni')] },
  fontana: { nome: 'Fontana', cosa: 'Si esprime un desiderio, e resta scritto nella cronaca.', raggio: 46, dove: 'fuori', usi: [u('desidera', 'Esprimi un desiderio', 'quale desiderio')] },
  lanterna: { nome: 'Lanterna', cosa: 'Si accende da sola quando fa buio.', raggio: 16, dove: 'fuori', usi: [] },
  lavagna: { nome: 'Lavagna del traguardo', cosa: 'I compiti veri del gruppo, con chi li fa e a che punto sono.', raggio: 84, dove: 'ovunque', usi: [u('leggi', 'Leggi i compiti')] },
  maxischermo: { nome: 'Maxischermo', cosa: "L'ultima cosa consegnata dal gruppo, com'è davvero.", raggio: 92, dove: 'fuori', usi: [u('guarda', 'Guarda lo schermo')] },
  galleria: { nome: 'Galleria delle opere', cosa: 'I lavori finiti e approvati, uno per piedistallo.', raggio: 90, dove: 'ovunque', usi: [u('ammira', 'Guarda le opere')] },
  razzo: { nome: 'Razzo del traguardo', cosa: 'Cresce di un pezzo per ogni compito approvato. A traguardo raggiunto parte.', raggio: 72, dove: 'fuori', usi: [u('guarda', 'Guarda a che punto è')] },
  faro: { nome: 'Faro', cosa: 'Gira tutta la notte.', raggio: 66, dove: 'fuori', usi: [] },
  mulino: { nome: 'Mulino', cosa: 'Le pale girano sempre.', raggio: 60, dove: 'fuori', usi: [] },
  mongolfiera: { nome: 'Mongolfiera', cosa: 'Ondeggia, legata a un palo.', raggio: 56, dove: 'fuori', usi: [] },
  cupola: { nome: 'Cupola di vetro', cosa: 'Un giardino al chiuso.', raggio: 92, dove: 'ovunque', usi: [] },
  portale: { nome: 'Portale', cosa: 'Un anello di luce che gira.', raggio: 56, dove: 'ovunque', usi: [] },
  cassetta: { nome: 'Cassetta della posta', cosa: "I biglietti dell'Architetto e degli abitanti.", raggio: 18, dove: 'ovunque', usi: [u('leggi', 'Leggi la posta'), u('scrivi', 'Lascia un biglietto', 'il testo')] },
  campanello: { nome: 'Campanello', cosa: 'Suonalo e arriva chi abita quella stanza, per parlarti.', raggio: 16, dove: 'ovunque', usi: [u('chiama', 'Chiama chi abita qui')] },
  statua: { nome: 'Statua', cosa: "Il ricordo di un'impresa.", raggio: 28, dove: 'ovunque', usi: [u('ammira', 'Ammira')] },
  pino: { nome: 'Pino', cosa: 'Sempre verde, anche con la neve.', raggio: 32, dove: 'fuori', usi: [] },
  palma: { nome: 'Palma', cosa: 'Si piega verso il mare.', raggio: 26, dove: 'fuori', usi: [] },
  cespuglio: { nome: 'Cespuglio', cosa: 'Basso e fiorito.', raggio: 22, dove: 'fuori', usi: [] },
  sasso: { nome: 'Sasso', cosa: 'Liscio dal lato del mare.', raggio: 24, dove: 'fuori', usi: [] },
  meteorite: { nome: 'Meteorite', cosa: 'È caduto dal cielo. Si può studiare.', raggio: 30, trovato: true, dove: 'fuori', usi: [u('esamina', 'Esamina')] },
  bottiglia: { nome: 'Bottiglia sulla riva', cosa: "L'ha portata il mare. Dentro c'è qualcosa.", raggio: 16, trovato: true, dove: 'fuori', usi: [u('apri', 'Apri')] },
} as const satisfies Record<string, Voce>;
export type Tipo = keyof typeof OGGETTI;
/** Mostrano il lavoro del gruppo, che è uno: due uguali direbbero la stessa cosa. Ce n'è una sola per isola. */
export const UNICI: ReadonlySet<string> = new Set(['lavagna', 'maxischermo', 'galleria', 'razzo']);
/** I modelli disegnati con un'AI. Con il nome di un oggetto di serie ne cambiano l'aspetto, altrimenti sono oggetti in più. */
let modelli: Record<string, Modello> = SCUOLA;
export const impostaModelli = (m: Record<string, Modello> | undefined) => { modelli = { ...SCUOLA, ...m }; };
export const modelloDi = (tipo: unknown): Modello | undefined => (typeof tipo === 'string' && Object.hasOwn(modelli, tipo) ? modelli[tipo] : undefined);
/** Come si comporta un oggetto disegnato. Un campanello disegnato suona anche se chi l'ha fatto non l'ha scritto: serviva a quello. */
export const comeSiUsa = (m: Modello): string | undefined => m.usi?.length ? undefined : m.come ?? (/campanell|citofon|bottone per chiamare|per chiamare/i.test(`${m.nome} ${m.cosa}`) ? 'campanello' : undefined);
export const diSerie = (tipo: unknown): tipo is Tipo => typeof tipo === 'string' && Object.hasOwn(OGGETTI, tipo);
export const voce = (tipo: string): Voce | undefined => {
  const m = modelloDi(tipo), v = diSerie(tipo) ? (OGGETTI as Record<string, Voce>)[tipo] : undefined;
  if (!m) return v;
  return v ? { ...v, raggio: m.raggio } : { nome: m.nome, cosa: m.cosa || "Disegnato con un'AI.", raggio: m.raggio, dove: 'ovunque', usi: (m.usi?.length ? m.usi.map((x) => u(x.id, x.nome, x.chiede)) : diSerie(comeSiUsa(m)) ? (OGGETTI as Record<string, Voce>)[comeSiUsa(m)!].usi : [u('guarda', 'Guarda')]) as Uso[] };
};
export const COSTRUIBILI = (Object.keys(OGGETTI) as Tipo[]).filter((k) => !(OGGETTI[k] as Voce).trovato);

export type LuogoTipo = 'vuota' | 'studio' | 'biblioteca' | 'laboratorio' | 'cucina' | 'camera' | 'osservatorio' | 'giardino' | 'stagno' | 'piazza' | 'salotto' | 'bosco' | 'atelier' | 'prato' | 'rampa' | 'sala' | 'serra' | 'mostra' | 'rifugio';
type Mobile = [Tipo, number, number, number?];
export type Luogo = { nome: string; cosa: string; fuori: boolean; tema: 'classic' | 'emerald' | 'amethyst' | 'obsidian' | 'sunrise' | 'ivory'; mobili: Mobile[] };

/** Le porte stanno a metà di ogni lato: i mobili lasciano libere le due fasce centrali. */
export const LUOGHI: Record<LuogoTipo, Luogo> = {
  vuota: { nome: 'Stanza', cosa: 'quattro muri, da riempire come vuoi', fuori: false, tema: 'classic', mobili: [] },
  rifugio: { nome: 'Rifugio', cosa: 'dove si stacca, davanti al fuoco', fuori: false, tema: 'sunrise', mobili: [['tappeto', -70, -16], ['camino', -98, -138], ['divano', -98, 84, 180], ['tavolino', -78, 10], ['cuccia', -34, -66], ['obsidian', 104, -142], ['giradischi', 144, 96, 90], ['lucine', -152, 88, 270], ['plant', 134, -62], ['poltrona', 78, 104, 145]] },
  studio: { nome: 'Studio', cosa: 'dove si scrive e si progetta', fuori: false, tema: 'classic', mobili: [['tappeto', 0, 7], ['desk', 100, -128], ['obsidian', -124, -140], ['lamp', 142, -76], ['cassetta', 140, 136]] },
  biblioteca: { nome: 'Biblioteca', cosa: 'dove si leggono gli appunti', fuori: false, tema: 'sunrise', mobili: [['tappeto', 0, 7], ['obsidian', -110, -140], ['obsidian', 110, -140], ['poltrona', -100, 114, -135], ['globo', 118, 104], ['lamp', -148, 62]] },
  laboratorio: { nome: 'Laboratorio', cosa: 'dove si provano gli script', fuori: false, tema: 'obsidian', mobili: [['tappeto', 0, 7], ['python', -104, -132], ['desk', 104, -130], ['netbridge', 134, 112], ['plant', -138, 126]] },
  cucina: { nome: 'Cucina', cosa: 'dove ci si ritrova', fuori: false, tema: 'ivory', mobili: [['tappeto', 0, 7], ['cucina', -104, -138], ['espresso', 110, -142], ['tavolo', 96, 92], ['plant', 144, -70]] },
  camera: { nome: 'Camera', cosa: 'dove si dorme', fuori: false, tema: 'amethyst', mobili: [['tappeto', 0, 7], ['bed', -106, -106], ['bed', 106, -106], ['lamp', -148, 60], ['poltrona', 122, 110, 40]] },
  osservatorio: { nome: 'Osservatorio', cosa: 'dove si guarda il cielo', fuori: false, tema: 'amethyst', mobili: [['tappeto', 0, 7], ['telescopio', -96, -96], ['netbridge', 128, -132], ['globo', -128, 118]] },
  giardino: { nome: 'Giardino', cosa: 'fiori e alberi', fuori: true, tema: 'emerald', mobili: [['aiuola', -120, -96], ['aiuola', -120, 0], ['aiuola', -120, 96], ['aiuola', 110, -96], ['albero', 126, 112], ['lanterna', -48, 140]] },
  stagno: { nome: 'Stagno', cosa: 'acqua e silenzio', fuori: true, tema: 'emerald', mobili: [['stagno', -36, 24], ['panchina', 126, -110, 0], ['lanterna', 140, 60], ['albero', -140, -130]] },
  piazza: { nome: 'Piazza', cosa: 'dove ci si incontra', fuori: true, tema: 'emerald', mobili: [['falo', 6, 20], ['panchina', -110, 20, -90], ['panchina', 6, 134, 180], ['systasks', 122, -116], ['cavalletto', 126, 96], ['lanterna', -140, -130], ['lanterna', 148, 148]] },
  salotto: { nome: 'Salotto', cosa: 'dove si sta insieme', fuori: false, tema: 'sunrise', mobili: [['tappeto', 0, 7], ['poltrona', -112, 88, -50], ['poltrona', 112, 88, 50], ['giradischi', 120, -152], ['tavolo', -100, -110]] },
  bosco: { nome: 'Bosco', cosa: 'dove perdersi un po\'', fuori: true, tema: 'emerald', mobili: [['albero', -120, -110], ['albero', 116, -120], ['albero', -110, 110], ['albero', 124, 90], ['lanterna', 60, 140]] },
  atelier: { nome: 'Atelier', cosa: 'dove si dipinge', fuori: false, tema: 'ivory', mobili: [['tappeto', 0, 7], ['cavalletto', -100, -120], ['cavalletto', 100, -120], ['cavalletto', -120, 100], ['lamp', 136, 110]] },
  rampa: { nome: 'Rampa di lancio', cosa: 'dove il lavoro del gruppo prende forma', fuori: true, tema: 'emerald', mobili: [['razzo', 78, 30], ['lavagna', -66, -122], ['lanterna', -148, 60], ['lanterna', 40, 148]] },
  sala: { nome: 'Sala del consiglio', cosa: 'dove si decide insieme', fuori: false, tema: 'classic', mobili: [['tappeto', 0, 7], ['globo', 140, -140], ['tavolo', 0, 20], ['poltrona', -66, -62, -39], ['poltrona', 66, -62, 39], ['poltrona', 96, 100, 130], ['lamp', -146, -110], ['plant', -140, 120]] },
  serra: { nome: 'Serra', cosa: 'piante anche d\'inverno', fuori: true, tema: 'emerald', mobili: [['cupola', -20, -20], ['aiuola', 122, 60], ['aiuola', -110, 120], ['lanterna', 140, -120]] },
  mostra: { nome: 'Mostra', cosa: 'dove si vede ciò che è stato fatto', fuori: true, tema: 'emerald', mobili: [['maxischermo', 0, -112], ['galleria', 0, 40], ['lanterna', -148, 120], ['lanterna', 148, 120]] },
  prato: { nome: 'Prato', cosa: 'erba e basta, da riempire come vuoi', fuori: true, tema: 'emerald', mobili: [] },
};
/** L'isola com'è il primo giorno, intorno allo studio che c'era già. Le stanze coperte stanno dietro: così non nascondono niente. */
export const PRIMA_ISOLA: Array<[LuogoTipo, number, number]> = [
  ['osservatorio', -1, -1], ['laboratorio', 0, -1], ['camera', 1, -1], ['biblioteca', -1, 0], ['cucina', 1, 0], ['stagno', -1, 1], ['giardino', 0, 1], ['piazza', 1, 1],
];
/** Quante stanze possono fare gli agenti da soli; l'Architetto arriva al doppio. */
export const MAX_STANZE = 20, MAX_STANZE_TUE = 40;
export const MAX_OGGETTI_STANZA = 24;


// ── Lo stato dell'isola, come viaggia fra server e pagina ──
export type Meteo = 'sereno' | 'nuvoloso' | 'pioggia' | 'temporale' | 'nebbia' | 'neve';
export type Ora = 'vera' | 'alba' | 'giorno' | 'tramonto' | 'notte';
export type Umore = 'calm' | 'happy' | 'curious' | 'energetic' | 'alert' | 'angry' | 'question' | 'perplexed';
export type Abitante = {
  /** L'Architetto l'ha chiamato col campanello: fino a quest'ora resta lì ad ascoltarlo. */ chiamato?: number;
  /** Una persona in visita, non un agente: la muove la sua pagina. */ amico?: boolean;
  id: string; nome: string; colore: string; stanza: string; x: number; z: number; /** Dove guarda, in unità di stanza. */ verso?: { x: number; z: number };
  fa: string; oggetto?: string; lavora?: boolean; /** Ha appena salvato qualcosa: lo stampa, poi lo porta in libreria. */ porta?: { f: string; c: string; fase: 'stampa' | 'porta'; m: string }; dorme?: boolean; /** Dorme perché è spento, non perché è notte. */ riposa?: boolean; dice?: { testo: string; fino: number }; prossima: number;
};
export type Fatto = { t: string; chi: string; testo: string; tipo?: 'evento' | 'costruito' | 'parole'; /** Parole fra poche persone: gli altri abitanti non le leggono. */ fra?: string[] };
/** Un messaggio per l'Architetto, che la pagina mette in chat. */
export type PerTe = { /** Ciò che ha consegnato, da aprire con un clic. */ file?: string[]; /** Scritto da un amico in diretta. */ amico?: boolean; /** È andato da solo agli agenti. */ passato?: boolean; /** La chat a cui risponde, se si sa. */ chat?: string; /** Che cosa aspetta dall'Architetto: merita un avviso. */ chiede?: string; /** Nella chat Gruppo: che cos'è e a chi è detto. */ tipo?: 'passo' | 'fatto' | 'rimandato' | 'piano' | 'chiede'; verso?: string; id: number; t: string; da: string; colore: string; testo: string };
const COLORI_OSPITI = ['#14a396', '#e0733d', '#5b7fe0', '#c2559a', '#8f9b2e', '#8a5fd0', '#d1a12a', '#4a9d5b'];
/** Ogni invitato ha un colore suo, sempre lo stesso: serve a distinguerli in chat e sull'isola. */
export const coloreOspite = (nome: string): string => { const n = /(\d+)$/.exec(nome); return COLORI_OSPITI[(n ? Number(n[1]) - 1 : nome === 'Claude' ? 0 : [...nome].reduce((t, c) => t + (c.codePointAt(0) ?? 0), 0)) % COLORI_OSPITI.length] ?? COLORI_OSPITI[0]; };
/** posta: messaggi non ancora letti. ponte: risponde da solo. risponde: ci sta pensando adesso. */
export type Invitato = { nome: string; posta: number; ponte: boolean; risponde: boolean; /** Perché dorme, se dorme. */ dorme?: string; /** Il ponte va riscaricato: non sa usare i file e tiene la memoria per conto suo. */ vecchio?: boolean; /** Gli mancano codice, web e browser. */ indietro?: boolean; missione?: MissioneVista };
/** La missione di un Claude, come la mostra la pagina. */
export type MissioneVista = { testo: string; stato: 'al lavoro' | 'finita' | 'bloccata' | 'in pausa'; perche?: string; passo: number; max: number; ultimo?: string; file: string[]; pensa: boolean };
/** Il lavoro del gruppo, come lo mostrano le costruzioni dell'isola. */
export type LavoroVista = {
  traguardo: string; stato: string; fatti: number; tutti: number; finito?: string; compiti: Array<{ titolo: string; chi: string; colore: string; stato: string; file?: string }>;
  mostra?: { chi: string; file: string; v: number; righe: string[]; immagine: boolean; /** Il compito a cui risponde. */ titolo?: string; /** Il contenuto detto a parole: etichetta e valore. */ voci?: Array<[string, string]> }; schermi?: Record<string, { file: string; righe: string[] }>;
};
/** Un file salvato: di chi è, di che colore, su quale scaffale sta. */
export type Libro = { f: string; chi: string; c: string; t: number; m: string };
export const LIBRI_SCAFFALE = 52;
export type StatoIsola = {
  libri?: Libro[];
  /** Le celle di terra senza stanze, e le piante spostate o tolte a mano. */ terreno?: string[]; natura?: Ritocchi;
  lavoro?: LavoroVista;
  /** Solo riguardando una registrazione: che ora era. */ adesso?: number;
  versione: number; vStanze: number; rooms?: any[]; /** Arrivano insieme alle stanze, solo quando cambiano. */ modelli?: Record<string, Modello>; abitanti: Abitante[]; gatto: { stanza: string; x: number; z: number; fa: string };
  meteo: Meteo; ora: Ora; cronaca: Fatto[]; perTe: PerTe[]; /** Chi coordina il gruppo in questo progetto. */ capo?: string; /** I Claude invitati, anche se non sono sull'isola adesso. */ invitati?: Invitato[]; ospiti: string[]; fenomeno?: { tipo: 'arcobaleno' | 'stelle cadenti'; fino: number }; musica?: { stanza: string; fino: number };
};

/** L'ora che si vede, da 0 a 24. */
export function oraVista(ora: Ora, adesso = new Date()): number {
  return ora === 'alba' ? 6.6 : ora === 'giorno' ? 12.5 : ora === 'tramonto' ? 18.9 : ora === 'notte' ? 23.5 : adesso.getHours() + adesso.getMinutes() / 60;
}
export const eNotte = (h: number) => h < 6 || h >= 20;
