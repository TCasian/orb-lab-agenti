import * as THREE from 'three';
import { modelloDi } from '../../mondo/catalogo';
import type { Pezzo } from '../../mondo/modelli';
import { arredo } from './arredi';
import { butta, Fucina } from './fucina';

/** Le figurine del catalogo: gli stessi modelli dell'isola, fotografati una volta e poi tenuti come immagini. */
const fatte = new Map<string, string>();
const chiave = (kind: string) => `${kind}|${modelloDi(kind)?.t ?? ''}`;

function fotografa(gruppi: Array<[string, () => THREE.Group]>, lato: number): Record<string, string> {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }), out: Record<string, string> = {};
  r.setSize(lato, lato); const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(28, 1, 0.1, 50), l = new THREE.DirectionalLight('#fff4e0', 2.8); l.position.set(3, 5, 4); s.add(l, new THREE.HemisphereLight('#ffffff', '#b59c7a', 1.7));
  for (const [k, fai] of gruppi) {
    const g = fai(), b = new THREE.Box3().setFromObject(g), m = b.getCenter(new THREE.Vector3()), d = Math.max(0.3, b.getSize(new THREE.Vector3()).length() * 1.9);
    s.add(g); c.position.set(m.x + d * 0.55, m.y + d * 0.5, m.z + d * 0.75); c.lookAt(m); r.render(s, c); out[k] = r.domElement.toDataURL('image/webp', 0.9); s.remove(g); butta(g);
  }
  r.dispose(); r.forceContextLoss(); return out;
}
export function miniature(tipi: string[]): Record<string, string> {
  const mancano = tipi.filter((k) => !fatte.has(chiave(k)));
  if (mancano.length) for (const [k, u] of Object.entries(fotografa(mancano.map((k) => [k, () => arredo({ kind: k, instanceId: k, stato: k === 'cavalletto' ? { titolo: 'tramonto sul mare' } : undefined }, { novita: ['Orb: ha dipinto il mare', 'Tu: una panchina nuova'], musica: false }).gruppo]), 144))) fatte.set(chiave(k), u);
  return Object.fromEntries(tipi.map((k) => [k, fatte.get(chiave(k))!]));
}
export const anteprima = (pezzi: Pezzo[]): string => fotografa([['x', () => new Fucina().daPezzi(pezzi).fine()]], 480).x;
