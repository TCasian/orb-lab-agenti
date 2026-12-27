import type { OrbColorTheme, OrbMood } from './OrbMascot';
import type { RoomTimeOfDay } from './stanzaTipi';
import type { PlacedFurnitureItem, RoomFurnitureKind } from './roomCatalog';

export type RoomThemeId = 'classic' | 'emerald' | 'amethyst' | 'obsidian' | 'sunrise' | 'ivory';

export type BuiltObjectFunctionType =
  | 'note_vault'
  | 'run_script'
  | 'mood_beacon'
  | 'alarm_timer'
  | 'music_synth'
  | 'telemetry_board'
  | 'ai_trigger';

export type BuiltObjectExecutionMode = 'model_decide' | 'run_code';

export interface BuiltObjectPartBase {
  id: string;
  label?: string;
  color: string;
  emissive?: boolean;
  roughness?: number;
  metalness?: number;
}

export interface BuiltObjectBoxPart extends BuiltObjectPartBase {
  shape: 'box';
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

export interface BuiltObjectCylinderPart extends BuiltObjectPartBase {
  shape: 'cylinder';
  x: number;
  y: number;
  z: number;
  rBot: number;
  rTop: number;
  h: number;
  steps?: number;
}

export interface BuiltObjectSpherePart extends BuiltObjectPartBase {
  shape: 'sphere';
  x: number;
  y: number;
  z: number;
  r: number;
}

export interface BuiltObjectConePart extends BuiltObjectPartBase {
  shape: 'cone';
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
}

export interface BuiltObjectTorusPart extends BuiltObjectPartBase {
  shape: 'torus';
  x: number;
  y: number;
  z: number;
  r: number;
  tube: number;
  tiltDeg?: number;
}

export type BuiltObjectPart =
  | BuiltObjectBoxPart
  | BuiltObjectCylinderPart
  | BuiltObjectSpherePart
  | BuiltObjectConePart
  | BuiltObjectTorusPart;

export interface BuiltObject3D {
  id: string;
  name: string;
  description: string;
  author: 'user' | 'ai';
  x: number;
  z: number;
  rotDeg: number;
  active: boolean;
  parts: BuiltObjectPart[];
  fnType: BuiltObjectFunctionType;
  executionMode: BuiltObjectExecutionMode;
  code: string;
  /**
   * Percorso relativo di uno script nella stanza (es. "progetti/eth-prezzo.py").
   *
   * Quando è presente, l'oggetto non è un contenitore di codice ma l'avatar di
   * un artefatto reale: il file vive nella stanza, è versionato da
   * versionedWrite e verificabile da verifier.ts, e l'oggetto 3D è il modo di
   * vederlo e di eseguirlo. Il campo `code` resta per gli effetti di stanza
   * (suoni, luci, umore), che girano nel browser e non lasciano traccia.
   */
  scriptPath?: string;
  lastRunSummary?: string;
  fnConfig: {
    label: string;
    payload?: string;
    mood?: OrbMood;
    timeOfDay?: RoomTimeOfDay;
    freqHz?: number;
  };
  createdAt: string;
}

export interface OrbCharacter {
  id: string;
  name: string;
  role: string;
  colorTheme: OrbColorTheme;
  defaultMood: OrbMood;
  createdAt: string;
}

export type RoomDirection = 'north' | 'south' | 'east' | 'west';
export type RoomSizePreset = 'compact' | 'standard' | 'wide';

export interface RoomDefinition {
  id: string;
  name: string;
  theme: RoomThemeId;
  timeOfDay: RoomTimeOfDay;
  lampOn: boolean;
  gridX: number;
  gridZ: number;
  sizePreset?: RoomSizePreset;
  closedDoors?: RoomDirection[];
  furniture: PlacedFurnitureItem[];
  builtObjects: BuiltObject3D[];
  characterId: string;
  createdAt: string;
}

export function getDirectionBetweenRooms(
  from: Pick<RoomDefinition, 'gridX' | 'gridZ'>,
  to: Pick<RoomDefinition, 'gridX' | 'gridZ'>
): RoomDirection | null {
  const dx = to.gridX - from.gridX;
  const dz = to.gridZ - from.gridZ;
  if (dx === 1 && dz === 0) return 'east';
  if (dx === -1 && dz === 0) return 'west';
  if (dx === 0 && dz === 1) return 'south';
  if (dx === 0 && dz === -1) return 'north';
  return null;
}

export function getDefaultCodeForFunction(
  fnType: BuiltObjectFunctionType,
  name: string,
  fnConfig?: BuiltObject3D['fnConfig']
): string {
  const safeName = name.replace(/"/g, '\\"');
  if (fnType === 'music_synth') {
    const hz = fnConfig?.freqHz ?? 432;
    return `// Sequenza audio per "${safeName}"\nawait room.playTone(${hz});\nroom.setMood("happy");\nroom.speak("${safeName} ha suonato un accordo a ${hz} Hz.");`;
  }
  if (fnType === 'note_vault') {
    const text = (fnConfig?.payload || `Nota generata da ${name}`).replace(/`/g, "'");
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'nota_3d';
    return `// Archiviazione nel Vault\nawait room.writeFile("vault/${slug}.md", \`# ${safeName}\\n\\n${text}\\n\`);\nroom.setMood("curious");\nroom.speak("Ho salvato una nuova nota nel Vault da ${safeName}.");`;
  }
  if (fnType === 'run_script') {
    const script = (fnConfig?.payload || `print("Modulo ${safeName} attivo")`).replace(/`/g, "'");
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'modulo_3d';
    return `// Generazione modulo nella stanza\nawait room.writeFile("build/${slug}.py", \`${script}\`);\nroom.setMood("energetic");\nroom.speak("Script ${slug}.py aggiornato nella stanza.");`;
  }
  if (fnType === 'mood_beacon') {
    const mood = fnConfig?.mood ?? 'happy';
    const tod = fnConfig?.timeOfDay ?? 'sunset';
    return `// Sintonizzazione atmosfera stanza\nroom.setMood("${mood}");\nroom.setTimeOfDay("${tod}");\nroom.speak("${safeName} ha sintonizzato la stanza su ${tod}.");`;
  }
  if (fnType === 'alarm_timer') {
    const task = (fnConfig?.payload || `Controlla ${name}`).replace(/"/g, '\\"');
    return `// Promemoria operativo Coach\nroom.addTask("${task}");\nroom.setMood("energetic");\nroom.speak("Ho aggiunto il promemoria: ${task}");`;
  }
  if (fnType === 'ai_trigger') {
    return `// Trigger verso il modello\nroom.setMood("curious");\nroom.notify("${safeName}: in attesa della decisione del modello.");`;
  }
  return `// Telemetria stanza\nroom.setMood("curious");\nroom.speak("${safeName} attivo: controllo stato della casa completato.");`;
}

export const CHARACTER_COLOR_PRESETS: Array<{
  id: string;
  name: string;
  primary: string;
  glow: string;
  tintMode: 'pearl' | 'vivid';
}> = [
  { id: 'orb-sky', name: 'Blu Orb', primary: '#38bdf8', glow: '#38f3ff', tintMode: 'pearl' },
  { id: 'rose-quartz', name: 'Rosa Quarzo', primary: '#fb7185', glow: '#fda4af', tintMode: 'pearl' },
  { id: 'emerald-mint', name: 'Smeraldo', primary: '#34d399', glow: '#6ee7b7', tintMode: 'pearl' },
  { id: 'amethyst', name: 'Ametista', primary: '#a78bfa', glow: '#c4b5fd', tintMode: 'pearl' },
  { id: 'amber-sun', name: 'Ambra Solare', primary: '#fbbf24', glow: '#fde68a', tintMode: 'pearl' },
  { id: 'coral-flame', name: 'Corallo Vivo', primary: '#f97316', glow: '#fdba74', tintMode: 'vivid' },
  { id: 'cobalt-deep', name: 'Cobalto', primary: '#3b82f6', glow: '#93c5fd', tintMode: 'vivid' },
  { id: 'jade-neon', name: 'Giada', primary: '#10b981', glow: '#a7f3d0', tintMode: 'vivid' },
];

export const DEFAULT_CHARACTER: OrbCharacter = {
  id: 'char-orb',
  name: 'Orb',
  role: 'Esploratrice della casa',
  colorTheme: {
    id: 'orb-sky',
    name: 'Blu Orb',
    primary: '#38bdf8',
    glow: '#38f3ff',
    tintMode: 'pearl',
  },
  defaultMood: 'curious',
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const ROOM_THEME_META: Record<
  RoomThemeId,
  { name: string; description: string; swatch: string; wall: string; floor: string; accent: string }
> = {
  classic: {
    name: 'Notte Originale',
    description: 'La palette originale blu notte e ardesia scura.',
    swatch: '#1c2a48',
    wall: '#1c2a48',
    floor: '#141e33',
    accent: '#38bdf8',
  },
  emerald: {
    name: 'Serra Smeraldo',
    description: 'Pareti verde notte con pavimento scuro.',
    swatch: '#13332b',
    wall: '#13352c',
    floor: '#0f221d',
    accent: '#34d399',
  },
  amethyst: {
    name: 'Osservatorio Viola',
    description: 'Pareti viola profondo con riflessi ametista.',
    swatch: '#2c1e4a',
    wall: '#2b1d47',
    floor: '#17142b',
    accent: '#a78bfa',
  },
  obsidian: {
    name: 'Monolite Scuro',
    description: 'Grafite minimale ad alto contrasto.',
    swatch: '#18181b',
    wall: '#191b22',
    floor: '#11141c',
    accent: '#94a3b8',
  },
  sunrise: {
    name: 'Tramonto Caldo',
    description: 'Toni caldi viola-ambra scuri.',
    swatch: '#3b2038',
    wall: '#3b2038',
    floor: '#1e1629',
    accent: '#fb923c',
  },
  ivory: {
    name: 'Studio Chiaro',
    description: 'Pareti chiare pulite e pavimento ardesia.',
    swatch: '#cbd5e1',
    wall: '#cbd5e1',
    floor: '#475569',
    accent: '#0284c7',
  },
};

export const FUNCTION_META: Record<
  BuiltObjectFunctionType,
  { label: string; hint: string; defaultLabel: string; defaultPayload: string }
> = {
  music_synth: {
    label: 'Sintetizzatore Audio',
    hint: 'Genera accordi armonici reali tramite Web Audio API e anima la luce.',
    defaultLabel: 'Suona sequenza armonica',
    defaultPayload: 'Accordo ambientale 432Hz',
  },
  note_vault: {
    label: 'Archivio Note Vault',
    hint: 'Salva o aggiorna una nota Markdown nella libreria Obsidian.',
    defaultLabel: 'Scrivi nota nel Vault',
    defaultPayload: 'Appunto veloce dall’oggetto 3D nella casa.',
  },
  mood_beacon: {
    label: 'Beacon Atmosfera & Umore',
    hint: 'Modifica l’espressione del personaggio e l’ora della stanza.',
    defaultLabel: 'Attiva atmosfera dedicata',
    defaultPayload: 'Riequilibra umore e luce ambientale',
  },
  alarm_timer: {
    label: 'Promemoria & Task Coach',
    hint: 'Aggiunge un promemoria operativo nella bacheca e nella lista Coach.',
    defaultLabel: 'Crea promemoria rapido',
    defaultPayload: 'Controllo periodico prototipo in laboratorio',
  },
  run_script: {
    label: 'Modulo Script & Log',
    hint: 'Genera uno script o un file diagnostico nella cartella build/.',
    defaultLabel: 'Genera artefatto in stanza',
    defaultPayload: '# Script generato dall’oggetto 3D\nprint("Modulo attivo nella casa")\n',
  },
  telemetry_board: {
    label: 'Pannello Stato Stanza',
    hint: 'Aggiorna la lavagna COMUNICAZIONI e legge ad alta voce lo stato.',
    defaultLabel: 'Aggiorna bacheca stato',
    defaultPayload: 'Riepilogo stanza aggiornato',
  },
  ai_trigger: {
    label: 'Comando Diretto AI',
    hint: 'Invia il contesto e il codice dell’oggetto al modello per farlo agire.',
    defaultLabel: 'Decidi ed esegui con AI',
    defaultPayload: 'Analizza questo oggetto 3D e decidi l’azione migliore nella stanza.',
  },
};

export interface BuiltObjectTemplate {
  id: string;
  name: string;
  description: string;
  fnType: BuiltObjectFunctionType;
  fnConfig: BuiltObject3D['fnConfig'];
  parts: BuiltObjectPart[];
}

export const BUILT_OBJECT_TEMPLATES: BuiltObjectTemplate[] = [
  {
    id: 'tpl-synth',
    name: 'Sintetizzatore Armonico',
    description: 'Consolle 3D con tastiera, diffusori laterali e nucleo sonoro luminoso.',
    fnType: 'music_synth',
    fnConfig: {
      label: 'Suona accordo armonico',
      payload: 'Arpeggio cristallino 432 Hz',
      freqHz: 432,
      mood: 'happy',
    },
    parts: [
      { id: 'base', shape: 'box', label: 'Base', x0: -26, y0: 0, z0: -14, x1: 26, y1: 6, z1: 14, color: '#1e293b', roughness: 0.7, metalness: 0.25 },
      { id: 'legL', shape: 'cylinder', label: 'Colonna Sx', x: -16, y: 6, z: 0, rBot: 4, rTop: 3.5, h: 42, color: '#334155', roughness: 0.3, metalness: 0.8 },
      { id: 'legR', shape: 'cylinder', label: 'Colonna Dx', x: 16, y: 6, z: 0, rBot: 4, rTop: 3.5, h: 42, color: '#334155', roughness: 0.3, metalness: 0.8 },
      { id: 'deck', shape: 'box', label: 'Plancia', x0: -28, y0: 48, z0: -16, x1: 28, y1: 56, z1: 16, color: '#0f172a', roughness: 0.5, metalness: 0.35 },
      { id: 'keys', shape: 'box', label: 'Tastiera', x0: -22, y0: 56, z0: 2, x1: 22, y1: 59, z1: 13, color: '#e2e8f0', roughness: 0.25 },
      { id: 'pad1', shape: 'box', label: 'Pad Luce 1', x0: -20, y0: 56, z0: -11, x1: -6, y1: 59, z1: -3, color: '#38bdf8', emissive: true },
      { id: 'pad2', shape: 'box', label: 'Pad Luce 2', x0: 6, y0: 56, z0: -11, x1: 20, y1: 59, z1: -3, color: '#34d399', emissive: true },
      { id: 'spkL', shape: 'cylinder', label: 'Diffusore Sx', x: -23, y: 56, z: -7, rBot: 4.5, rTop: 4.5, h: 14, color: '#475569', roughness: 0.45, metalness: 0.6 },
      { id: 'spkR', shape: 'cylinder', label: 'Diffusore Dx', x: 23, y: 56, z: -7, rBot: 4.5, rTop: 4.5, h: 14, color: '#475569', roughness: 0.45, metalness: 0.6 },
    ],
  },
  {
    id: 'tpl-orrery',
    name: 'Orologio Orbitale 3D',
    description: 'Globo cinetico con anelli concentrici e nucleo solare per stimolare Orb.',
    fnType: 'ai_trigger',
    fnConfig: {
      label: 'Interroga e calcola ciclo',
      payload: 'Leggi l’orologio orbitale e decidi la prossima azione nella casa.',
      mood: 'curious',
    },
    parts: [
      { id: 'plinth', shape: 'cylinder', label: 'Piedistallo', x: 0, y: 0, z: 0, rBot: 20, rTop: 15, h: 12, color: '#1e293b', roughness: 0.65, metalness: 0.3 },
      { id: 'stem', shape: 'cylinder', label: 'Perno', x: 0, y: 12, z: 0, rBot: 4, rTop: 3, h: 36, color: '#94a3b8', roughness: 0.25, metalness: 0.85 },
      { id: 'core', shape: 'sphere', label: 'Sole Centrale', x: 0, y: 56, z: 0, r: 10, color: '#fbbf24', emissive: true },
      { id: 'ring1', shape: 'torus', label: 'Anello Esterno', x: 0, y: 56, z: 0, r: 22, tube: 1.8, tiltDeg: 28, color: '#38bdf8', emissive: true },
      { id: 'ring2', shape: 'torus', label: 'Anello Interno', x: 0, y: 56, z: 0, r: 16, tube: 1.4, tiltDeg: -38, color: '#cbd5e1', metalness: 0.85, roughness: 0.2 },
    ],
  },
  {
    id: 'tpl-totem',
    name: 'Totem Cristallo Umore',
    description: 'Colonna energetica che sintonizza l’umore del personaggio e la luce della stanza.',
    fnType: 'mood_beacon',
    fnConfig: {
      label: 'Sintonizza atmosfera',
      mood: 'happy',
      timeOfDay: 'sunset',
    },
    parts: [
      { id: 'plinth', shape: 'cylinder', label: 'Basamento', x: 0, y: 0, z: 0, rBot: 22, rTop: 18, h: 12, color: '#1e293b', steps: 8, roughness: 0.7 },
      { id: 'collar', shape: 'cylinder', label: 'Colletto', x: 0, y: 12, z: 0, rBot: 14, rTop: 12, h: 8, color: '#475569', steps: 8, metalness: 0.6, roughness: 0.35 },
      { id: 'core', shape: 'cylinder', label: 'Cristallo', x: 0, y: 20, z: 0, rBot: 9, rTop: 4, h: 46, color: '#a78bfa', emissive: true, steps: 6 },
      { id: 'ring', shape: 'torus', label: 'Anello Energia', x: 0, y: 44, z: 0, r: 16, tube: 2, tiltDeg: 18, color: '#e2e8f0', metalness: 0.8, roughness: 0.2 },
      { id: 'cap', shape: 'cone', label: 'Punta', x: 0, y: 66, z: 0, r: 4.5, h: 14, color: '#e9d5ff', emissive: true },
    ],
  },
  {
    id: 'tpl-archive',
    name: 'Stele Archivio Vault',
    description: 'Terminale verticale con pannello luminoso per fissare nuove memorie nel Vault.',
    fnType: 'note_vault',
    fnConfig: {
      label: 'Salva memoria nel Vault',
      payload: 'Nota registrata dalla Stele Archivio nella casa 3D.',
      mood: 'curious',
    },
    parts: [
      { id: 'base', shape: 'box', label: 'Piedistallo', x0: -20, y0: 0, z0: -16, x1: 20, y1: 10, z1: 16, color: '#0f172a', roughness: 0.7 },
      { id: 'pillar', shape: 'box', label: 'Monolite', x0: -14, y0: 10, z0: -10, x1: 14, y1: 78, z1: 10, color: '#1e293b', roughness: 0.45, metalness: 0.3 },
      { id: 'screen', shape: 'box', label: 'Schermo Vault', x0: -10, y0: 42, z0: 9.5, x1: 10, y1: 68, z1: 12, color: '#8b5cf6', emissive: true },
      { id: 'slot', shape: 'box', label: 'Slot Dati', x0: -8, y0: 26, z0: 9.5, x1: 8, y1: 30, z1: 11.5, color: '#38bdf8', emissive: true },
      { id: 'crown', shape: 'box', label: 'Corona', x0: -15, y0: 78, z0: -11, x1: 15, y1: 83, z1: 11, color: '#475569', metalness: 0.65, roughness: 0.3 },
    ],
  },
  {
    id: 'tpl-workbench',
    name: 'Banco Calcolo & Script',
    description: 'Stazione operativa industriale che genera script e file reali nella casa.',
    fnType: 'run_script',
    fnConfig: {
      label: 'Genera script diagnostico',
      payload: 'import datetime\nprint("Casa operativa:", datetime.datetime.now().isoformat())\n',
      mood: 'energetic',
    },
    parts: [
      { id: 'l1', shape: 'box', label: 'Gamba 1', x0: -26, y0: 0, z0: -16, x1: -20, y1: 46, z1: -10, color: '#1e293b', metalness: 0.6, roughness: 0.4 },
      { id: 'l2', shape: 'box', label: 'Gamba 2', x0: 20, y0: 0, z0: -16, x1: 26, y1: 46, z1: -10, color: '#1e293b', metalness: 0.6, roughness: 0.4 },
      { id: 'l3', shape: 'box', label: 'Gamba 3', x0: -26, y0: 0, z0: 10, x1: -20, y1: 46, z1: 16, color: '#1e293b', metalness: 0.6, roughness: 0.4 },
      { id: 'l4', shape: 'box', label: 'Gamba 4', x0: 20, y0: 0, z0: 10, x1: 26, y1: 46, z1: 16, color: '#1e293b', metalness: 0.6, roughness: 0.4 },
      { id: 'top', shape: 'box', label: 'Piano', x0: -28, y0: 46, z0: -18, x1: 28, y1: 52, z1: 18, color: '#475569', roughness: 0.55 },
      { id: 'unit', shape: 'box', label: 'Unità Calcolo', x0: -16, y0: 52, z0: -12, x1: 16, y1: 74, z1: 6, color: '#0f172a', metalness: 0.4, roughness: 0.4 },
      { id: 'led', shape: 'box', label: 'Barra Stato', x0: -12, y0: 64, z0: 5.5, x1: 12, y1: 69, z1: 7.5, color: '#10b981', emissive: true },
    ],
  },
];

export const ROOM_TEMPLATES: Array<{
  id: string;
  name: string;
  hint: string;
  kinds: RoomFurnitureKind[];
}> = [
  {
    id: 'studio',
    name: 'PC + Obsidian',
    hint: 'Terminale PC e Libreria Obsidian',
    kinds: ['desk', 'obsidian'],
  },
  {
    id: 'pc-only',
    name: 'Solo PC',
    hint: 'Solo Terminale PC e Libreria Archivio',
    kinds: ['desk'],
  },
  {
    id: 'vault-only',
    name: 'Solo Libreria',
    hint: 'Libreria Obsidian e Libreria Archivio',
    kinds: ['obsidian'],
  },
];
