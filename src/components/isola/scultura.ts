import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MATERIE, type Materia } from './materia';

/**
 * Forme morbide: si descrivono come volumi che si fondono l'uno nell'altro, e una sfera ci si stringe intorno.
 * Niente palline incollate: dita, muso e zampe nascono da una pelle sola.
 */
export type Volume = (x: number, y: number, z: number) => number;
/** Unione con le giunture raccordate: `k` è quanto è larga la piega, in metri. */
export const fondi = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Un salsicciotto da A a B, che può stringersi verso la punta. */
export const salsicciotto = (a: number[], b: number[], ra: number, rb: number): Volume => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (x, y, z) => { const p = [x - a[0], y - a[1], z - a[2]], t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / l)); return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - (ra + (rb - ra) * t); };
};
export const uovo = (c: number[], r: number[]): Volume => { const m = Math.min(...r); return (x, y, z) => (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * m; };

type Colora = (x: number, y: number, z: number, k: THREE.Color) => void;
/** `raggi` è l'ovale da cui si parte: deve contenere tutto il volume, visto dal centro. */
export function scolpisci(v: Volume, centro: number[], raggi: number[], fitto: number, colora: Colora, di: Materia): THREE.BufferGeometry {
  const s = new THREE.IcosahedronGeometry(1, fitto); s.deleteAttribute('uv'); s.deleteAttribute('normal');
  const g = mergeVertices(s, 1e-5), p = g.attributes.position, n = p.count, N = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * 3), k = new THREE.Color(), e = 0.0015;
  for (let i = 0; i < n; i++) {
    const d = [p.getX(i) * raggi[0], p.getY(i) * raggi[1], p.getZ(i) * raggi[2]], l = Math.hypot(d[0], d[1], d[2]); let t = 1;
    for (let j = 0; j < 60; j++) { const q = v(centro[0] + d[0] * t, centro[1] + d[1] * t, centro[2] + d[2] * t); if (q < 0.0004) break; t = Math.max(0.02, t - (q / l) * 0.8); }
    const x = centro[0] + d[0] * t, y = centro[1] + d[1] * t, z = centro[2] + d[2] * t; p.setXYZ(i, x, y, z);
    const nx = v(x + e, y, z) - v(x - e, y, z), ny = v(x, y + e, z) - v(x, y - e, z), nz = v(x, y, z + e) - v(x, y, z - e), m = Math.hypot(nx, ny, nz) || 1; N.set([nx / m, ny / m, nz / m], i * 3);
    colora(x, y, z, k); C.set([k.r, k.g, k.b], i * 3); S.set([z + 3, y + 3, x + 3], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('suo', new THREE.BufferAttribute(S, 3)); g.setAttribute('materia', new THREE.BufferAttribute(new Float32Array(n).fill(MATERIE[di]), 1));
  return g;
}

/** Una mano sola per tutti, con le dita in giù e il pollice in avanti: palmo, tre dita tozze e pollice, senza stacchi. */
let mano: THREE.BufferGeometry | null = null;
export function formaMano(): THREE.BufferGeometry {
  if (mano) return mano;
  const palmo = uovo([0, 0.004, 0], [0.056, 0.074, 0.076]), dita = [-0.05, 0, 0.05].map((z, i) => salsicciotto([0, -0.03, z * 0.8], [0, i === 1 ? -0.142 : -0.128, z * 1.36], 0.031, 0.028)), pollice = salsicciotto([0, 0.0, 0.05], [0, -0.044, 0.13], 0.032, 0.026);
  mano = scolpisci((x, y, z) => { let d = palmo(x, y, z); for (const q of dita) d = fondi(d, q(x, y, z), 0.014); return fondi(d, pollice(x, y, z), 0.035); }, [0, -0.025, 0.01], [0.16, 0.2, 0.2], 28, (_x, _y, _z, k) => k.set('#ffffff'), 'feltro');
  mano.userData.condiviso = true; return mano;
}
/** Colora una forma già pronta (un tubo, una sfera) e le dice di che cosa è fatta. */
export function tingi(g: THREE.BufferGeometry, colora: Colora, di: Materia): THREE.BufferGeometry {
  const p = g.attributes.position, n = p.count, C = new Float32Array(n * 3), S = new Float32Array(n * 3), k = new THREE.Color();
  for (let i = 0; i < n; i++) { colora(p.getX(i), p.getY(i), p.getZ(i), k); C.set([k.r, k.g, k.b], i * 3); S.set([p.getY(i) + 3, p.getX(i) + 3, p.getZ(i) + 3], i * 3); }
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('suo', new THREE.BufferAttribute(S, 3)); g.setAttribute('materia', new THREE.BufferAttribute(new Float32Array(n).fill(MATERIE[di]), 1)); return g;
}
