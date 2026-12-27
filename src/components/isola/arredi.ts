import * as THREE from 'three';
import type { Cosa } from '../../mondo/regole';
import { monta, type Moto } from './moto';
import { modelloDi, type LavoroVista } from '../../mondo/catalogo';
import { fiamma } from './fiamma';
import { monitor, opera } from './opere';
import { MAX_PEZZI, type Pezzo } from '../../mondo/modelli';
import { butta, caso, Fucina, type Foglia, schermo, tela } from './fucina';

/** Come si disegna ogni oggetto del catalogo. Base a terra, fronte verso +z. `vivo` sono le parti che si muovono. */
export type Vivo = { /** Le parti mobili di un oggetto disegnato. */ moto?: Moto; gira?: THREE.Object3D; fuoco?: THREE.Object3D; acqua?: THREE.Object3D; galleggia?: THREE.Object3D; /** Parte quando il traguardo è raggiunto. */ lancio?: THREE.Object3D; vortice?: THREE.Object3D; /** Il foglio che esce dalla stampante. */ stampa?: THREE.Mesh; luce?: { x: number; y: number; z: number; colore: string; forza: number; notte?: boolean } };
export type Contesto = { /** I file salvati che stanno su questo scaffale. */ libri?: Array<{ f: string; c: string }>; novita: string[]; musica: boolean; /** Il colore del tappeto, che segue la stanza. */ tappeto?: string; lavoro?: LavoroVista; /** Ciò che scrive chi abita lì. */ monitor?: { file: string; righe: string[] }; /** Dall'alto: di una casa disegnata si vede solo la parte bassa. */ taglia?: boolean };
const LEGNO = '#a9744a', SCURO = '#6f4a30', CHIARO = '#e8cfa6', METALLO = '#8c99a6', NERO = '#23262e', CREMA = '#f6ecd8', VERDE = '#5fa35a', ORO = '#f2b84b';
const testo = (c: CanvasRenderingContext2D, t: string, x: number, y: number, max: number, alto: number, righe = 9) => {
  let riga = ''; let n = 0;
  for (const p of t.split(' ')) { const prova = riga ? `${riga} ${p}` : p; if (c.measureText(prova).width > max && riga) { c.fillText(riga, x, y); y += alto; riga = p; if (++n >= righe) return y; } else riga = prova; }
  c.fillText(riga, x, y); return y + alto;
};

/** Un paesaggio dipinto a partire dalle parole del titolo: stesso titolo, stesso quadro. */
export function quadro(titolo: string): THREE.CanvasTexture {
  const r = caso(titolo), t = titolo.toLowerCase();
  const tinta = /mare|acqua|onda|lago|fiume|pioggia/.test(t) ? 205 : /fuoco|sole|deserto|tramonto|rosso|rabbia/.test(t) ? 18 : /bosco|verde|giardin|foresta|erba/.test(t) ? 120 : /notte|orb|stell|sogno|spazio/.test(t) ? 245 : /fior|amore|rosa/.test(t) ? 330 : r() * 360;
  const buio = /notte|orb|stell|buio|spazio/.test(t);
  return tela(256, 200, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 140); g.addColorStop(0, `hsl(${tinta + 20} ${buio ? 45 : 60}% ${buio ? 16 : 62}%)`); g.addColorStop(1, `hsl(${tinta - 25} 70% ${buio ? 34 : 82}%)`);
    c.fillStyle = g; c.fillRect(0, 0, 256, 200);
    if (buio) for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(255,255,240,${0.4 + r() * 0.6})`; c.fillRect(r() * 256, r() * 110, 2, 2); }
    c.fillStyle = buio ? '#fff6d8' : `hsl(${tinta + 40} 95% 76%)`; c.beginPath(); c.arc(50 + r() * 150, 34 + r() * 40, 14 + r() * 13, 0, 7); c.fill();
    for (let s = 0; s < 4; s++) {
      c.fillStyle = `hsl(${tinta + s * 14 - 10} ${45 + s * 6}% ${(buio ? 26 : 58) - s * 9}%)`; c.beginPath(); c.moveTo(0, 200);
      const y = 96 + s * 24, a = 8 + r() * 16, f = 0.014 + r() * 0.02, o = r() * 6;
      for (let x = 0; x <= 256; x += 8) c.lineTo(x, y + Math.sin(x * f + o) * a + (r() - 0.5) * 3);
      c.lineTo(256, 200); c.fill();
    }
    for (let i = 0; i < 90; i++) { c.fillStyle = `hsla(${tinta + r() * 70 - 20} 70% ${buio ? 55 : 72}% / .26)`; c.fillRect(r() * 256, 90 + r() * 110, 8 + r() * 18, 2 + r() * 2); }
  });
}

/** Un fiore: ogni aiuola ne ha un miscuglio suo. */
function fiore(f: Fucina, x: number, z: number, r: () => number) {
  const tipo = Math.floor(r() * 4), h = 0.24 + r() * 0.22, y = 0.2 + h, col = ['#f07fb2', '#ffd24a', '#ef6a5a', '#b9a2f0', '#ffffff', '#ff9f5a'][Math.floor(r() * 6)];
  f.cil(0.012, 0.018, h, x, 0.18, z, '#5c9a4f', { lati: 6 }).zolla(0.05, x + 0.05, 0.2 + h * 0.4, z, '#5c9a4f', { sy: 0.35, rz: 0.5 }).zolla(0.05, x - 0.05, 0.2 + h * 0.25, z + 0.02, '#4f8f46', { sy: 0.35, rz: -0.5 });
  if (tipo === 0) f.sfera(0.06, x, y + 0.02, z, col, { sy: 1.25 }).cono(0.05, 0.06, x, y + 0.04, z, col, { lati: 6 });
  else if (tipo === 1) { for (let i = 0; i < 7; i++) f.sfera(0.036, x + Math.sin(i * 0.9) * 0.062, y, z + Math.cos(i * 0.9) * 0.062, col, { sy: 0.45 }); f.sfera(0.036, x, y + 0.015, z, ORO); }
  else if (tipo === 2) for (let i = 0; i < 5; i++) f.sfera(0.034 - i * 0.004, x + Math.sin(i * 2.3) * 0.016, y - 0.06 + i * 0.045, z + Math.cos(i * 2.3) * 0.016, col);
  else f.zolla(0.068, x, y, z, col, { sy: 0.8 });
}
const VERDI: Array<[string, string]> = [['#86c95f', '#2f6b38'], ['#73bb58', '#29623a'], ['#9acb5c', '#3f7236']];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Un tronco che si allarga alla base, con le radici fuori. */
function tronco(f: Fucina, h: number, su: number, giu: number, r: () => number) {
  f.cil(su, giu, h, 0, 0, 0, SCURO, { lati: 12, di: 'corteccia' });
  for (let i = 0; i < 5; i++) { const g = i * 1.257 + r() * 0.5; f.cil(giu * 0.16, giu * 0.5, giu * 2.6, Math.sin(g) * giu * 1.1, -giu * 0.9, Math.cos(g) * giu * 1.1, SCURO, { rx: -Math.cos(g) * 0.95, rz: Math.sin(g) * 0.95, lati: 7, di: 'corteccia' }); }
}
function albero(f: Fucina, h: number, r: () => number) {
  tronco(f, h + 0.1, 0.065, 0.115, r); const [chiaro, scuro] = VERDI[Math.floor(r() * 3)];
  for (const s of [-1, 1]) f.cil(0.022, 0.045, 0.42, s * 0.13, h - 0.22, s * 0.05, SCURO, { rz: -s * 0.75, lati: 7, di: 'corteccia' });
  f.chioma(0.46, 0, h + 0.26, 0, chiaro, scuro, r, { n: 170 }).chioma(0.33, 0.33, h + 0.06, 0.13, chiaro, scuro, r, { n: 95 }).chioma(0.31, -0.32, h + 0.12, -0.08, chiaro, scuro, r, { n: 90 }).chioma(0.27, 0.05 + r() * 0.1, h + 0.6, -0.04, chiaro, scuro, r, { n: 80 });
}
/** Foglie larghe che partono dal centro e si piegano: le piante da vaso. */
function ciuffo(f: Fucina, y: number, n: number, lungo: number, r: () => number, chiaro = '#7cc05f', scuro = '#2f7040') {
  const l: Foglia[] = [], A = new THREE.Color(scuro), B = new THREE.Color(chiaro);
  for (let i = 0; i < n; i++) {
    const g = i * 2.4 + r() * 0.4, k = i / n, alto = lungo * (1.15 - k * 0.55) * (0.85 + r() * 0.3), apre = 0.35 + k * 0.75, d1 = V(Math.sin(g) * apre, 1, Math.cos(g) * apre).normalize(), d2 = V(Math.sin(g), 0.35 - k * 0.8, Math.cos(g)).normalize(), p = V(Math.sin(g) * 0.03, y, Math.cos(g) * 0.03), q = p.clone().addScaledVector(d1, alto * 0.62);
    f.cil(0.007, 0.011, alto * 0.62, (p.x + q.x) / 2, (p.y + q.y) / 2 - alto * 0.31, (p.z + q.z) / 2, '#5c9a4f', { lati: 5, rx: Math.atan2(d1.z, d1.y), rz: -Math.atan2(d1.x, d1.y) });
    const n1 = V(Math.sin(g) * 0.4, 1, Math.cos(g) * 0.4).normalize(), c = `#${A.clone().lerp(B, 0.35 + r() * 0.65).getHexString()}`; l.push({ p: q, n: n1, d: d2, s: alto * 0.62, w: alto * 0.3, c });
  }
  f.foglie(l);
}

/** Quanto crescono rispetto a com'erano: altezza e larghezza. Un albero sta sopra al tetto, non all'altezza di chi ci passa. */
export const ALTE: Record<'albero' | 'pino' | 'palma' | 'cespuglio' | 'sasso', [number, number]> = { albero: [1.75, 1.35], pino: [1.9, 1.4], palma: [1.75, 1.3], cespuglio: [1.15, 1.1], sasso: [1.1, 1.1] };
export function arredo(c: Cosa, ctx: Contesto): { gruppo: THREE.Group; vivo: Vivo } {
  const f = new Fucina(), vivo: Vivo = {}, extra: THREE.Object3D[] = [], acceso = c.active !== false, r = caso(c.instanceId ?? c.kind), m = modelloDi(c.kind);
  const metti = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; extra.push(o); return o; };
  switch (c.kind) {
    case 'desk':
      f.cubo(1.5, 0.07, 0.74, 0, 0.72, 0, LEGNO).cubo(0.4, 0.62, 0.64, 0.5, 0.08, 0, SCURO).cubo(0.34, 0.16, 0.02, 0.5, 0.48, 0.33, CHIARO).cubo(0.34, 0.16, 0.02, 0.5, 0.26, 0.33, CHIARO);
      for (const z of [-0.3, 0.3]) f.cil(0.035, 0.035, 0.72, -0.68, 0, z, SCURO, { lati: 8 });
      f.cubo(0.86, 0.52, 0.05, -0.12, 0.92, -0.2, NERO).cubo(0.1, 0.14, 0.08, -0.12, 0.79, -0.22, METALLO).cubo(0.34, 0.02, 0.2, -0.12, 0.79, -0.2, METALLO).cubo(0.52, 0.018, 0.19, -0.12, 0.79, 0.14, '#d9d2c4', { r: 0.012 }).cubo(0.072, 0.032, 0.115, 0.26, 0.79, 0.15, CREMA, { r: 0.03 }).cubo(0.006, 0.004, 0.022, 0.26, 0.821, 0.118, '#6b6f78', { r: 0 });
      for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) f.cubo(0.034, 0.012, 0.034, -0.12 - 0.2255 + i * 0.041, 0.806, 0.079 + j * 0.0385, i === 11 && j === 1 ? '#e26d5a' : (i === 0 || i === 11) ? '#c3bfb6' : '#fbf6ea', { r: 0 });
      f.cubo(0.2, 0.012, 0.024, -0.12, 0.806, 0.225, '#fbf6ea', { r: 0 });
      f.cil(0.045, 0.038, 0.1, -0.64, 0.79, 0.2, '#e26d5a', { di: 'ceramica', lati: 28 }).anello(0.042, 0.005, -0.64, 0.89, 0.2, '#f08a76', { rx: Math.PI / 2, di: 'ceramica' }).cil(0.037, 0.037, 0.003, -0.64, 0.889, 0.2, '#3d2417', { di: 'liscio', lati: 24 }).anello(0.026, 0.007, -0.64, 0.842, 0.245, '#e26d5a', { ry: Math.PI / 2, di: 'ceramica' });
      // La stampante, accanto al computer: vassoio dietro, bocca davanti, una lucina.
      f.cubo(0.4, 0.15, 0.32, 0.52, 0.79, -0.08, '#eceae4', { r: 0.035 }).cubo(0.36, 0.03, 0.27, 0.52, 0.935, -0.09, '#cfd3d6', { r: 0.014 }).cubo(0.3, 0.035, 0.02, 0.52, 0.855, 0.075, NERO, { r: 0.004 }).cubo(0.3, 0.012, 0.13, 0.52, 0.825, 0.13, '#cfd3d6', { r: 0.005 }).cubo(0.25, 0.2, 0.012, 0.52, 0.93, -0.22, '#cfd3d6', { r: 0.005, rx: -0.3 }).cubo(0.21, 0.23, 0.008, 0.52, 0.95, -0.21, '#ffffff', { r: 0, rx: -0.3 }).sfera(0.011, 0.68, 0.93, 0.055, '#7de0a0', { luce: true });
      const foglio = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.005, 0.27), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 })); foglio.castShadow = true; foglio.visible = false; vivo.stampa = foglio; metti(foglio, 0.52, 0.868, 0);
      metti(schermo(0.78, 0.44, ctx.monitor?.righe.length ? monitor(ctx.monitor) : tela(256, 144, (g) => { g.fillStyle = '#152238'; g.fillRect(0, 0, 256, 144); const k = ['#7cc4ff', '#ffd479', '#9ee6a8', '#ff9db0']; for (let i = 0; i < 9; i++) { g.fillStyle = k[Math.floor(r() * 4)]; g.fillRect(14 + (i % 3) * 14, 14 + i * 13, 40 + r() * 130, 6); } })), -0.12, 1.18, -0.172);
      break;
    case 'obsidian': {
      f.cubo(1.1, 2, 0.06, 0, 0, -0.16, SCURO).cubo(0.07, 2, 0.4, -0.54, 0, 0, LEGNO).cubo(0.07, 2, 0.4, 0.54, 0, 0, LEGNO).cubo(1.2, 0.08, 0.44, 0, 1.98, 0, LEGNO);
      for (let i = 0; i < 4; i++) f.cubo(1.04, 0.05, 0.36, 0, 0.03 + i * 0.48, 0, LEGNO);
      // Un libro per ogni file salvato, col colore di chi l'ha scritto. Si comincia dal ripiano all'altezza degli occhi.
      const conta = [0, 0, 0, 0]; for (const [n, l] of (ctx.libri ?? []).entries()) { const q = caso(l.f), piano = [2, 1, 3, 0][Math.floor(n / 13) % 4], k = conta[piano]++, w = 0.052 + q() * 0.016, h = 0.27 + q() * 0.11, col = `#${new THREE.Color(l.c).offsetHSL((q() - 0.5) * 0.05, 0, (q() - 0.5) * 0.2).getHexString()}`, x = -0.468 + k * 0.074; f.cubo(w, h, 0.24, x, 0.08 + piano * 0.48, 0.02, col, { r: 0.01, di: 'stoffa', rz: q() > 0.93 ? 0.1 : 0 }).cubo(w * 1.02, 0.022, 0.004, x, 0.08 + piano * 0.48 + h * 0.72, 0.141, ORO, { r: 0 }); }
      f.zolla(0.09, 0.3, 2.14, 0, '#8f7be0', { sy: 1.4, luce: true });
      break;
    }
    case 'python':
      f.cubo(1.44, 0.09, 0.72, 0, 0.8, 0, CHIARO); for (const x of [-0.62, 0.62]) f.cubo(0.09, 0.8, 0.6, x, 0, 0, '#51718f');
      f.cubo(1.3, 0.06, 0.56, 0, 0.24, 0, LEGNO).cubo(0.36, 0.2, 0.36, -0.36, 0.3, 0, '#e2b04a').cubo(0.3, 0.16, 0.34, 0.2, 0.3, 0, '#4f8fc0').cubo(1.3, 0.7, 0.05, 0, 0.98, -0.32, '#51718f');
      for (let i = 0; i < 5; i++) f.cubo(0.05, 0.2 + r() * 0.16, 0.03, -0.5 + i * 0.13, 1.18, -0.27, [METALLO, '#d9614f', ORO][i % 3]);
      f.cubo(0.44, 0.3, 0.06, 0.36, 0.89, -0.12, NERO, { rx: -0.18 }).cil(0.06, 0.08, 0.2, -0.4, 0.89, 0.12, '#9ad8e8', { lucido: true }).cil(0.05, 0.05, 0.26, -0.22, 0.89, 0.08, '#b9a2f0', { lucido: true }).sfera(0.05, 0.02, 0.95, 0.16, '#7de0a0', { luce: true });
      metti(schermo(0.38, 0.24, tela(128, 80, (g) => { g.fillStyle = '#1d2b22'; g.fillRect(0, 0, 128, 80); g.fillStyle = '#8df0a5'; g.font = 'bold 15px monospace'; g.fillText('>>> run()', 8, 26); g.fillText('ok', 8, 48); }), true), 0.36, 1.05, -0.082).rotation.x = -0.18;
      break;
    case 'netbridge': {
      f.cil(0.26, 0.32, 0.12, 0, 0, 0, METALLO, { lati: 10 }).cil(0.05, 0.07, 1, 0, 0.1, 0, CREMA).cubo(0.2, 0.18, 0.18, 0, 0.42, 0.02, '#51718f').sfera(0.022, 0.05, 0.52, 0.12, '#7de0a0', { luce: true }).sfera(0.022, -0.02, 0.52, 0.12, ORO, { luce: true });
      const piatto = new Fucina(); piatto.metti2(new THREE.LatheGeometry([[0, 0], [0.2, 0.03], [0.34, 0.1], [0.42, 0.2], [0.42, 0.22], [0.34, 0.13], [0.2, 0.06], [0, 0.03]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 22), 0, 0, 0, CREMA).cil(0.012, 0.012, 0.34, 0, 0.02, 0, METALLO, { lati: 6 }).sfera(0.045, 0, 0.36, 0, '#ff8a65', { luce: true });
      const g = piatto.fine(); g.rotation.x = 0.85; const perno = new THREE.Group(); perno.add(g); vivo.gira = metti(perno, 0, 1.2, 0);
      break;
    }
    case 'systasks':
      for (const x of [-0.56, 0.56]) f.cubo(0.1, 1.72, 0.1, x, 0, 0, SCURO); f.cubo(1.3, 0.98, 0.08, 0, 0.62, 0, LEGNO).cubo(1.5, 0.08, 0.34, 0, 1.68, 0, '#d9614f', { rx: 0.16 });
      metti(schermo(1.16, 0.84, tela(464, 336, (g) => {
        g.fillStyle = '#c99a68'; g.fillRect(0, 0, 464, 336); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '90,55,25' : '255,225,180'},.16)`; g.fillRect(r() * 464, r() * 336, 3, 3); }
        g.save(); g.rotate(-0.012); g.fillStyle = '#fff8e8'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillRect(26, 28, 412, 282); g.shadowColor = 'transparent';
        g.fillStyle = '#5a3c28'; g.font = '700 32px "Hanken Grotesk", sans-serif'; g.fillText('Novità', 48, 72); g.font = '500 21px "Hanken Grotesk", sans-serif'; g.fillStyle = '#3f2c20';
        let y = 106; for (const n of [...ctx.novita].reverse()) { if (y > 285) break; y = testo(g, n.slice(0, 90), 48, y, 366, 25, 1) + 9; } g.restore();
        for (const [x, k] of [[46, '#d9614f'], [418, '#4f8fc0']] as const) { g.fillStyle = k; g.beginPath(); g.arc(x, 34, 9, 0, 7); g.fill(); }
      }), false), 0, 1.11, 0.045);
      break;
    case 'bed': {
      const col = ['#7f9fd6', '#d98a9a', '#7fb590', '#c9a2dc'][Math.floor(r() * 4)];
      f.cubo(1.06, 0.22, 1.86, 0, 0.1, 0, LEGNO).cubo(1.14, 0.86, 0.1, 0, 0, -0.93, SCURO, { r: 0.05 }).cubo(0.98, 0.18, 1.76, 0, 0.28, 0, CREMA, { r: 0.07, di: 'stoffa' }).cubo(1.04, 0.14, 1.18, 0, 0.38, 0.32, col, { r: 0.07, di: 'tappeto' }).cubo(1.05, 0.1, 0.2, 0, 0.44, -0.24, '#fff8ea', { r: 0.05, di: 'stoffa' }).cubo(0.66, 0.14, 0.34, 0, 0.45, -0.64, '#ffffff', { r: 0.07, di: 'stoffa' });
      break;
    }
    case 'espresso':
      f.cubo(0.62, 0.84, 0.54, 0, 0, 0, SCURO).cubo(0.7, 0.05, 0.6, 0, 0.84, 0, CREMA).cubo(0.42, 0.42, 0.34, 0, 0.89, -0.04, '#d9614f', { lucido: true }).cubo(0.32, 0.03, 0.2, 0, 0.9, 0.18, METALLO).cubo(0.3, 0.06, 0.1, 0, 1.12, 0.16, METALLO).cil(0.045, 0.035, 0.08, 0, 0.93, 0.18, CREMA).sfera(0.018, 0.14, 1.23, 0.14, '#7de0a0', { luce: true }).cil(0.045, 0.035, 0.08, 0.27, 0.89, 0.18, '#4f8fc0');
      break;
    case 'cucina':
      f.cubo(1.5, 0.84, 0.64, 0, 0, 0, '#5f8fa8').cubo(1.56, 0.06, 0.7, 0, 0.84, 0, CREMA).cubo(0.52, 0.5, 0.02, -0.42, 0.2, 0.32, NERO).cubo(0.4, 0.03, 0.04, -0.42, 0.74, 0.35, METALLO); for (const x of [0.1, 0.5]) f.cubo(0.34, 0.6, 0.02, x, 0.14, 0.33, '#79a9c0');
      f.cil(0.13, 0.13, 0.02, -0.58, 0.9, -0.08, NERO).cil(0.13, 0.13, 0.02, -0.26, 0.9, -0.08, NERO).cil(0.15, 0.13, 0.17, -0.58, 0.92, -0.08, '#e26d5a', { lucido: true }).cil(0.155, 0.155, 0.02, -0.58, 1.09, -0.08, '#f08a76', { lucido: true }).cubo(0.34, 0.03, 0.24, 0.36, 0.9, 0.06, LEGNO).sfera(0.05, 0.3, 0.97, 0.06, '#ef5a4c').sfera(0.045, 0.42, 0.97, 0.03, '#f2914a').cubo(1.5, 0.05, 0.26, 0, 1.62, -0.22, LEGNO);
      for (let i = 0; i < 5; i++) f.cil(0.06, 0.06, 0.15, -0.56 + i * 0.27, 1.67, -0.22, [CREMA, ORO, '#7fb590', '#d98a9a', '#4f8fc0'][i]);
      break;
    case 'tavolo':
      f.cil(0.56, 0.56, 0.06, 0, 0.62, 0, LEGNO, { lati: 26 }).cil(0.07, 0.1, 0.62, 0, 0, 0, SCURO).cil(0.3, 0.34, 0.05, 0, 0, 0, SCURO).cil(0.09, 0.06, 0.12, 0, 0.68, 0, '#79b7d9', { lucido: true }).sfera(0.05, -0.02, 0.88, 0, '#f07fb2').sfera(0.045, 0.05, 0.84, 0.03, '#ffd24a');
      for (let i = 0; i < 3; i++) { const g = i * 2.1 + 0.5; f.cil(0.17, 0.15, 0.06, Math.sin(g) * 0.78, 0.36, Math.cos(g) * 0.78, '#e26d5a').cil(0.035, 0.05, 0.36, Math.sin(g) * 0.78, 0, Math.cos(g) * 0.78, SCURO); }
      break;
    case 'poltrona': { const col = ['#d98a5a', '#5f9f8a', '#c0607a'][Math.floor(r() * 3)]; f.cubo(0.76, 0.3, 0.7, 0, 0.1, 0, col, { r: 0.1, di: 'stoffa' }).cubo(0.76, 0.62, 0.2, 0, 0.3, -0.28, col, { r: 0.1, di: 'stoffa' }).cubo(0.18, 0.34, 0.62, -0.36, 0.26, 0, col, { r: 0.08, di: 'stoffa' }).cubo(0.18, 0.34, 0.62, 0.36, 0.26, 0, col, { r: 0.08, di: 'stoffa' }).cubo(0.5, 0.12, 0.48, 0, 0.36, 0.05, CREMA, { r: 0.06, di: 'stoffa' }); for (const x of [-0.3, 0.3]) for (const z of [-0.26, 0.26]) f.cil(0.03, 0.02, 0.12, x, 0, z, SCURO, { lati: 6 }); break; }
    case 'camino': {
      const S = '#c9b8a2', M = '#b5694c';
      f.cubo(1.5, 0.07, 0.86, 0, 0, 0.09, '#8f8a86', { r: 0.02, di: 'pietra' }).cubo(0.86, 1, 0.05, 0, 0.05, -0.3, '#2b211d', { di: 'mattoni' });
      for (const x of [-0.54, 0.54]) f.cubo(0.3, 0.9, 0.46, x, 0.06, -0.1, S, { r: 0.025, di: 'pietra' }).cubo(0.04, 0.9, 0.4, x * 0.72, 0.06, -0.12, '#3a2c26', { r: 0.01 }).cubo(0.36, 0.09, 0.52, x, 0.05, -0.1, '#b9a68f', { r: 0.02, di: 'pietra' });
      f.cubo(1.38, 0.24, 0.48, 0, 0.9, -0.1, S, { r: 0.025, di: 'pietra' }).cubo(0.24, 0.27, 0.51, 0, 0.885, -0.1, '#ddcdb7', { r: 0.03, di: 'pietra' }).cubo(1.62, 0.085, 0.62, 0, 1.14, -0.06, SCURO, { r: 0.02, di: 'legno' }).cubo(1.02, 1.24, 0.36, 0, 1.22, -0.15, M, { r: 0.015, di: 'mattoni' });
      // Un quadro sul camino, due candele, una piantina, e un filo di lucine sulla mensola.
      f.cubo(0.66, 0.5, 0.04, 0, 1.52, 0.04, ORO, { r: 0.015 }).cubo(0.56, 0.2, 0.045, 0, 1.76, 0.043, '#f4b183', { r: 0.004 }).cubo(0.56, 0.2, 0.045, 0, 1.565, 0.043, '#3f7fa6', { r: 0.004 }).sfera(0.06, 0.1, 1.79, 0.065, '#fff0c2', { sz: 0.1 });
      for (const [x, h] of [[-0.68, 0.17], [-0.58, 0.11], [0.66, 0.14]]) { f.cil(0.035, 0.038, h, x, 1.225, 0.06, CREMA, { lati: 12 }); if (acceso) f.cono(0.014, 0.05, x, 1.23 + h, 0.06, '#ffcf6a', { luce: true, lati: 7 }); }
      f.cil(0.055, 0.04, 0.08, 0.56, 1.225, 0.1, '#d98a5a', { lati: 12 }).zolla(0.075, 0.56, 1.35, 0.1, VERDE, { di: 'foglia' });
      for (let i = 0; i <= 15; i++) { const q = i / 15, y = 1.13 - Math.abs(Math.sin(q * Math.PI * 3)) * 0.085; f.sfera(0.019, -0.78 + q * 1.56, y - 0.015, 0.268, i % 3 ? '#ffd98a' : '#ffb86a', { luce: true }); }
      // Alari, ceppi e brace.
      for (const x of [-0.24, 0.24]) f.cubo(0.03, 0.05, 0.36, x, 0.07, -0.08, NERO, { r: 0.01 }).cil(0.018, 0.022, 0.2, x, 0.07, 0.11, NERO, { lati: 8 }).sfera(0.03, x, 0.29, 0.11, ORO, { lucido: true });
      for (const [y, z, g, s] of [[0.12, -0.16, 0.05, 0.05], [0.12, -0.02, -0.08, 0.055], [0.2, -0.09, 0.16, 0.048]]) f.cil(s, s, 0.62, 0, y - 0.31, z, '#5a3a26', { rz: Math.PI / 2, ry: g, lati: 10, di: 'corteccia' });
      if (acceso) { for (let i = 0; i < 12; i++) f.zolla(0.024 + r() * 0.02, (r() - 0.5) * 0.52, 0.085, -0.09 + (r() - 0.5) * 0.24, i % 3 ? '#ff6a24' : '#ffb04a', { luce: true }); metti(fiamma(0.74, 0.74, r()), 0, 0.1, -0.16); metti(fiamma(0.56, 0.56, r() + 2), 0.03, 0.1, -0.05); vivo.luce = { x: 0, y: 0.62, z: 0.62, colore: '#ff9440', forza: 11 }; }
      break;
    }
    case 'divano': {
      const C = '#3f7d78', K = '#4a918b'; f.cubo(1.46, 0.24, 0.74, 0, 0.12, 0, C, { r: 0.09, di: 'stoffa' }).cubo(1.46, 0.6, 0.22, 0, 0.28, -0.3, C, { r: 0.1, di: 'stoffa' }); for (const x of [-0.66, 0.66]) f.cubo(0.2, 0.42, 0.72, x, 0.2, 0, C, { r: 0.09, di: 'stoffa' }); for (const x of [-0.29, 0.29]) f.cubo(0.56, 0.16, 0.56, x, 0.33, 0.06, K, { r: 0.075, di: 'stoffa' }).cubo(0.54, 0.36, 0.14, x, 0.47, -0.17, K, { r: 0.07, di: 'stoffa', rx: -0.16 });
      f.cubo(0.32, 0.3, 0.12, -0.42, 0.5, 0, '#f2b84b', { r: 0.055, di: 'stoffa', rx: -0.35, ry: 0.25 }).cubo(0.3, 0.28, 0.11, 0.44, 0.5, 0, '#d9614f', { r: 0.05, di: 'stoffa', rx: -0.35, ry: -0.3 });
      // La coperta buttata sul bracciolo.
      f.cubo(0.25, 0.025, 0.5, 0.66, 0.625, 0.06, CREMA, { r: 0.012, di: 'tappeto' }).cubo(0.02, 0.32, 0.5, 0.775, 0.31, 0.06, CREMA, { r: 0.01, di: 'tappeto' }).cubo(0.022, 0.05, 0.5, 0.776, 0.36, 0.06, '#d98a5a', { r: 0.008, di: 'tappeto' }); for (const x of [-0.6, 0.6]) for (const z of [-0.28, 0.28]) f.cil(0.03, 0.022, 0.13, x, 0, z, SCURO, { lati: 8 }); break;
    }
    case 'tavolino': {
      f.cil(0.36, 0.36, 0.045, 0, 0.34, 0, LEGNO, { lati: 30, di: 'legno' }).cil(0.3, 0.3, 0.025, 0, 0.14, 0, SCURO, { lati: 26, di: 'legno' }); for (let i = 0; i < 3; i++) { const g = i * 2.094 + 0.5; f.cil(0.025, 0.02, 0.36, Math.sin(g) * 0.27, 0, Math.cos(g) * 0.27, SCURO, { lati: 8 }); }
      f.cubo(0.24, 0.03, 0.17, -0.02, 0.165, 0, '#c0607a', { r: 0.008, ry: 0.3 }).cubo(0.21, 0.025, 0.15, -0.02, 0.195, 0, '#5b8fd0', { r: 0.008, ry: 0.05 });
      f.sfera(0.085, -0.11, 0.455, -0.08, '#e8efe8', { sy: 0.85, lucido: true }).cil(0.035, 0.045, 0.02, -0.11, 0.52, -0.08, '#d6e2d8', { lati: 14 }).sfera(0.015, -0.11, 0.55, -0.08, ORO).cil(0.012, 0.02, 0.1, -0.02, 0.42, -0.08, '#e8efe8', { rz: -0.8, lati: 8 }).anello(0.045, 0.01, -0.2, 0.46, -0.08, '#e8efe8');
      for (const [x, z] of [[0.13, 0.1], [-0.09, 0.17]]) f.cil(0.06, 0.05, 0.01, x, 0.386, z, CREMA, { lati: 16 }).cil(0.042, 0.03, 0.055, x, 0.394, z, '#d98a5a', { lati: 14 }).cil(0.036, 0.036, 0.004, x, 0.446, z, '#8a4a22', { lati: 14 });
      f.cil(0.04, 0.04, 0.075, 0.18, 0.385, -0.12, CREMA, { lati: 14 }).cono(0.014, 0.05, 0.18, 0.465, -0.12, '#ffcf6a', { luce: true, lati: 8 }); vivo.luce = { x: 0.18, y: 0.65, z: -0.12, colore: '#ffc070', forza: 1.6, notte: true }; break;
    }
    case 'cuccia': f.cil(0.25, 0.23, 0.05, 0, 0, 0, '#8a5a38', { lati: 24, di: 'paglia' }).anello(0.215, 0.05, 0, 0.075, 0, '#b07f54', { rx: Math.PI / 2, di: 'paglia' }).sfera(0.19, 0, 0.055, 0, '#d9614f', { sy: 0.3, di: 'stoffa' }).sfera(0.03, 0.29, 0.03, 0.16, '#5b8fd0'); break;
    case 'lucine': {
      for (const x of [-0.62, 0.62]) f.cil(0.022, 0.028, 1.95, x, 0, 0, SCURO, { lati: 8, di: 'legno' }).cil(0.1, 0.12, 0.05, x, 0, 0, SCURO, { lati: 14 }).sfera(0.035, x, 1.96, 0, ORO);
      for (const [y, molle] of [[1.9, 0.26], [1.62, 0.2]]) for (let i = 0; i <= 11; i++) { const q = i / 11, x = -0.62 + q * 1.24, h = y - Math.sin(q * Math.PI) * molle; if (i && i < 11) f.cil(0.004, 0.004, 0.04, x, h, 0, NERO, { lati: 5 }).sfera(0.024, x, h - 0.02, 0, ['#ffd98a', '#ffb86a', '#ffe9b8'][i % 3], { luce: true }); if (i < 11) { const q2 = (i + 1) / 11, x2 = -0.62 + q2 * 1.24, h2 = y - Math.sin(q2 * Math.PI) * molle, l = Math.hypot(x2 - x, h2 - h); f.cil(0.004, 0.004, l, (x + x2) / 2, (h + h2) / 2 - l / 2 + 0.02, 0, NERO, { lati: 5, rz: Math.atan2(h2 - h, x2 - x) - Math.PI / 2 }); } }
      vivo.luce = { x: 0, y: 1.6, z: 0.15, colore: '#ffc878', forza: 3.2, notte: true }; break;
    }
    case 'amaca': {
      for (const s of [-1, 1]) f.cil(0.045, 0.06, 1.35, s * 0.92, 0, 0, SCURO, { lati: 10, di: 'corteccia', rz: -s * 0.14 }).cubo(0.1, 0.06, 0.6, s * 0.86, 0, 0, SCURO, { r: 0.02, di: 'legno' });
      const n = 14, y = (q: number) => 1.02 - Math.sin(q * Math.PI) * 0.56; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, x0 = -0.8 + a * 1.6, x1 = -0.8 + b * 1.6, m = (a + b) / 2, largo = 0.12 + Math.sin(m * Math.PI) ** 0.5 * 0.52; f.cubo(Math.hypot(x1 - x0, y(b) - y(a)) + 0.012, 0.03, largo, (x0 + x1) / 2, (y(a) + y(b)) / 2, 0, ['#e0733d', CREMA, '#3f8fa6', CREMA][i % 4], { r: 0.012, di: 'stoffa', rz: Math.atan2(y(b) - y(a), x1 - x0) }); }
      f.cubo(0.24, 0.09, 0.32, -0.42, 0.56, 0, '#f2b84b', { r: 0.04, di: 'stoffa', rz: -0.55 }); break;
    }
    case 'tappeto': {
      const col = ctx.tappeto ?? '#4f6fae', scuro = `#${new THREE.Color(col).multiplyScalar(0.72).getHexString()}`, chiaro = `#${new THREE.Color(col).multiplyScalar(1.1).getHexString()}`; f.cubo(2.5, 0.02, 1.9, 0, 0, 0, scuro, { r: 0.01, di: 'stoffa' }).cubo(2.34, 0.024, 1.74, 0, 0, 0, '#f3e6cc', { r: 0.01, di: 'stoffa' }).cubo(2.26, 0.028, 1.66, 0, 0, 0, chiaro, { r: 0.01, di: 'tappeto' });
      for (const k of [-1, 1]) for (let i = 0; i < 26; i++) f.cubo(0.1, 0.012, 0.022, k * 1.29, 0, -0.91 + i * 0.0725, '#f3e6cc', { r: 0.001, di: 'stoffa', ry: (r() - 0.5) * 0.5 }); break;
    }
    case 'lamp': f.cil(0.17, 0.2, 0.05, 0, 0, 0, SCURO).cil(0.02, 0.02, 1.35, 0, 0.04, 0, ORO, { lati: 8 }).cil(0.15, 0.26, 0.3, 0, 1.32, 0, acceso ? '#ffe2a0' : '#c9b890', { luce: acceso }); if (acceso) vivo.luce = { x: 0, y: 1.35, z: 0.1, colore: '#ffca80', forza: 5 }; break;
    case 'plant': { f.cil(0.2, 0.15, 0.28, 0, 0, 0, '#d98a5a').cil(0.18, 0.18, 0.02, 0, 0.27, 0, '#5a4030'); ciuffo(f, 0.27, 17, 0.72, r); break; }
    case 'telescopio': for (let i = 0; i < 3; i++) { const g = i * 2.094; f.cil(0.025, 0.03, 1, Math.sin(g) * 0.2, 0, Math.cos(g) * 0.2, SCURO, { rx: -Math.cos(g) * 0.35, rz: Math.sin(g) * 0.35, lati: 8 }); } f.sfera(0.08, 0, 1, 0, ORO, { lucido: true }).cil(0.13, 0.1, 0.95, 0, 0.74, -0.12, '#3f5f9f', { rx: -0.85, lucido: true }).cil(0.15, 0.15, 0.1, 0, 1.46, -0.5, ORO, { rx: -0.85, lucido: true }).cil(0.05, 0.05, 0.16, 0, 0.84, 0.32, NERO, { rx: -0.85 }); break;
    case 'globo': { f.cil(0.18, 0.24, 0.06, 0, 0, 0, SCURO).cil(0.04, 0.06, 0.6, 0, 0.05, 0, LEGNO).anello(0.33, 0.02, 0, 0.96, 0, ORO, { ry: 0.3, lucido: true }); const b = new Fucina(); b.sfera(0.28, 0, 0, 0, '#5fa8d9', { lucido: true }); for (let i = 0; i < 11; i++) { const p = new THREE.Vector3().setFromSphericalCoords(0.255, 0.5 + r() * 2.1, r() * 6.3); b.zolla(0.06 + r() * 0.06, p.x, p.y, p.z, i % 3 ? '#7fbf6a' : '#e0c27a'); } vivo.gira = metti(b.fine(), 0, 0.96, 0); break; }
    case 'cavalletto': f.cil(0.022, 0.026, 1.6, -0.3, 0, 0.05, LEGNO, { rz: -0.12, lati: 8 }).cil(0.022, 0.026, 1.6, 0.3, 0, 0.05, LEGNO, { rz: 0.12, lati: 8 }).cil(0.022, 0.026, 1.5, 0, 0, -0.28, LEGNO, { rx: 0.2, lati: 8 }).cubo(0.8, 0.05, 0.12, 0, 0.62, 0.08, LEGNO).cubo(0.86, 0.68, 0.04, 0, 0.68, 0.06, CREMA, { rx: -0.1 }); metti(schermo(0.8, 0.62, c.stato?.titolo ? quadro(c.stato.titolo) : tela(64, 50, (g) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 64, 50); }), false), 0, 1.02, 0.086).rotation.x = -0.1; break;
    case 'giradischi': { f.cubo(0.76, 0.6, 0.5, 0, 0, 0, LEGNO).cubo(0.8, 0.05, 0.54, 0, 0.6, 0, SCURO).cil(0.05, 0.22, 0.4, 0.2, 0.86, -0.1, ORO, { rx: 1, rz: -0.4, lucido: true }); const d = new Fucina(); d.cil(0.21, 0.21, 0.02, 0, 0, 0, NERO, { lucido: true, lati: 28 }).cil(0.07, 0.07, 0.025, 0.004, 0, 0, '#e26d5a'); const g = metti(d.fine(), -0.12, 0.66, 0); if (ctx.musica) vivo.gira = g; break; }
    case 'acquario': { f.cubo(1, 0.5, 0.46, 0, 0, 0, SCURO).cubo(0.92, 0.07, 0.38, 0, 0.52, 0, '#e0c27a').zolla(0.09, -0.26, 0.64, 0, '#9a8fb0').cil(0.01, 0.02, 0.3, 0.28, 0.58, 0.04, VERDE, { lati: 5 }).cil(0.01, 0.02, 0.22, 0.34, 0.58, -0.05, '#78bb68', { lati: 5 }); const v = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.58, 0.42), new THREE.MeshStandardMaterial({ color: '#8fd4f0', transparent: true, opacity: 0.34, roughness: 0.1 })); metti(v, 0, 0.8, 0); const p = new Fucina(); for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 0.6, y = (r() - 0.5) * 0.3, z = (r() - 0.5) * 0.2, k = ['#ff9f5a', '#ffd24a', '#7cc4ff', '#f07fb2'][i % 4]; p.sfera(0.05, x, y, z, k, { sx: 1.4, sz: 0.5 }).cono(0.035, 0.05, x - 0.08, y - 0.025, z, k, { rz: -1.57, lati: 4 }); } vivo.galleggia = metti(p.fine(), 0, 0.82, 0); break; }
    case 'aiuola': f.cubo(0.96, 0.18, 0.72, 0, 0, 0, LEGNO).cubo(0.86, 0.05, 0.62, 0, 0.155, 0, '#6b4a34'); for (const x of [-0.32, -0.11, 0.11, 0.32]) for (const z of [-0.18, 0.02, 0.2]) fiore(f, x + (r() - 0.5) * 0.07, z + (r() - 0.5) * 0.06, r); break;
    case 'albero': { albero(f, 0.95 + r() * 0.2, r); break; }
    case 'alveare': f.cil(0.03, 0.03, 0.5, -0.14, 0, 0, SCURO).cil(0.03, 0.03, 0.5, 0.14, 0, 0, SCURO).cubo(0.5, 0.05, 0.42, 0, 0.5, 0, LEGNO).cil(0.2, 0.22, 0.14, 0, 0.55, 0, ORO).cil(0.17, 0.2, 0.13, 0, 0.68, 0, '#f7ca6a').cil(0.09, 0.17, 0.12, 0, 0.8, 0, ORO).cubo(0.08, 0.05, 0.03, 0, 0.58, 0.21, SCURO); break;
    case 'stagno': {
      for (let i = 0; i < 20; i++) { const g = (i / 20) * Math.PI * 2, k = 1.33 + r() * 0.1; f.zolla(0.13 + r() * 0.08, Math.sin(g) * k, 0.03, Math.cos(g) * k, i % 3 ? '#9aa3a8' : '#b5bcbf', { sy: 0.7 }); }
      for (let i = 0; i < 5; i++) { const g = 2.2 + i * 0.22; f.cil(0.012, 0.018, 0.6 + r() * 0.3, Math.sin(g) * 1.15, 0, Math.cos(g) * 1.15, '#6fa35a', { lati: 5 }).cil(0.03, 0.03, 0.14, Math.sin(g) * 1.15, 0.6, Math.cos(g) * 1.15, SCURO, { lati: 7 }); }
      for (const [x, z] of [[-0.5, 0.5], [-0.72, 0.18], [0.3, -0.7]]) f.cil(0.17, 0.17, 0.015, x, 0.045, z, '#6fb96a', { lati: 12 }); f.sfera(0.06, -0.5, 0.09, 0.5, '#f7b6d2').cubo(0.44, 0.06, 1, 0.95, 0.12, 0.6, LEGNO, { ry: 0.9 });
      const a = new THREE.Mesh(new THREE.CircleGeometry(1.34, 36), new THREE.MeshStandardMaterial({ color: '#4aa8cf', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.92 })); a.rotation.x = -Math.PI / 2; a.receiveShadow = true; metti(a, 0, 0.035, 0).rotation.x = -Math.PI / 2; vivo.acqua = a;
      break;
    }
    case 'panchina': for (const x of [-0.42, 0.42]) f.cubo(0.08, 0.4, 0.36, x, 0, 0, METALLO); for (const z of [-0.12, 0.02, 0.16]) f.cubo(1.1, 0.05, 0.12, 0, 0.4, z, LEGNO); for (const y of [0.58, 0.74]) f.cubo(1.1, 0.12, 0.05, 0, y, -0.2, LEGNO, { rx: -0.12 }); break;
    case 'falo': { for (let i = 0; i < 9; i++) { const g = (i / 9) * 6.283; f.zolla(0.11, Math.sin(g) * 0.42, 0.05, Math.cos(g) * 0.42, i % 2 ? '#8f9599' : '#a9aeb1'); } for (let i = 0; i < 4; i++) f.cil(0.05, 0.06, 0.62, 0, 0.02, 0, SCURO, { rz: 1.1, ry: i * 0.8, lati: 8, di: 'corteccia' }); for (const g of [0.7, 2.4, 4.6]) f.cil(0.13, 0.13, 0.66, Math.sin(g) * 1.12, -0.2, Math.cos(g) * 1.12, LEGNO, { rz: Math.PI / 2, ry: g, lati: 12, di: 'corteccia' }); if (acceso) { const b = new Fucina(); for (let i = 0; i < 6; i++) b.zolla(0.032, Math.sin(i * 2.3) * 0.17, 0, Math.cos(i * 2.3) * 0.17, i % 2 ? '#ff7a2e' : '#ffb347', { luce: true }); metti(b.fine(), 0, 0.08, 0); metti(fiamma(0.92, 1.05, r(), true), 0, 0.08, 0); metti(fiamma(0.6, 0.72, r() + 3, true), 0.04, 0.08, 0.05); vivo.luce = { x: 0, y: 0.8, z: 0, colore: '#ff9a4a', forza: 9 }; } break; }
    case 'fontana': { f.cil(0.72, 0.78, 0.3, 0, 0, 0, '#c9cdd0', { lati: 20 }).cil(0.14, 0.2, 0.7, 0, 0.1, 0, '#b5babd').cil(0.36, 0.18, 0.12, 0, 0.78, 0, '#c9cdd0', { lati: 18 }).cil(0.05, 0.08, 0.2, 0, 0.88, 0, '#b5babd').cil(0.34, 0.34, 0.02, 0, 0.89, 0, '#7cc8ea', { luce: true, lati: 18 }); const a = new THREE.Mesh(new THREE.CircleGeometry(0.66, 26), new THREE.MeshStandardMaterial({ color: '#5fb8e0', roughness: 0.1 })); metti(a, 0, 0.31, 0).rotation.x = -Math.PI / 2; vivo.acqua = a; break; }
    case 'lanterna': f.cil(0.1, 0.13, 0.08, 0, 0, 0, NERO, { lati: 8 }).cil(0.025, 0.03, 1.2, 0, 0.06, 0, NERO, { lati: 8 }).cubo(0.17, 0.22, 0.17, 0, 1.26, 0, '#ffd98a', { luce: true }).cono(0.15, 0.1, 0, 1.48, 0, NERO, { lati: 4, ry: 0.785 }); vivo.luce = { x: 0, y: 1.3, z: 0.1, colore: '#ffc36a', forza: 4, notte: true }; break;
    case 'campanello': f.cil(0.13, 0.16, 0.06, 0, 0, 0, SCURO).cil(0.035, 0.045, 0.72, 0, 0.06, 0, '#8a5a3a', { lati: 10 }).cil(0.17, 0.15, 0.05, 0, 0.78, 0, '#a9744a', { lati: 20 }).cil(0.095, 0.11, 0.035, 0, 0.83, 0, ORO, { lati: 20 }).cil(0.062, 0.068, 0.05, 0, 0.862, 0, '#e0392f', { lati: 20 }); break;
    case 'cassetta': f.cil(0.035, 0.045, 0.85, 0, 0, 0, SCURO, { lati: 8 }).cubo(0.28, 0.22, 0.42, 0, 0.82, 0, '#d9614f', { r: 0.07 }).cubo(0.18, 0.02, 0.01, 0, 0.98, 0.21, NERO).cubo(0.02, 0.17, 0.05, 0.16, 0.96, 0.05, ORO); break;
    case 'statua': f.cubo(0.72, 0.3, 0.72, 0, 0, 0, '#b5babd').cubo(0.56, 0.2, 0.56, 0, 0.3, 0, '#c9cdd0').sfera(0.36, 0, 0.9, 0, ORO, { lucido: true, sy: 0.92 }).cubo(0.4, 0.2, 0.1, 0, 0.84, 0.3, '#8a6520', { r: 0.09 }).sfera(0.1, -0.44, 0.86, 0.1, ORO, { lucido: true }).sfera(0.1, 0.46, 1.1, 0.1, ORO, { lucido: true }); break;
    case 'meteorite': f.zolla(0.34, 0, 0.14, 0, '#4a4458', { sy: 0.8, ry: 0.5 }).zolla(0.12, 0.2, 0.32, 0.12, '#ff9a5a', { luce: true }).zolla(0.08, -0.16, 0.34, 0.16, '#ffd27a', { luce: true }); for (let i = 0; i < 8; i++) f.zolla(0.07, Math.sin(i * 0.8) * 0.5, 0.02, Math.cos(i * 0.8) * 0.5, '#6b5a4a'); vivo.luce = { x: 0, y: 0.6, z: 0, colore: '#ff9a5a', forza: 3 }; break;
    case 'bottiglia': f.cil(0.07, 0.08, 0.26, 0, 0.02, 0, '#7fd0b0', { rz: 1.2, lucido: true }).cil(0.03, 0.04, 0.1, -0.17, 0.12, 0, '#7fd0b0', { rz: 1.2, lucido: true }).cubo(0.05, 0.05, 0.14, 0.01, 0.1, 0, CREMA); break;
    case 'pino': case 'palma': case 'cespuglio': case 'sasso': verdura(c.kind, r, f); break;
    default: if (opera(c.kind, f, ctx.lavoro, r, metti, vivo)) break; if (!m) f.cubo(0.4, 0.4, 0.4, 0, 0, 0, CHIARO);
  }
  if (m) {
    // Ridisegnato: restano solo le parti che mostrano qualcosa di vero, il quadro, le novità, il fuoco.
    const resta = ['cavalletto', 'systasks', 'falo'].includes(c.kind); f.fine().traverse((o) => (o as THREE.Mesh).geometry?.dispose()); if (!resta) extra.splice(0).forEach(butta);
    const vive = monta(m.pezzi, m.anima ?? [], acceso), gruppo = new Fucina().daPezzi(vive.fermi, acceso, ctx.taglia && m.raggio >= 95 ? 1.12 : undefined).fine(), l = m.pezzi.find((p) => p.s === 'luce'); extra.forEach((x) => gruppo.add(x)); vive.gruppi.forEach((x) => gruppo.add(x)); const spegne = m.come === 'lamp' || m.usi?.some((x) => x.accende);
    const luce = l && (acceso || (c.kind !== 'lamp' && !spegne)) ? { x: l.p[0], y: l.p[1] + 0.1, z: l.p[2], colore: l.c, forza: 4, notte: c.kind !== 'lamp' && !spegne } : resta ? vivo.luce : undefined;
    return { gruppo, vivo: { ...(resta ? { fuoco: vivo.fuoco } : {}), ...(luce ? { luce } : {}), ...(vive.moto ? { moto: vive.moto } : {}) } };
  }
  const gruppo = f.fine(); extra.forEach((x) => gruppo.add(x)); const alta = Object.hasOwn(ALTE, c.kind ?? '') ? ALTE[c.kind as keyof typeof ALTE] : null; if (alta) gruppo.children.forEach((x) => x.scale.set(alta[1], alta[0], alta[1]));
  return { gruppo, vivo };
}
/** L'oggetto com'è adesso, scritto a pezzi: serve a chiedere a un'AI di cambiarlo. */
export function ricetta(kind: string): Pezzo[] {
  const m = modelloDi(kind); if (m) return m.pezzi;
  Fucina.annota = true;
  try {
    const { gruppo } = arredo({ kind, instanceId: kind }, { novita: [], musica: true }), out: Pezzo[] = [...(gruppo.userData.nota ?? [])];
    // I pezzi che si muovono hanno un gruppo loro, spostato rispetto all'oggetto.
    for (const figlio of gruppo.children) figlio.traverse((o) => { for (const p of (o.userData.nota ?? []) as Pezzo[]) out.push({ ...p, p: [p.p[0] + figlio.position.x, p.p[1] + figlio.position.y, p.p[2] + figlio.position.z].map((n) => Math.round(n * 1000) / 1000) as Pezzo['p'] }); });
    butta(gruppo);
    // Se sono troppi restano i più grandi, nel loro ordine.
    const grande = (p: Pezzo) => p.d.reduce((a, b) => a * Math.max(b, 0.01), p.d.length === 1 ? p.d[0] ** 2 : 1), soglia = out.length > MAX_PEZZI - 20 ? out.map(grande).sort((a, b) => b - a)[MAX_PEZZI - 21] : 0;
    return out.filter((p) => grande(p) >= soglia).slice(0, MAX_PEZZI);
  } finally { Fucina.annota = false; }
}
/** Alberi e sassi fuori dalle stanze, lungo la riva. */
export function verdura(tipo: 'albero' | 'pino' | 'sasso' | 'palma' | 'cespuglio', r: () => number, dentro?: Fucina): THREE.Group | null {
  const f = dentro ?? new Fucina();
  if (tipo === 'albero') albero(f, 0.8 + r() * 0.5, r);
  else if (tipo === 'pino') {
    // Palchi di rami che scendono verso fuori, ognuno con i suoi aghi.
    tronco(f, 0.62, 0.05, 0.1, r); const l: Foglia[] = [], A = new THREE.Color('#1f4d38'), B = new THREE.Color('#5fa06a');
    for (let t = 0; t < 6; t++) {
      const y = 0.42 + t * 0.27, R = 0.56 - t * 0.088, n = Math.round(46 - t * 5); f.cono(R * 0.8, 0.42, 0, y - 0.04, 0, '#1d4633', { lati: 11, piatto: true, di: 'foglia' });
      for (let i = 0; i < n; i++) for (const k of [0.62, 1]) { const g = (i / n) * 6.2832 + r() * 0.16 + t, q = R * k * (0.86 + r() * 0.16), fuori = V(Math.sin(g), 0, Math.cos(g)); l.push({ p: V(fuori.x * q * 0.62, y + 0.31 - q * 0.36 + (r() - 0.5) * 0.03, fuori.z * q * 0.62), n: V(fuori.x * 0.7, 0.75, fuori.z * 0.7).normalize(), d: V(fuori.x, -0.5 - r() * 0.25, fuori.z).normalize(), s: q * 0.5 + 0.05, w: 0.085, c: `#${A.clone().lerp(B, k * 0.55 + r() * 0.45).getHexString()}` }); }
    }
    for (let i = 0; i < 7; i++) { const g = i * 0.9; l.push({ p: V(0, 2.02, 0), n: V(Math.sin(g) * 0.5, 0.8, Math.cos(g) * 0.5).normalize(), d: V(Math.sin(g) * 0.35, i ? 0.2 : 1, Math.cos(g) * 0.35).normalize(), s: 0.16, w: 0.06, c: '#6fae72' }); }
    f.foglie(l);
  } else if (tipo === 'palma') {
    for (let i = 0; i < 9; i++) f.cil(0.058, 0.074, 0.2, i * i * 0.0062, i * 0.178, 0, i % 2 ? '#a9744a' : '#9a683f', { rz: -i * 0.035, lati: 10, di: 'corteccia' });
    // Ogni fronda è un arco con le foglioline ai due lati.
    const l: Foglia[] = [], cx = 0.42, cy = 1.62, A = new THREE.Color('#2f7a3c'), B = new THREE.Color('#8ccb58');
    for (let i = 0; i < 10; i++) {
      const g = i * 0.628 + r() * 0.2, lungo = 0.95 + r() * 0.25, su = i % 2 ? 0.62 : 0.34, punto = (t: number) => V(cx + Math.sin(g) * lungo * t, cy + su * t - 1.05 * t * t, Math.cos(g) * lungo * t), lato = V(Math.cos(g), 0, -Math.sin(g));
      for (let k = 1; k <= 13; k++) { const t = k / 13, p = punto(t), av = punto(t + 0.05).sub(p).normalize(); f.cil(0.006, 0.009, lungo / 12, p.x, p.y - 0.03, p.z, '#6f9a4a', { lati: 4, rx: Math.atan2(av.z, av.y), rz: -Math.atan2(av.x, av.y) }); for (const s of [-1, 1]) l.push({ p, n: V(lato.x * s * 0.3, 0.95, lato.z * s * 0.3).normalize(), d: lato.clone().multiplyScalar(s).addScaledVector(av, 0.75).add(V(0, -0.35, 0)).normalize(), s: 0.34 * Math.sin(Math.PI * (0.18 + t * 0.76)) + 0.05, w: 0.055, c: `#${A.clone().lerp(B, 0.2 + t * 0.4 + r() * 0.35).getHexString()}` }); }
    }
    f.foglie(l).sfera(0.07, 0.36, 1.52, 0.09, SCURO).sfera(0.07, 0.49, 1.5, -0.05, SCURO).sfera(0.065, 0.45, 1.5, 0.08, '#7a5636');
  } else if (tipo === 'cespuglio') {
    const [chiaro, scuro] = VERDI[Math.floor(r() * 3)], fiori = ['#f07fb2', '#ffd24a', '#ffffff', '#b9a2f0'][Math.floor(r() * 4)];
    f.chioma(0.25, 0, 0.15, 0, chiaro, scuro, r, { n: 95, sy: 0.8, foglia: 0.46 }).chioma(0.18, 0.22, 0.1, 0.06, chiaro, scuro, r, { n: 60, foglia: 0.5 }).chioma(0.16, -0.2, 0.09, -0.04, chiaro, scuro, r, { n: 52, foglia: 0.5 });
    for (let i = 0; i < 9; i++) { const g = i * 2.4, q = 0.05 + r() * 0.2, x = Math.sin(g) * q, z = Math.cos(g) * q; f.sfera(0.026, x, 0.35 - q * 0.45, z, fiori, { sy: 0.7 }).sfera(0.011, x, 0.368 - q * 0.45, z, ORO); }
  } else f.zolla(0.2 + r() * 0.22, 0, 0.08, 0, '#9aa3a8', { sy: 0.7, ry: r() * 3 }).zolla(0.13, 0.26, 0.04, 0.1, '#b5bcbf', { sy: 0.7 }).zolla(0.08, -0.22, 0.02, 0.12, '#8f9599', { sy: 0.7 });
  return dentro ? null : f.fine();
}
