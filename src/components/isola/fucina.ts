import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { conMateria, MATERIE, materiaDi, type Materia } from './materia';
import { MATERIALI, vivace, type Pezzo } from '../../mondo/modelli';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Un oggetto dell'isola è fatto di tanti pezzi semplici. Qui i pezzi si fondono in due sole maglie,
 * una opaca e una luminosa: cento oggetti restano leggeri anche su un telefono.
 */
export const OPACO = conMateria(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 }));
export const LUCIDO = conMateria(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.45 }));
export const LUCE = conMateria(new THREE.MeshBasicMaterial({ vertexColors: true }));
for (const m of [OPACO, LUCIDO, LUCE]) m.userData.condiviso = true;

type Come = { rx?: number; ry?: number; rz?: number; luce?: boolean; lucido?: boolean; /** Facce piatte, da sasso o da chioma. */ piatto?: boolean; sx?: number; sy?: number; sz?: number; sopra?: string; /** Di che cosa è fatto. Se manca lo dice il colore. */ di?: Materia };
export type Foglia = { /** Attaccatura. */ p: THREE.Vector3; /** Da che parte prende luce. */ n: THREE.Vector3; /** Dove punta. */ d: THREE.Vector3; s: number; w: number; c: string };
const _c = new THREE.Color(), _d = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

export class Fucina {
  /** Se acceso ogni pezzo si segna anche a parole: è così che un arredo di serie si può dare in mano a un'AI. */
  static annota = false;
  private nota: Pezzo[] = [];
  private segna(f: Pezzo['f'], d: number[], x: number, y: number, z: number, c: string, o: Come & { r?: number }) {
    if (!Fucina.annota) return; const t = (n: number) => Math.round(n * 1000) / 1000, gr = [o.rx ?? 0, o.ry ?? 0, o.rz ?? 0].map((n) => Math.round((n * 180) / Math.PI)) as Pezzo['p'], m = o.di ?? materiaDi(c, Boolean(o.piatto), Boolean(o.lucido));
    this.nota.push({ f, d: d.map(t), p: [t(x), t(y), t(z)], c, ...((MATERIALI as readonly string[]).includes(m) ? { m: m as Pezzo['m'] } : {}), ...(gr.some(Boolean) ? { g: gr } : {}), ...(o.r && o.r > 0.03 ? { r: o.r } : {}), ...(o.luce ? { s: 'luce' as const } : o.lucido ? { s: 'lucido' as const } : {}) });
  }
  private pezzi: Record<'opaco' | 'lucido' | 'luce', THREE.BufferGeometry[]> = { opaco: [], lucido: [], luce: [] };
  private metti(g: THREE.BufferGeometry, x: number, y: number, z: number, colore: string, o: Come = {}) {
    let geo = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    if (o.piatto) geo.computeVertexNormals();
    // La venatura corre lungo il lato più lungo, e ogni pezzo parte da un punto diverso: due assi non sono mai uguali.
    const n = geo.attributes.position.count, suo = new Float32Array(n * 3), l = geo.attributes.position; geo.computeBoundingBox();
    const g3 = geo.boundingBox!.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)), asse = g3.x >= g3.y && g3.x >= g3.z ? 0 : g3.y >= g3.z ? 1 : 2, sc = [o.sx ?? 1, o.sy ?? 1, o.sz ?? 1], giro = [[0, 1, 2], [1, 0, 2], [2, 1, 0]][asse], via = o.di === 'tappeto' ? 0 : Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 40);
    for (let i = 0; i < n; i++) { const p = [l.getX(i), l.getY(i), l.getZ(i)]; for (let k = 0; k < 3; k++) suo[i * 3 + k] = p[giro[k]] * sc[giro[k]] + via; }
    geo.setAttribute('suo', new THREE.BufferAttribute(suo, 3)); geo.setAttribute('materia', new THREE.BufferAttribute(new Float32Array(n).fill(MATERIE[o.di ?? materiaDi(colore, Boolean(o.piatto), Boolean(o.lucido))]), 1));
    geo.applyMatrix4(_m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)));
    const p = geo.attributes.position, col = new Float32Array(p.count * 3);
    geo.computeBoundingBox();
    const b = geo.boundingBox!, alto = Math.max(0.001, b.max.y - b.min.y);
    _c.set(colore); if (o.sopra) _d.set(o.sopra);
    for (let i = 0; i < p.count; i++) {
      const k = o.sopra ? _c.clone().lerp(_d, (p.getY(i) - b.min.y) / alto) : _c;
      col[i * 3] = k.r; col[i * 3 + 1] = k.g; col[i * 3 + 2] = k.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.pezzi[o.luce ? 'luce' : o.lucido ? 'lucido' : 'opaco'].push(geo);
    return this;
  }
  /** Una forma qualsiasi, con il centro nel punto dato. */
  metti2(g: THREE.BufferGeometry, x: number, y: number, z: number, colore: string, o: Come = {}) { if (Fucina.annota) { g.computeBoundingBox(); const b = g.boundingBox!.getSize(new THREE.Vector3()); this.segna('sfera', [(b.x / 2) * (o.sx ?? 1), (b.y / 2) * (o.sy ?? 1), (b.z / 2) * (o.sz ?? 1)], x, y, z, colore, o); } return this.metti(g, x, y, z, colore, o); }
  /** x, z al centro; y è la base del pezzo. */
  cubo(w: number, h: number, d: number, x: number, y: number, z: number, colore: string, o: Come & { r?: number } = {}) { this.segna('cubo', [w, h, d], x, y, z, colore, o); const r = Math.min(o.r ?? 0.03, w / 2.1, h / 2.1, d / 2.1); return this.metti(r <= 0.012 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, r > 0.05 ? 2 : 1, r), x, y + h / 2, z, colore, o); }
  cil(su: number, giu: number, h: number, x: number, y: number, z: number, colore: string, o: Come & { lati?: number } = {}) { this.segna('cilindro', [su, giu, h], x, y, z, colore, o); return this.metti(new THREE.CylinderGeometry(su, giu, h, o.lati ?? 18), x, y + h / 2, z, colore, o); }
  sfera(r: number, x: number, y: number, z: number, colore: string, o: Come = {}) { this.segna('sfera', o.sx || o.sy || o.sz ? [r * (o.sx ?? 1), r * (o.sy ?? 1), r * (o.sz ?? 1)] : [r], x, y, z, colore, o); return this.metti(new THREE.SphereGeometry(r, 18, 14), x, y, z, colore, o); }
  /** Un sasso o una chioma: pochi lati, facce piatte. */
  zolla(r: number, x: number, y: number, z: number, colore: string, o: Come = {}) { this.segna('sasso', o.sx || o.sy || o.sz ? [r * (o.sx ?? 1), r * (o.sy ?? 1), r * (o.sz ?? 1)] : [r], x, y, z, colore, { piatto: true, ...o }); return this.metti(new THREE.IcosahedronGeometry(r, 1), x, y, z, colore, { piatto: true, ...o }); }
  cono(r: number, h: number, x: number, y: number, z: number, colore: string, o: Come & { lati?: number } = {}) { this.segna('cono', [r, h], x, y, z, colore, o); return this.metti(new THREE.ConeGeometry(r, h, o.lati ?? 14), x, y + h / 2, z, colore, o); }
  anello(r: number, tubo: number, x: number, y: number, z: number, colore: string, o: Come & { arco?: number } = {}) { this.segna('anello', [r, tubo], x, y, z, colore, o); return this.metti(new THREE.TorusGeometry(r, tubo, 8, 28, o.arco ?? Math.PI * 2), x, y, z, colore, o); }
  /** Foglie una per una, ripiegate sulla nervatura. La luce la prendono come se la chioma fosse piena: per questo la normale è data da fuori. */
  foglie(l: Foglia[]) {
    if (!l.length) return this;
    const n = l.length * 12, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * 3), M = new Float32Array(n).fill(MATERIE.foglia), lato = new THREE.Vector3(), su = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), k = new THREE.Color(); let i = 0;
    for (const { p, n: nn, d: dir, s, w, c: col } of l) {
      lato.crossVectors(dir, nn).normalize(); if (!Number.isFinite(lato.x) || lato.lengthSq() < 0.5) lato.set(1, 0, 0); su.crossVectors(lato, dir).normalize();
      a.copy(p); b.copy(p).addScaledVector(dir, s * 0.45).addScaledVector(lato, w / 2).addScaledVector(su, s * 0.1); c.copy(p).addScaledVector(dir, s).addScaledVector(su, -s * 0.1); d.copy(p).addScaledVector(dir, s * 0.45).addScaledVector(lato, -w / 2).addScaledVector(su, s * 0.1);
      k.set(col); for (const v of [a, b, c, a, c, d, c, b, a, d, c, a]) { const q = v === a ? 0.78 : v === c ? 1.12 : 1; P.set([v.x, v.y, v.z], i); N.set([nn.x, nn.y, nn.z], i); C.set([k.r * q, k.g * q, k.b * q], i); S.set([v.x, v.y, v.z], i); i += 3; }
    }
    const g = new THREE.BufferGeometry(); for (const [nome, dati, q] of [['position', P, 3], ['normal', N, 3], ['suo', S, 3], ['materia', M, 1], ['color', C, 3]] as const) g.setAttribute(nome, new THREE.BufferAttribute(dati, q));
    this.pezzi.opaco.push(g); return this;
  }
  /** Una palla di fogliame: dentro è scura e piena, fuori sono foglie. */
  chioma(r: number, x: number, y: number, z: number, chiaro: string, scuro: string, caso: () => number, o: { n?: number; sy?: number; foglia?: number } = {}) {
    const sy = o.sy ?? 0.88, n = o.n ?? 130, f = (o.foglia ?? 0.4) * r, l: Foglia[] = [], A = new THREE.Color(scuro), B = new THREE.Color(chiaro), su = new THREE.Vector3(0, 1, 0);
    this.zolla(r * 0.86, x, y, z, scuro, { sy, ry: caso() * 6 });
    for (let i = 0; i < n; i++) {
      const v = 1 - (2 * (i + 0.5)) / n, g = i * 2.39996 + caso() * 0.5, q = Math.sqrt(1 - v * v), fuori = new THREE.Vector3(Math.cos(g) * q, v, Math.sin(g) * q), k = r * (0.8 + caso() * 0.24), tang = new THREE.Vector3(caso() - 0.5, caso() - 0.7, caso() - 0.5).cross(fuori).normalize();
      const d = tang.multiplyScalar(0.85).addScaledVector(fuori, 0.5).addScaledVector(su, -0.12).normalize(), s = f * (0.7 + caso() * 0.6);
      l.push({ p: new THREE.Vector3(x + fuori.x * k, y + fuori.y * k * sy, z + fuori.z * k), n: fuori.clone().addScaledVector(su, 0.25).normalize(), d, s, w: s * 0.62, c: `#${A.clone().lerp(B, THREE.MathUtils.clamp((v * 0.5 + 0.5) ** 1.15 + (caso() - 0.5) * 0.42, 0, 1)).getHexString()}` });
    }
    return this.foglie(l);
  }
  /** Un modello scritto a parole diventa pezzi veri. `acceso` falso spegne ciò che fa luce. */
  daPezzi(l: Pezzo[], acceso = true, taglio = Infinity) {
    for (const { f, d: tutto, p: [x, y, z], c: detto, m, g, r, s } of l) {
      const c = vivace(detto, m);
      // Sopra il taglio non si disegna: è ciò che lascia vedere dentro una cosa grande come una casa.
      const giu = f === 'cubo' || f === 'cilindro' || f === 'cono' ? y : y - (tutto[1] ?? tutto[0]); if (giu >= taglio) continue;
      const d = [...tutto], k0 = f === 'cubo' ? 1 : f === 'cilindro' ? 2 : -1; if (k0 > 0 && !g?.[0] && !g?.[2]) d[k0] = Math.min(d[k0], taglio - y);
      const k = Math.PI / 180, o: Come = { ...(g ? { rx: g[0] * k, ry: g[1] * k, rz: g[2] * k } : {}), ...(m ? { di: m } : {}), luce: s === 'luce' && acceso, lucido: s === 'lucido' }, sc = d.length === 3 ? { sx: 1, sy: d[1] / d[0], sz: d[2] / d[0] } : {};
      if (f === 'cubo') this.cubo(d[0], d[1], d[2], x, y, z, c, { ...o, r: r ?? 0.03 }); else if (f === 'cilindro') this.cil(d[0], d[1], d[2], x, y, z, c, o); else if (f === 'cono') this.cono(d[0], d[1], x, y, z, c, o);
      else if (f === 'sfera') this.sfera(d[0], x, y, z, c, { ...o, ...sc }); else if (f === 'sasso') this.zolla(d[0], x, y, z, c, { ...o, ...sc }); else this.anello(d[0], d[1], x, y, z, c, o);
    }
    return this;
  }
  fine(): THREE.Group {
    const g = new THREE.Group(); if (Fucina.annota) g.userData.nota = this.nota;
    for (const [k, mat] of [['opaco', OPACO], ['lucido', LUCIDO], ['luce', LUCE]] as const) {
      const l = this.pezzi[k];
      if (!l.length) continue;
      const m = new THREE.Mesh(l.length === 1 ? l[0] : mergeGeometries(l), mat);
      m.castShadow = k !== 'luce'; m.receiveShadow = k !== 'luce';
      if (l.length > 1) l.forEach((x) => x.dispose());
      g.add(m);
    }
    return g;
  }
}
export function butta(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.geometry?.userData.condiviso) m.geometry?.dispose();
    for (const mat of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) {
      if (mat.userData.condiviso) continue;
      const t = (mat as THREE.MeshStandardMaterial).map; if (t && !t.userData.condiviso) t.dispose();
      mat.dispose();
    }
  });
}
/** Numeri a caso ma sempre gli stessi: l'isola non deve cambiare forma a ogni apertura. */
export function caso(seme: string | number) {
  let h = 2166136261; for (const c of String(seme)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
/** Un'etichetta disegnata: schermi, tabelloni, quadri. */
export function tela(w: number, h: number, disegna: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; disegna(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}
export const schermo = (w: number, h: number, t: THREE.Texture, luminoso = true) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), luminoso ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
