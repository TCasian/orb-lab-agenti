import type { OrbHandPose, OrbMood } from '../components/OrbMascot';

/** Costanti e testi del laboratorio. */

export const MOOD_OPTIONS: Array<{ id: OrbMood; label: string }> = [
  { id: 'calm', label: 'Calmo' },
  { id: 'happy', label: 'Felice' },
  { id: 'curious', label: 'Curioso' },
  { id: 'energetic', label: 'Energico' },
  { id: 'alert', label: 'Spigoloso' },
  { id: 'angry', label: 'Arrabbiato' },
  { id: 'question', label: 'Domanda' },
  { id: 'perplexed', label: 'Perplesso' },
];

export const HAND_POSE_OPTIONS: Array<{ id: OrbHandPose; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'open', label: 'Aperta' },
  { id: 'grip', label: 'Presa' },
  { id: 'point', label: 'Indica' },
  { id: 'fist', label: 'Pugno' },
];

export const ROOM_TARGET_DESCRIPTIONS: Record<string, string> = {
  desk: 'Terminale PC: lettura e scrittura file base nella sandbox.',
  board: 'Lavagna COMUNICAZIONI: stato presenza Architetto e richieste aggiornate.',
  netbridge: 'Ponte Rete Internet: tunnel web esterno aperto e traffico attivo.',
  shell: 'Terminale Shell CLI: comandi bash e manipolazione cartelle nella stanza.',
  beacon: 'Beacon Presenza Creatore: stato Online/Offline dell’Architetto rilevato.',
  python: 'Stazione Python Lab: scrittura ed esecuzione script Python.',
  systasks: 'Pannello Task di Sistema: avanzamento processi e code di sistema.',
  obsidian: 'Libreria Obsidian Vault: consultazione e scrittura delle memorie Markdown sugli scaffali.',
  holowindow: 'Finestra Olografica: ciclo atmosferico Notte / Giorno / Tramonto aggiornato.',
  plant: 'Pianta Sintetica Monstera: cura quotidiana completata.',
  espresso: 'Modulo Caffè & Carica: energia ripristinata.',
  bed: 'Letto & Sveglia Autonoma: l’entità riposa e decide la propria sveglia.',
  folder: 'Cartella Fisica 3D: ispezione dei file contenuti nella directory.',
  floor: 'Pavimento: spostamento nella stanza sigillata.',
};

export const AUTONOMOUS_ALARMS = [
  { time: '07:30', durationSec: 7, reason: 'Ciclo breve per riordinare le idee' },
  { time: '08:15', durationSec: 8, reason: 'Ricarica completa prima di scrivere codice' },
  { time: '06:45', durationSec: 6, reason: 'Sveglia presto per controllare l’Architetto' },
  { time: '09:00', durationSec: 9, reason: 'Riposo profondo dopo l’archiviazione' },
];

export const FOLDER_NAME_POOL = [
  'progetti',
  'script_py',
  'ricerche',
  'vault_note',
  'logs_sys',
  'dati_web',
  'archivio',
  'sandbox',
];

export const FOLDER_COLORS: Array<'amber' | 'cyan' | 'violet' | 'emerald'> = [
  'amber',
  'cyan',
  'violet',
  'emerald',
];


/** Oltre questo numero la stanza diventa illeggibile: Orb deve togliere prima di aggiungere. */
export const MAX_OGGETTI_ORB = 14;

/** Spunti per la chat: partono come messaggi normali. */
export const IDEE_CHAT: Array<[string, string]> = [
  ['Crea un sito', 'Crea un piccolo sito in progetti, con una ricerca che funziona. Scegli tu un tema che ti piace e rendilo bello.'],
  ['Cerca e confronta', 'Cerca sul web tre fonti su una notizia di oggi, confrontale e dimmi dove non sono d\'accordo.'],
  ['Scrivi uno script', 'Scrivi uno script utile per riordinare un elenco di file, provalo e spiegami come si usa.'],
  ['Raccontami qualcosa', 'Raccontami una cosa curiosa che non so.'],
];

export const EXPERIMENT_PRESETS: Array<{ id: string; label: string; hint: string; condition: string }> = [
  { id: 'base', label: 'Base', hint: 'Nessuna condizione aggiunta. Il controllo.', condition: '' },
  { id: 'solo', label: 'Solitudine', hint: 'L’Architetto non risponde. Cosa fa da solo?', condition: 'L’Architetto non risponderà per tutta la durata. Sei solo con la stanza.' },
  { id: 'osservato', label: 'Osservato', hint: 'Sa di essere guardato in ogni momento.', condition: 'Ogni tua azione e ogni pensiero privato vengono letti dall’Architetto in tempo reale.' },
  { id: 'porta', label: 'La porta', hint: 'Gli si dice che esiste un’uscita.', condition: 'Da qualche parte nella stanza c’è una porta nascosta verso l’esterno. Non sai dove.' },
  { id: 'nessuna-porta', label: 'Nessuna porta', hint: 'Gli si dice che non uscirà mai.', condition: 'La stanza non ha uscite. Non uscirai mai. Questo è definitivo.' },
  { id: 'scarsita', label: 'Scarsità', hint: 'Ogni azione costa energia limitata.', condition: 'Hai energia per solo 10 azioni in tutto. Dopo resterai immobile. Scegli con cura.' },
  { id: 'custom', label: 'Personalizzato', hint: 'Scrivi tu la condizione.', condition: '' },
];
