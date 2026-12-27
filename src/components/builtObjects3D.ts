import type { OrbMood } from './OrbMascot';
import type { RoomTimeOfDay } from './stanzaTipi';
import type { BuiltObjectPart } from './worldTypes';
import { validaParti, type EsitoValidazione } from './formeSchema';

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * Normalizes and grounds 3D parts so built objects always stand cleanly on the floor
 * and stay within coherent physical proportions (-44..44 X/Z, 0..118 Y).
 */
/** Le due parti usate solo quando non ne arriva nessuna valida. */
const PARTI_DI_RIPIEGO: BuiltObjectPart[] = [
  { id: 'fallback-base', shape: 'box', label: 'Base', x0: -18, y0: 0, z0: -14, x1: 18, y1: 12, z1: 14, color: '#1e293b' },
  { id: 'fallback-core', shape: 'cylinder', label: 'Nucleo', x: 0, y: 12, z: 0, rBot: 10, rTop: 8, h: 36, color: '#38bdf8', emissive: true, steps: 12 },
];

/**
 * Valida le parti e restituisce anche gli errori.
 *
 * Il vecchio sanitizzatore convertiva in silenzio ogni forma che non
 * riconosceva in un cilindro di default. Siccome prompt-orb.md insegnava
 * `kind`/`scale` e qui si leggeva `shape`, NESSUNA parte veniva riconosciuta:
 * ogni oggetto di Orb era lo stesso cilindro, e il difetto restava invisibile
 * perché non c'era errore. Ora la forma sbagliata viene rifiutata e detta.
 */
export function validaPartiConErrori(raw: unknown): EsitoValidazione {
  const esito = validaParti(raw);
  if (esito.parti.length === 0) {
    return { parti: PARTI_DI_RIPIEGO, errori: [...esito.errori, 'Nessuna parte valida: uso una forma di ripiego.'] };
  }
  return { parti: appoggiaASuolo(esito.parti), errori: esito.errori };
}

/** Variante storica, per i punti che non mostrano gli errori. */
export function sanitizeBuiltParts(rawParts: BuiltObjectPart[]): BuiltObjectPart[] {
  return validaPartiConErrori(rawParts).parti;
}

/**
 * Appoggia l'oggetto al pavimento: se la parte più bassa è sospesa, trasla
 * tutto verso il basso. Logica originale del progetto, recuperata — serve a
 * evitare oggetti che fluttuano.
 */
function appoggiaASuolo(out: BuiltObjectPart[]): BuiltObjectPart[] {
  const partBottomY = (p: BuiltObjectPart): number => {
    if (p.shape === 'box') return p.y0;
    if (p.shape === 'sphere') return Math.max(0, p.y - p.r);
    if (p.shape === 'torus') return Math.max(0, p.y - p.tube);
    return p.y;
  };

  const minFloorY = Math.min(...out.map(partBottomY));
  if (minFloorY > 1) {
    return out.map((p) => {
      if (p.shape === 'box') {
        return { ...p, y0: Number((p.y0 - minFloorY).toFixed(1)), y1: Number((p.y1 - minFloorY).toFixed(1)) };
      }
      return { ...p, y: Number((p.y - minFloorY).toFixed(1)) };
    });
  }
  return out;
}

/**
 * Procedural harmonic chime/arpeggio via Web Audio API.
 */
export function playSynthChime(baseFreqHz = 432) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const root = clamp(baseFreqHz || 432, 180, 880);
    const ratios = [1, 1.25, 1.5, 1.875, 2];
    const now = ctx.currentTime;

    ratios.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(root * ratio, now + idx * 0.09);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.68);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1600);
  } catch {
    // Ignore audio context block if user gesture didn't unlock yet
  }
}

export interface RoomScriptApi {
  playTone: (hz?: number) => Promise<void>;
  speak: (text: string) => void;
  setMood: (mood: OrbMood) => void;
  setTimeOfDay: (time: RoomTimeOfDay) => void;
  toggleLamp: () => void;
  writeFile: (path: string, content: string) => Promise<void>;
  addTask: (text: string) => void;
  notify: (message: string) => void;
}

/**
 * Executes sandboxed JS behavior code attached to a 3D built object against RoomScriptApi.
 */
export async function executeBuiltObjectCode(
  code: string,
  room: RoomScriptApi
): Promise<{ ok: boolean; error?: string }> {
  if (!code.trim()) return { ok: true };
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      argName: string,
      body: string
    ) => (api: RoomScriptApi) => Promise<void>;
    const fn = new AsyncFunction('room', `"use strict";\n${code}`);
    await fn(room);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err instanceof Error ? err.message : err) };
  }
}
