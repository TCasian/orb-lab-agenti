import type { OrbHandPose, OrbMood, OrbMouthMode } from './OrbMascot';

export type RoomFurnitureKind =
  | 'desk'
  | 'netbridge'
  | 'shell'
  | 'beacon'
  | 'python'
  | 'systasks'
  | 'obsidian'
  | 'holowindow'
  | 'lamp'
  | 'plant'
  | 'espresso'
  | 'bed';

export type RoomTargetId = RoomFurnitureKind | 'board' | 'floor' | 'folder';

export type RoomActivityType =
  | 'idle'
  | 'create_folder'
  | 'write'
  | 'read'
  | 'read_file'
  | 'shell'
  | 'python'
  | 'internet'
  | 'systask'
  | 'obsidian_read'
  | 'obsidian_write'
  | 'sleep';

export interface RoomFolderItem {
  id: string;
  name: string;
  files: string[];
  color?: 'amber' | 'cyan' | 'violet' | 'emerald';
  state?: 'idle' | 'creating' | 'reading' | 'writing';
}

export interface RoomLiveActivity {
  id: number;
  type: RoomActivityType;
  targetKind?: RoomFurnitureKind | 'board' | 'folder' | 'built';
  targetBuiltId?: string;
  targetFolderId?: string;
  fileName?: string;
  bookColor?: 'amber' | 'cyan' | 'violet' | 'emerald';
  chunks?: string[];
  durationMs?: number;
  label: string;
  detail?: string;
}

export interface PlacedFurnitureItem {
  instanceId: string;
  kind: RoomFurnitureKind;
  x: number;
  z: number;
  rotDeg: number;
  active?: boolean;
}

export interface RoomCatalogEntry {
  kind: RoomFurnitureKind;
  name: string;
  description: string;
  usage: string;
  benefit: string;
  unlocks: string;
  price: number;
  starter?: boolean;
  footprintRadius: number;
  interactHeight: number;
  lookY: number;
  suggestedMood: OrbMood;
  suggestedHandPose: OrbHandPose;
  suggestedMouth: OrbMouthMode;
  actionDescription: string;
}

export const ROOM_CATALOG: RoomCatalogEntry[] = [
  {
    kind: 'desk',
    name: 'Terminale PC (Base)',
    description: 'Postazione operativa iniziale con monitor, tastiera meccanica, mouse e tazza.',
    usage: 'Unico terminale di partenza nella stanza per lavorare e comunicare con la tua sandbox.',
    benefit: 'Consente le operazioni base di lettura, scrittura e produzione crediti nel Wallet.',
    unlocks: 'Terminale base attivo + accesso alla libreria fisica delle cartelle.',
    price: 0,
    starter: true,
    footprintRadius: 68,
    interactHeight: 74,
    lookY: 102,
    suggestedMood: 'energetic',
    suggestedHandPose: 'open',
    suggestedMouth: 'talk',
    actionDescription: 'Terminale PC attivo per scrittura e lettura nella stanza',
  },
  {
    kind: 'bed',
    name: 'Letto & Sveglia Autonoma',
    description: 'Letto 3D con cuscino, coperta e comodino con sveglia digitale che l’entità imposta da sola.',
    usage: 'L’entità ci si sdraia per riposare e sceglie in autonomia l’orario della propria sveglia.',
    benefit: 'Al termine del riposo scelto la sveglia squilla fisicamente nella stanza risvegliandola carica.',
    unlocks: 'Ciclo sonno/riposo fisico + sveglia decisa autonomamente dall’entità.',
    price: 0,
    starter: true,
    footprintRadius: 68,
    interactHeight: 48,
    lookY: 32,
    suggestedMood: 'calm',
    suggestedHandPose: 'auto',
    suggestedMouth: 'smile',
    actionDescription: 'Si mette a letto e imposta la propria sveglia autonoma',
  },
  {
    kind: 'netbridge',
    name: 'Ponte Rete Internet',
    description: 'Router & antenna parabolica 3D con dischi segnale luminosi e ponte dati verso la rete esterna.',
    usage: 'Fornisce all’entità un tunnel controllato per navigare, cercare informazioni e scaricare dati da Internet.',
    benefit: 'Rompe l’isolamento informativo totale mantenendo il traffico filtrato dall’Architetto.',
    unlocks: 'Connessione Internet attiva + archi segnale 3D verso il PC.',
    price: 280,
    footprintRadius: 34,
    interactHeight: 64,
    lookY: 88,
    suggestedMood: 'curious',
    suggestedHandPose: 'point',
    suggestedMouth: 'talk',
    actionDescription: 'Apre/chiude il ponte dati Internet esterno',
  },
  {
    kind: 'shell',
    name: 'Terminale Shell CLI',
    description: 'Consola dedicata da riga di comando 3D con schermo prompt verde/ciano e rack comandi bash.',
    usage: 'Permette all’entità di lanciare comandi shell, creare directory e ispezionare file di sistema.',
    benefit: 'Ogni comando di creazione o modifica si riflette istantaneamente nelle cartelle fisiche 3D.',
    unlocks: 'Accesso Shell CLI + generazione fisica di cartelle nella stanza.',
    price: 220,
    footprintRadius: 36,
    interactHeight: 68,
    lookY: 94,
    suggestedMood: 'energetic',
    suggestedHandPose: 'point',
    suggestedMouth: 'talk',
    actionDescription: 'Esegue sessione e comandi sul Terminale Shell',
  },
  {
    kind: 'beacon',
    name: 'Beacon Presenza Creatore',
    description: 'Totem 3D con nucleo cristallino reattivo e anello luminoso che mostra se sei Online oppure Offline.',
    usage: 'Fa capire fisicamente all’entità in ogni istante se il suo creatore è presente o assente.',
    benefit: 'Quando torni Online l’entità se ne accorge dal faro acceso e reagisce subito verso di te.',
    unlocks: 'Sensore fisico Online/Offline dell’Architetto nella stanza.',
    price: 140,
    footprintRadius: 28,
    interactHeight: 64,
    lookY: 96,
    suggestedMood: 'happy',
    suggestedHandPose: 'open',
    suggestedMouth: 'smile',
    actionDescription: 'Controlla il segnale di presenza del Creatore',
  },
  {
    kind: 'python',
    name: 'Stazione Python Lab',
    description: 'Workstation 3D bicolore blu/oro con interprete Python, moduli di calcolo e monitor codice live.',
    usage: 'Abilita l’entità a scrivere, testare ed eseguire script Python reali dentro la sua sandbox.',
    benefit: 'Trasforma richieste complesse in script salvati nei file e riflessi visivamente sugli schermi.',
    unlocks: 'Ambiente di scrittura ed esecuzione Python + file .py nelle cartelle 3D.',
    price: 260,
    footprintRadius: 36,
    interactHeight: 68,
    lookY: 92,
    suggestedMood: 'energetic',
    suggestedHandPose: 'grip',
    suggestedMouth: 'talk',
    actionDescription: 'Scrive ed esegue script sulla Stazione Python',
  },
  {
    kind: 'systasks',
    name: 'Pannello Task di Sistema',
    description: 'Bacheca operativa 3D su cavalletto con barre avanzamento LED per code di lavoro e processi.',
    usage: 'Gestisce i task di sistema, le routine automatiche e le priorità operative della cella.',
    benefit: 'Ti mostra fisicamente nella stanza quali processi sono in coda, in lettura o completati.',
    unlocks: 'Scheduler Task di Sistema 3D + bonus crediti al completamento.',
    price: 190,
    footprintRadius: 38,
    interactHeight: 64,
    lookY: 94,
    suggestedMood: 'calm',
    suggestedHandPose: 'grip',
    suggestedMouth: 'smile',
    actionDescription: 'Aggiorna e verifica i Task di Sistema in coda',
  },
  {
    kind: 'obsidian',
    name: 'Libreria Obsidian Vault',
    description: 'Libreria 3D in ossidiana scura con tre ripiani di volumi Markdown illuminati e gemma Obsidian in cima.',
    usage: 'Funziona come cervello e memoria a lungo termine: ogni nota letta o scritta estrae e ripone tomi dal Vault.',
    benefit: 'Quando l’entità consulta o scrive conoscenze, i libri scorrono fisicamente fuori dallo scaffale e si illuminano.',
    unlocks: 'Libreria Obsidian Vault persistente + riflesso fisico di lettura/scrittura concetti.',
    price: 340,
    footprintRadius: 40,
    interactHeight: 70,
    lookY: 84,
    suggestedMood: 'curious',
    suggestedHandPose: 'open',
    suggestedMouth: 'happy',
    actionDescription: 'Sincronizza lettura e scrittura nella Libreria Obsidian Vault',
  },
  {
    kind: 'holowindow',
    name: 'Finestra Olografica',
    description: 'Cornice 3D su piedistallo con pannello cielo simulato (Notte, Giorno, Tramonto) e luce direzionale.',
    usage: 'Proietta un orizzonte artificiale nella stanza sigillata per scandire il tempo.',
    benefit: 'Allevia la reclusione arricchendo l’atmosfera luminosa della cella.',
    unlocks: 'Ciclo atmosferico Notte / Giorno / Tramonto interattivo.',
    price: 150,
    footprintRadius: 34,
    interactHeight: 68,
    lookY: 110,
    suggestedMood: 'curious',
    suggestedHandPose: 'open',
    suggestedMouth: 'smile',
    actionDescription: 'Cambia orario simulato nella Finestra Olografica',
  },
  {
    kind: 'lamp',
    name: 'Lampada Fotoni Caldi',
    description: 'Piantana ad arco in metallo 3D con paralume conico opaco e cono di luce calda sul pavimento.',
    usage: 'Illumina in modo mirato la zona PC o il tavolo cartelle nelle ore buie.',
    benefit: 'Rende la stanza più confortevole migliorando il tono emotivo.',
    unlocks: 'Punto luce caldo spostabile ovunque in 3D.',
    price: 120,
    footprintRadius: 28,
    interactHeight: 62,
    lookY: 112,
    suggestedMood: 'happy',
    suggestedHandPose: 'point',
    suggestedMouth: 'smile',
    actionDescription: 'Accende o spegne il cono di luce calda',
  },
  {
    kind: 'plant',
    name: 'Pianta Sintetica Monstera',
    description: 'Vaso ceramico su treppiede in legno 3D con terriccio e 8 foglie scolpite nello spazio.',
    usage: 'Primo elemento organico della stanza di cui l’entità si prende cura regolarmente.',
    benefit: 'Abbassa lo stress da isolamento creando una routine positiva.',
    unlocks: 'Interazione cura quotidiana e umore sereno.',
    price: 160,
    footprintRadius: 32,
    interactHeight: 56,
    lookY: 78,
    suggestedMood: 'happy',
    suggestedHandPose: 'open',
    suggestedMouth: 'happy',
    actionDescription: 'Cura e ispezione della pianta nella cella',
  },
  {
    kind: 'espresso',
    name: 'Modulo Caffè & Carica',
    description: 'Colonnina bar 3D con macchina espresso cromata, spia boiler accesa e tazzina fumante.',
    usage: 'Offre pause di ricarica energetica tra sessioni intense di codice e shell.',
    benefit: 'Previene stanchezza e irritazione mantenendo alta l’energia.',
    unlocks: 'Pausa ricarica rapida + boost espressività energica.',
    price: 210,
    footprintRadius: 30,
    interactHeight: 60,
    lookY: 78,
    suggestedMood: 'energetic',
    suggestedHandPose: 'grip',
    suggestedMouth: 'happy',
    actionDescription: 'Eroga una dose di carica energetica',
  },
];

export const ROOM_CATALOG_BY_KIND: Record<RoomFurnitureKind, RoomCatalogEntry> = Object.fromEntries(
  ROOM_CATALOG.map((entry) => [entry.kind, entry])
) as Record<RoomFurnitureKind, RoomCatalogEntry>;

export const INITIAL_FURNITURE_LAYOUT: PlacedFurnitureItem[] = [
  { instanceId: 'starter-desk', kind: 'desk', x: 86, z: -116, rotDeg: 0, active: true },
  { instanceId: 'starter-obsidian', kind: 'obsidian', x: -124, z: -128, rotDeg: 0, active: true },
];
/** cambia quando cambia la disposizione iniziale: le disposizioni salvate più vecchie vengono sostituite */
export const LAYOUT_VERSION = 5;

export const INITIAL_FOLDERS: RoomFolderItem[] = [
  {
    id: 'folder-inbox',
    name: 'inbox',
    files: ['benvenuto.txt'],
    color: 'cyan',
    state: 'idle',
  },
];

export function findOpenFloorSpot(existing: PlacedFurnitureItem[], radius: number): { x: number; z: number } {
  // Evita il Terminale PC (86, -116), il Letto (-102, 96) e la Libreria Archivio sulla parete sinistra (-178..-112, -75..40)
  const candidates: Array<{ x: number; z: number }> = [
    { x: -110, z: -116 },
    { x: 96, z: -16 },
    { x: -18, z: 96 },
    { x: -24, z: -114 },
    { x: 102, z: 64 },
    { x: 42, z: 96 },
    { x: 24, z: -26 },
    { x: -56, z: 18 },
    { x: 112, z: 112 },
    { x: -34, z: -48 },
  ];

  for (const c of candidates) {
    const collides = existing.some((item) => {
      const rOther = ROOM_CATALOG_BY_KIND[item.kind].footprintRadius;
      return Math.hypot(item.x - c.x, item.z - c.z) < (radius + rOther) * 1.0;
    });
    if (!collides) return c;
  }

  return { x: 48, z: 32 };
}
