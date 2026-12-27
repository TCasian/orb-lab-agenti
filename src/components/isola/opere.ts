import * as THREE from 'three';
import type { LavoroVista } from '../../mondo/catalogo';
import type { Vivo } from './arredi';
import { Fucina, schermo, tela } from './fucina';
import { primaFrase } from '../../mondo/regole';

/**
 * Le costruzioni che dicono la verità: ciò che mostrano viene dal lavoro del gruppo, non dalla fantasia.
 * La lavagna ha i compiti veri, il maxischermo l'ultima cosa consegnata, la galleria le opere finite, e il
 * razzo cresce di un pezzo per ogni compito approvato: a traguardo raggiunto parte.
 */
const LEGNO = '#a9744a', SCURO = '#6f4a30', METALLO = '#8c99a6', NERO = '#23262e', CREMA = '#f6ecd8', ORO = '#f2b84b', ROSSO = '#d9614f';
const VETRO = new THREE.MeshStandardMaterial({ color: '#c4ecf4', transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }); VETRO.userData.condiviso = true;
/** Il fascio del faro: si vede solo quando è buio. */
export const RAGGIO = new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }); RAGGIO.userData.condiviso = true;
const F = (peso: number, px: number) => `${peso} ${px}px "Barlow Semi Condensed", "Arial Narrow", sans-serif`;
export const CARATTERI = ['600 40px "Barlow Semi Condensed"', '700 40px "Barlow Semi Condensed"', '400 40px "JetBrains Mono"'], caratteri = { pronti: false };
const a_capo = (c: CanvasRenderingContext2D, t: string, max: number, righe: number) => { const out: string[] = []; let r = ''; for (const p of t.split(/\s+/)) { const q = r ? `${r} ${p}` : p; if (c.measureText(q).width > max && r) { out.push(r); r = p; } else r = q; } if (r) out.push(r); if (out.length > righe) out[righe - 1] = `${out[righe - 1].replace(/.{2}$/, '')}…`; return out.slice(0, righe); };
const TINTA_TIPO: Record<string, [string, string]> = { html: ['#e0733d', 'Pagina'], md: ['#5b7fe0', 'Testo'], txt: ['#5b7fe0', 'Testo'], py: ['#3f9d6a', 'Codice'], js: ['#d1a12a', 'Codice'], ts: ['#3a7bd5', 'Codice'], css: ['#8a5fd0', 'Stile'], csv: ['#14a396', 'Dati'], json: ['#14a396', 'Dati'], png: ['#c2559a', 'Immagine'], jpg: ['#c2559a', 'Immagine'], svg: ['#c2559a', 'Disegno'] };
export const tipoDi = (f: string) => TINTA_TIPO[f.split('.').at(-1)?.toLowerCase() ?? ''] ?? ['#8f897d', 'File'];

const INCHIOSTRO = '#142024', CARTA = '#f7f5ee', TENUE = '#66757a';
/** I compiti veri, uno per riga: a che punto è, che cos'è, chi lo fa. Si legge anche da lontano. */
function lavagna(l?: LavoroVista) {
  return tela(2048, 1216, (c) => {
    c.fillStyle = CARTA; c.fillRect(0, 0, 2048, 1216); c.fillStyle = INCHIOSTRO; c.textBaseline = 'alphabetic';
    if (!l || !l.traguardo) { c.font = F(700, 150); c.fillText('Nessun obiettivo', 110, 560); c.font = F(500, 78); c.fillStyle = TENUE; c.fillText('Scrivine uno nella pagina Obiettivo', 110, 680); return; }
    c.fillRect(0, 0, 2048, 330); c.fillStyle = '#ffffff'; let px = 104, righe: string[]; do { c.font = F(700, px); righe = a_capo(c, primaFrase(l.traguardo), 1560, 9); px -= 6; } while (righe.length > 2 && px > 66); righe = righe.slice(0, 2); righe.forEach((r, i) => c.fillText(r, 90, (righe.length > 1 ? 138 : 196) + i * (px + 16)));
    c.textAlign = 'right'; c.fillStyle = '#ffd24a'; c.font = F(700, 176); c.fillText(`${l.fatti}/${l.tutti}`, 1960, 226); c.textAlign = 'left';
    const n = Math.max(1, l.tutti), w = (2048 - 8 * (n - 1)) / n; for (let i = 0; i < n; i++) { c.fillStyle = i < l.fatti ? '#3fb37a' : '#33464e'; c.fillRect(i * (w + 8), 306, w, 24); }
    const max = 6, primo = Math.max(0, Math.min(l.compiti.length - max, l.compiti.findIndex((q) => q.stato !== 'fatto') - 1)), mostra = l.compiti.slice(primo, primo + max), H = Math.min(190, 860 / Math.max(3, mostra.length));
    mostra.forEach((q, i) => {
      const y = 350 + i * H, m = y + H / 2, fatto = q.stato === 'fatto', ora = q.stato === 'in corso', fermo = q.stato === 'bloccato', vede = q.stato === 'da controllare';
      if (ora) { c.fillStyle = '#fff0bd'; c.fillRect(0, y, 2048, H); } if (fermo) { c.fillStyle = '#fbdcd6'; c.fillRect(0, y, 2048, H); } c.fillStyle = '#d9d6ca'; c.fillRect(90, y + H - 3, 1868, 3);
      // Il segno: spunta, freccia, punto esclamativo, cerchio vuoto.
      c.lineWidth = 13; c.lineCap = 'square'; c.lineJoin = 'miter'; c.strokeStyle = fatto ? '#2b8f5e' : ora ? '#b07a00' : fermo ? '#c4392f' : vede ? '#3a6fc4' : '#b5b2a6'; c.fillStyle = c.strokeStyle; c.beginPath();
      if (fatto) { c.moveTo(96, m + 2); c.lineTo(122, m + 28); c.lineTo(168, m - 30); c.stroke(); } else if (ora) { c.moveTo(104, m - 36); c.lineTo(168, m); c.lineTo(104, m + 36); c.closePath(); c.fill(); } else if (fermo) { c.fillRect(125, m - 40, 15, 50); c.fillRect(125, m + 24, 15, 15); } else if (vede) { c.arc(126, m - 6, 24, 0, 7); c.moveTo(146, m + 16); c.lineTo(166, m + 36); c.stroke(); } else { c.arc(132, m, 27, 0, 7); c.stroke(); }
      let t = 82; do { c.font = F(fatto ? 500 : 700, t); t -= 4; } while (c.measureText(q.titolo).width > 1230 && t > 50); c.fillStyle = fatto ? TENUE : INCHIOSTRO; c.fillText(a_capo(c, q.titolo, 1230, 1)[0], 228, m + t * 0.36);
      c.font = F(600, 60); const largo = Math.min(420, c.measureText(q.chi).width); c.fillStyle = fatto ? TENUE : INCHIOSTRO; c.textAlign = 'right'; c.fillText(q.chi, 1958, m + 21, 420); c.textAlign = 'left'; c.fillStyle = q.colore; c.fillRect(1958 - largo - 50, m - 16, 32, 32);
    });
  });
}
const foto = new Map<string, THREE.Texture>();
const parole = (r: string) => r.replace(/\t/g, '  ');
/** L'ultima cosa consegnata: com'è davvero se si può vedere, altrimenti spiegata. Mai un file grezzo tagliato a metà. */
function proiezione(m: NonNullable<LavoroVista['mostra']> | undefined, w: number, h: number) {
  const s = schermo(w, h, tela(2048, 1216, (c) => {
    c.textBaseline = 'alphabetic'; c.fillStyle = INCHIOSTRO; c.fillRect(0, 0, 2048, 1216);
    if (!m) { c.fillStyle = '#ffd24a'; c.font = F(700, 150); c.fillText('In attesa', 110, 580); c.fillStyle = '#b0bfbd'; c.font = F(500, 78); c.fillText('Qui appare ogni lavoro consegnato', 110, 700); return; }
    const [tinta, tipo] = tipoDi(m.file), titolo = m.titolo || (m.file.split('/').at(-1) ?? '').replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').replace(/^./, (x) => x.toUpperCase()), voci = m.voci ?? [];
    const testa = (chiaro: boolean) => { c.fillStyle = tinta; c.fillRect(0, 0, 36, 1216); c.font = F(600, 58); c.fillStyle = chiaro ? TENUE : '#93a4a3'; c.fillText(`${tipo} di ${m.chi}`, 120, 118); let px = 142, r: string[]; do { c.font = F(700, px); r = a_capo(c, titolo, 1820, 4); px -= 8; } while (r.length > 2 && px > 80); r = r.slice(0, 2); c.fillStyle = chiaro ? INCHIOSTRO : '#ffffff'; r.forEach((x, i) => c.fillText(x, 116, 126 + (px + 12) * (i + 1))); return 126 + (px + 12) * r.length + 60; };
    if (voci.length) {
      c.fillStyle = CARTA; c.fillRect(0, 0, 2048, 1216); let y = testa(true) + 20;
      for (const [k, v] of voci) { if (y > 1130) break; c.fillStyle = '#d9d6ca'; c.fillRect(120, y - 6, 1840, 3); c.fillStyle = TENUE; c.font = F(600, 50); c.fillText(a_capo(c, k, 430, 1)[0] ?? '', 120, y + 66); c.fillStyle = INCHIOSTRO; c.font = F(600, 60); const r = a_capo(c, v, k ? 1380 : 1820, y > 960 ? 1 : 2); r.forEach((x, i) => c.fillText(x, k ? 580 : 120, y + 68 + i * 66)); y += 36 + Math.max(1, r.length) * 66 + 18; }
      return;
    }
    const y = testa(false) + 10; c.font = '400 38px "JetBrains Mono", monospace'; const quante = Math.floor((1190 - y) / 54);
    m.righe.slice(0, quante).forEach((r, i) => { const t = parole(r), riga = t.length > 78 ? `${t.slice(0, 77)}…` : t; c.fillStyle = /^\s*(#|\/\/|<!--|\*|""")/.test(t) ? '#7b9a8f' : /^\s*(def|class|function|export|import|from|const|async|return)\b/.test(t) ? '#ffd24a' : '#dfe8e6'; c.fillText(riga, 120, y + 34 + i * 54); });
  }));
  if (m?.immagine) {
    const via = `/api/vetrina?v=${m.v}`, mat = s.material as THREE.MeshBasicMaterial, metti = (t: THREE.Texture) => { const v = mat.map; mat.map = t; mat.needsUpdate = true; if (v && !v.userData.condiviso) v.dispose(); };
    const t = foto.get(via); if (t) metti(t); else new THREE.TextureLoader().load(via, (n) => { n.colorSpace = THREE.SRGBColorSpace; n.anisotropy = 8; n.userData.condiviso = true; foto.set(via, n); for (const [k, x] of foto) if (foto.size > 6 && k !== via) { x.dispose(); foto.delete(k); } metti(n); });
  }
  return s;
}
/** Lo schermo di una scrivania: ciò che sta scrivendo chi ci lavora. */
export const monitor = (m: { file: string; righe: string[] }) => tela(1024, 576, (g) => { g.fillStyle = INCHIOSTRO; g.fillRect(0, 0, 1024, 576); g.fillStyle = tipoDi(m.file)[0]; g.fillRect(0, 0, 1024, 70); g.fillStyle = '#fff'; g.font = F(700, 46); g.fillText(m.file.split('/').at(-1) ?? '', 28, 50); g.font = '400 34px "JetBrains Mono", monospace'; m.righe.slice(0, 10).forEach((r, i) => { g.fillStyle = /^\s*(#|\/\/|<!--)/.test(r) ? '#7b9a8f' : /^\s*(def|class|function|import|from|const|return)\b/.test(r) ? '#ffd24a' : '#dfe8e6'; g.fillText(r.slice(0, 48), 28, 122 + i * 47); }); });

type Metti = (o: THREE.Object3D, x: number, y: number, z: number, ry?: number) => THREE.Object3D;
/** Disegna una di queste costruzioni. false se non è una delle sue. */
export function opera(kind: string, f: Fucina, l: LavoroVista | undefined, r: () => number, metti: Metti, vivo: Vivo): boolean {
  switch (kind) {
    case 'lavagna':
      for (const x of [-1.2, 1.2]) f.cil(0.06, 0.08, 2.05, x, 0, -0.04, SCURO, { lati: 10 }).cubo(0.5, 0.08, 0.5, x, 0, 0, SCURO);
      f.cubo(2.6, 1.6, 0.08, 0, 0.55, 0, LEGNO).cubo(2.9, 0.09, 0.42, 0, 2.18, 0.04, ROSSO, { rx: 0.14 }).cubo(2.3, 0.05, 0.12, 0, 0.5, 0.08, LEGNO); for (let i = 0; i < 4; i++) f.cil(0.02, 0.02, 0.1, -0.5 + i * 0.16, 0.57, 0.1, [CREMA, ORO, ROSSO, '#7cc4ff'][i], { rz: 1.57, lati: 8 });
      for (const x of [-0.8, 0.8]) f.sfera(0.05, x, 2.13, 0.24, '#ffe7a8', { luce: true });
      metti(schermo(2.44, 1.45, lavagna(l), false), 0, 1.35, 0.046); vivo.luce = { x: 0, y: 1.9, z: 0.7, colore: '#ffe2a8', forza: 3, notte: true }; return true;
    case 'maxischermo':
      for (const x of [-1.25, 1.25]) { f.cubo(0.6, 0.14, 0.7, x, 0, 0, NERO); for (const [a, b] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) f.cil(0.022, 0.022, 2.7, x + a, 0.1, b - 0.12, METALLO, { lati: 6 }); for (let i = 0; i < 6; i++) f.cubo(0.24, 0.025, 0.24, x, 0.4 + i * 0.42, -0.12, METALLO); }
      f.cubo(2.94, 1.78, 0.12, 0, 0.86, 0.02, NERO, { r: 0.05 }).cubo(3, 0.08, 0.2, 0, 2.66, -0.02, METALLO); for (let i = 0; i < 4; i++) f.sfera(0.055, -1.05 + i * 0.7, 2.74, 0.04, ['#ffd24a', '#ff8fb8', '#7cc4ff', '#9ee6a8'][i], { luce: true });
      metti(proiezione(l?.mostra, 2.78, 1.65), 0, 1.75, 0.09); vivo.luce = { x: 0, y: 1.6, z: 0.9, colore: '#a8c8ff', forza: 4, notte: true }; return true;
    case 'galleria': {
      const opere = (l?.compiti ?? []).filter((c) => c.stato === 'fatto').slice(-5);
      for (let i = 0; i < 5; i++) {
        const a = (i - 2) * 0.46, x = Math.sin(a) * 1.5, z = 0.95 - Math.cos(a) * 1.5, o = opere[i], [tinta, tipo] = tipoDi(o?.file ?? ''); f.cil(0.2, 0.25, 0.1, x, 0, z, '#d9d2c4').cil(0.15, 0.17, 0.62, x, 0.1, z, '#efe8da').cil(0.21, 0.18, 0.07, x, 0.72, z, '#d9d2c4');
        if (!o) { f.sfera(0.035, x, 0.84, z, '#b9b2a4'); continue; }
        f.cil(0.16, 0.16, 0.02, x, 0.79, z, tinta, { luce: true }); const g = new THREE.Group(), q = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.045), new THREE.MeshStandardMaterial({ color: tinta, roughness: 0.4 })), t = tela(368, 464, (c) => { c.fillStyle = '#fbf8ef'; c.fillRect(0, 0, 368, 464); c.fillStyle = tinta; c.fillRect(0, 0, 368, 92); c.fillStyle = '#fff'; c.font = F(700, 42); c.fillText(tipo, 24, 60); c.fillStyle = '#26231d'; c.font = F(700, 40); a_capo(c, o.titolo, 320, 5).forEach((s, k) => c.fillText(s, 24, 154 + k * 48)); c.fillStyle = o.colore; c.beginPath(); c.arc(40, 424, 14, 0, 7); c.fill(); c.fillStyle = '#6b6558'; c.font = F(600, 32); c.fillText(o.chi, 66, 436); });
        q.castShadow = true; g.add(q); const s = schermo(0.42, 0.53, t); s.position.z = 0.025; g.add(s); const giu = s.clone(); giu.position.z = -0.025; giu.rotation.y = Math.PI; g.add(giu); metti(g, x, 1.22, z, -a * 0.9);
      }
      vivo.luce = { x: 0, y: 1.6, z: 0.4, colore: '#ffe2b0', forza: 3, notte: true }; return true;
    }
    case 'razzo': {
      f.cil(0.95, 1.05, 0.14, 0, 0, 0, '#9aa0a8', { lati: 24 }).cil(0.62, 0.62, 0.04, 0, 0.14, 0, NERO, { lati: 24 }); for (let i = 0; i < 8; i++) { const a = i * 0.785; f.cubo(0.3, 0.02, 0.1, Math.sin(a) * 0.82, 0.14, Math.cos(a) * 0.82, i % 2 ? ORO : NERO, { ry: a }); }
      const alto = 3.6; for (const [x, z] of [[0.95, -0.62], [0.62, -0.95], [1.05, -0.95]]) f.cil(0.03, 0.03, alto, x, 0.1, z, ROSSO, { lati: 6 }); for (let i = 0; i < 9; i++) f.cubo(0.46, 0.03, 0.4, 0.87, 0.35 + i * 0.4, -0.84, ROSSO);
      if (!l) return true; const g = new Fucina(), n = Math.max(1, l.tutti), H = 2.1 / n, fatti = l.compiti.filter((c) => c.stato === 'fatto');
      g.cil(0.2, 0.3, 0.24, 0, 0, 0, NERO, { lati: 16 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.cubo(0.05, 0.62, 0.44, Math.sin(a) * 0.46, 0.06, Math.cos(a) * 0.46, ROSSO, { ry: a }); }
      fatti.forEach((c, i) => { const y = 0.24 + i * H; g.cil(0.36, 0.36, H - 0.035, 0, y, 0, i % 2 ? '#f4f1ea' : '#ffffff', { lati: 24, lucido: true }).cil(0.375, 0.375, 0.07, 0, y + H * 0.5 - 0.035, 0, c.colore, { lati: 24, lucido: true }).cil(0.34, 0.34, 0.04, 0, y + H - 0.04, 0, METALLO, { lati: 24 }); if (i === fatti.length - 1 || i % 2 === 0) g.sfera(0.1, 0, y + H * 0.5, 0.31, '#9adcf5', { luce: true }); });
      if (l.fatti >= l.tutti && l.tutti) { const y = 0.24 + n * H; g.cono(0.36, 0.72, 0, y, 0, ROSSO, { lati: 24 }).cil(0.012, 0.012, 0.3, 0, y + 0.68, 0, METALLO, { lati: 6 }).sfera(0.04, 0, y + 1, 0, ORO, { luce: true }); }
      const razzo = g.fine(), fuoco = new Fucina(); fuoco.cono(0.24, 1.1, 0, -1.1, 0, '#ffb03a', { luce: true, rx: Math.PI }).cono(0.14, 0.75, 0, -0.75, 0, '#fff0b0', { luce: true, rx: Math.PI }); const fiamma = fuoco.fine(); fiamma.visible = false; razzo.add(fiamma); razzo.userData.fiamma = fiamma; vivo.lancio = metti(razzo, 0, 0.2, 0); return true;
    }
    case 'faro': {
      f.zolla(1, 0, 0.12, 0, '#8f9298', { sy: 0.32 }).cil(0.4, 0.62, 3, 0, 0.2, 0, '#f7f2e8', { lati: 24 }); const largo = (y: number) => 0.632 - ((y - 0.2) / 3) * 0.22; for (let i = 0; i < 3; i++) { const y = 0.95 + i * 0.8; f.cil(largo(y + 0.42), largo(y), 0.42, 0, y, 0, ROSSO, { lati: 24 }); }
      f.cubo(0.34, 0.66, 0.08, 0, 0.28, 0.58, SCURO, { r: 0.08 }).cil(0.6, 0.5, 0.1, 0, 3.2, 0, NERO, { lati: 20 }).cil(0.27, 0.27, 0.5, 0, 3.3, 0, '#ffeaa6', { lati: 16, luce: true }).cono(0.5, 0.5, 0, 3.82, 0, ROSSO, { lati: 20 }).sfera(0.06, 0, 4.36, 0, ORO); for (let i = 0; i < 10; i++) f.cil(0.014, 0.014, 0.3, Math.sin(i * 0.628) * 0.55, 3.3, Math.cos(i * 0.628) * 0.55, NERO, { lati: 5 }); for (let i = 0; i < 6; i++) f.cil(0.018, 0.018, 0.52, Math.sin(i * 1.047) * 0.36, 3.3, Math.cos(i * 1.047) * 0.36, NERO, { lati: 5 });
      const giro = new THREE.Group(); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.5, 20, 1, true), RAGGIO); m.rotation.z = (s * Math.PI) / 2; m.position.x = s * 2.8; giro.add(m); } vivo.gira = metti(giro, 0, 3.55, 0); vivo.luce = { x: 0, y: 3.5, z: 0, colore: '#ffe7a0', forza: 9, notte: true }; return true;
    }
    case 'mulino': {
      f.cil(0.46, 0.8, 2.5, 0, 0, 0, '#f3eadb', { lati: 8 }).cono(0.62, 0.72, 0, 2.5, 0, '#8a5a3a', { lati: 8 }).cubo(0.44, 0.82, 0.08, 0, 0, 0.74, SCURO, { r: 0.1 }).cubo(0.26, 0.3, 0.06, 0, 1.45, 0.57, '#9adcf5').cil(0.09, 0.09, 0.4, 0, 2.32, 0.44, SCURO, { rx: 1.57 }); for (let i = 0; i < 6; i++) f.zolla(0.16, Math.sin(i * 1.05) * 0.86, 0.06, Math.cos(i * 1.05) * 0.86, '#a5a7a8');
      const p = new Fucina(); p.cil(0.12, 0.12, 0.12, 0, -0.06, 0, SCURO); for (let i = 0; i < 4; i++) { const a = i * 1.5708, s = Math.sin(a), c = Math.cos(a); p.cubo(s ? 1.36 : 0.06, 0.05, s ? 0.06 : 1.36, s * 0.68, 0, c * 0.68, SCURO).cubo(s ? 1.02 : 0.32, 0.02, s ? 0.32 : 1.02, s * 0.82 + c * 0.18, 0.02, c * 0.82 - s * 0.18, CREMA, { di: 'stoffa' }); }
      const pale = p.fine(), perno = new THREE.Group(); perno.rotation.x = Math.PI / 2; perno.add(pale); metti(perno, 0, 2.4, 0.72); vivo.gira = pale; return true;
    }
    case 'mongolfiera': {
      f.cil(0.12, 0.16, 0.12, 0.75, 0, 0.5, SCURO).cil(0.5, 0.56, 0.05, 0, 0, 0, LEGNO, { lati: 20 }); const g = new Fucina(), tinte = [ROSSO, CREMA, ORO, CREMA]; g.cubo(0.6, 0.42, 0.6, 0, 0, 0, '#b98a55', { di: 'stoffa' }).cubo(0.68, 0.06, 0.68, 0, 0.4, 0, SCURO); for (const [x, z] of [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]]) g.cil(0.012, 0.012, 0.92, x, 0.44, z, SCURO, { lati: 5 }); g.sfera(0.09, 0, 0.74, 0, '#ffb03a', { luce: true });
      const punti = [[0.24, 0], [0.62, 0.34], [0.98, 0.82], [1.12, 1.34], [1.0, 1.84], [0.62, 2.2], [0.02, 2.34]].map(([a, b]) => new THREE.Vector2(a, b)); for (let i = 0; i < 12; i++) g.metti2(new THREE.LatheGeometry(punti, 3, (i * Math.PI) / 6, Math.PI / 6), 0, 1.3, 0, tinte[i % 4], { di: 'stoffa' });
      vivo.galleggia = metti(g.fine(), 0, 0.9, 0); vivo.luce = { x: 0, y: 1.8, z: 0, colore: '#ffb868', forza: 5, notte: true }; return true;
    }
    case 'cupola': {
      f.anello(1.32, 0.09, 0, 0.09, 0, CREMA, { rx: 1.5708 }); for (let i = 0; i < 8; i++) f.metti2(new THREE.TorusGeometry(1.32, 0.03, 6, 20, Math.PI / 2), 0, 0.09, 0, CREMA, { ry: i * 0.7854 }); f.anello(0.94, 0.025, 0, 1.0, 0, CREMA, { rx: 1.5708 });
      for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.35 + (i % 3) * 0.3, h = 0.3 + r() * 0.6; f.cil(0.025, 0.035, h, Math.sin(a) * q, 0.05, Math.cos(a) * q, '#5c9a4f', { lati: 6 }).chioma(0.2 + r() * 0.12, Math.sin(a) * q, h + 0.14, Math.cos(a) * q, ['#86c95f', '#9acb5c', '#73bb58'][i % 3], '#2f6b38', r, { n: 46 }).sfera(0.05, Math.sin(a) * q + 0.12, h + 0.2, Math.cos(a) * q + 0.1, [ROSSO, ORO, '#f07fb2'][i % 3]); }
      const v = new THREE.Mesh(new THREE.SphereGeometry(1.34, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), VETRO); metti(v, 0, 0.09, 0); vivo.luce = { x: 0, y: 0.9, z: 0, colore: '#d8ffcf', forza: 5, notte: true }; return true;
    }
    case 'portale': {
      f.cubo(1.7, 0.16, 0.8, 0, 0, 0, '#8f9298', { r: 0.06 }).anello(0.86, 0.13, 0, 1.12, 0, '#7f858e').anello(0.72, 0.035, 0, 1.12, 0.05, '#a3c0ff', { luce: true }); for (let i = 0; i < 9; i++) f.cubo(0.1, 0.16, 0.3, Math.sin(i * 0.698) * 0.88, 1.04 + Math.cos(i * 0.698) * 0.88, 0, '#5f666f', { rz: -i * 0.698 });
      const s = schermo(1.42, 1.42, tela(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 4, 128, 128, 126); g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#c4d7ff'); g.addColorStop(0.75, '#5b7fe0'); g.addColorStop(1, 'rgba(60,70,190,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4; for (let k = 0; k < 3; k++) { c.beginPath(); for (let i = 0; i < 60; i++) { const a = i * 0.16 + k * 2.1, q = i * 1.9; c.lineTo(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); } c.stroke(); } })); (s.material as THREE.MeshBasicMaterial).transparent = true; (s.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
      metti(s, 0, 1.12, 0); vivo.vortice = s; vivo.luce = { x: 0, y: 1.1, z: 0.6, colore: '#a3c0ff', forza: 6, notte: true }; return true;
    }
    default: return false;
  }
}
