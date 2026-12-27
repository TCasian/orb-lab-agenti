import * as THREE from 'three';
import type { Umore } from '../../mondo/catalogo';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Fucina, OPACO } from './fucina';
import { conMateria } from './materia';
import { fondi, formaMano, salsicciotto, scolpisci, tingi, uovo } from './scultura';

/** Chi vive sull'isola: Orb e gli agenti, l'Architetto, il gatto. Le facce si disegnano su una tela e cambiano con l'umore. */
export type Posa = { t: number; dt: number; muove: number; umore?: Umore; parla?: boolean; dorme?: boolean; lavora?: boolean; legge?: boolean };
export type Corpo = { gruppo: THREE.Group; alto: number; anima: (p: Posa) => void };

function occhi(c: CanvasRenderingContext2D, umore: Umore, colore: string, chiusi: boolean, bocca: number, dorme: boolean) {
  c.clearRect(0, 0, 256, 160);
  c.fillStyle = '#0e1220'; c.beginPath(); c.roundRect(10, 12, 236, 136, 62); c.fill();
  const g = c.createLinearGradient(0, 12, 0, 90); g.addColorStop(0, 'rgba(150,190,255,.26)'); g.addColorStop(1, 'rgba(150,190,255,0)'); c.fillStyle = g; c.beginPath(); c.roundRect(22, 18, 212, 58, 40); c.fill();
  c.strokeStyle = c.fillStyle = colore; c.lineCap = 'round'; c.lineWidth = 11; c.shadowColor = colore; c.shadowBlur = 16;
  for (const l of [-1, 1]) {
    const x = 128 + l * 47, y = 72; c.beginPath();
    if (dorme || chiusi) { c.arc(x, y - 6, 17, 0.35, Math.PI - 0.35); c.stroke(); }
    else if (umore === 'happy') { c.arc(x, y + 10, 18, Math.PI + 0.25, -0.25); c.stroke(); }
    else if (umore === 'angry') { c.moveTo(x - l * 20, y + 8); c.lineTo(x + l * 18, y - 14); c.stroke(); c.beginPath(); c.arc(x, y + 14, 9, 0, 7); c.fill(); }
    else if (umore === 'perplexed' || umore === 'question') { c.ellipse(x, y, 11, l < 0 ? 17 : 10, 0, 0, 7); c.fill(); }
    else if (umore === 'calm') { c.ellipse(x, y + 2, 12, 12, 0, 0, 7); c.fill(); }
    else { c.ellipse(x, y, umore === 'alert' ? 15 : 12, umore === 'energetic' || umore === 'alert' ? 21 : 17, 0, 0, 7); c.fill(); }
  }
  c.lineWidth = 7; c.beginPath();
  if (dorme) c.ellipse(128, 116, 6, 5 + bocca * 3, 0, 0, 7); else if (bocca > 0.05) c.ellipse(128, 112, 13, 3 + bocca * 13, 0, 0, 7); else if (umore === 'angry' || umore === 'perplexed') { c.moveTo(116, 116); c.lineTo(140, 112); } else c.arc(128, 104, 13, 0.3, Math.PI - 0.3);
  if (dorme || bocca > 0.05) c.fill(); else c.stroke(); c.shadowBlur = 0;
}

/** Come si tiene la mano: giù lungo il fianco, piatta sul tavolo o sul libro, alzata a salutare. Le dita sono -y, il pollice +z. */
const posa = (x: number[], y: number[], z: number[]) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
const POSE = [-1, 1].map((l) => ({ riposo: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, l * 0.32)), tavolo: posa([0, l, 0], [0, 0, -1], [-l, 0, 0]), saluto: posa([0, 0, -l], [0, -1, 0], [-l, 0, 0]), /* il libro si regge da sotto, col pollice sul bordo della pagina */ libro: posa([0, l, 0], [0, 0, -1], [-l, 0, 0]).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.72, 0, l * 0.55))) }));
const ASSE_Z = new THREE.Vector3(0, 0, 1), ASSE_X = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion(), _g = new THREE.Quaternion();

export function orbo(colore: string, orb: boolean): Corpo {
  const gruppo = new THREE.Group(), dentro = new THREE.Group(); gruppo.add(dentro);
  const ico = new THREE.IcosahedronGeometry(0.46, 22); ico.deleteAttribute('uv'); ico.deleteAttribute('normal');
  // I vertici in comune vanno uniti, altrimenti ogni triangolo prende la luce per conto suo e si vedono gli spigoli.
  const geo = mergeVertices(ico, 1e-5), p = geo.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  const base = new THREE.Color(colore), chiaro = new THREE.Color('#ffffff'), k = new THREE.Color();
  // Un po' nuvola: tante gobbe tonde, ma liscio davanti dove sta il visore.
  const gobbe = Array.from({ length: 15 }, (_, i) => { const y = 1 - (i / 14) * 2, r = Math.sqrt(1 - y * y), a = i * 2.4; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let s = 0; for (const g of gobbe) s = Math.max(s, Math.pow(Math.max(0, v.dot(g)), 7));
    const fronte = THREE.MathUtils.smoothstep(v.z, 0.35, 0.85), r = 0.42 + s * 0.055 * (1 - fronte); p.setXYZ(i, v.x * r, v.y * r * 0.96, v.z * r);
    k.copy(base).lerp(chiaro, orb ? THREE.MathUtils.clamp(0.66 + v.y * 0.62 + v.x * 0.12, 0, 1) : THREE.MathUtils.clamp(0.06 + v.y * 0.34, 0, 0.45)); col.set([k.r, k.g, k.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const pelle = conMateria(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: orb ? 0.6 : 0.15, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff'), iridescence: orb ? 0.35 : 0.12, emissive: base, emissiveIntensity: orb ? 0.14 : 0.1 }), 'feltro');
  const corpo = new THREE.Mesh(geo, pelle); corpo.castShadow = true; dentro.add(corpo);
  const tela = document.createElement('canvas'); tela.width = 256; tela.height = 160; const cx = tela.getContext('2d')!; const tex = new THREE.CanvasTexture(tela); tex.colorSpace = THREE.SRGBColorSpace;
  const viso = new THREE.Mesh(new THREE.SphereGeometry(0.446, 28, 18, Math.PI / 2 - 0.74, 1.48, Math.PI / 2 - 0.5, 0.92), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); dentro.add(viso);
  const luceOcchi = orb ? '#7df3ff' : `#${base.clone().lerp(chiaro, 0.45).getHexString()}`;
  const guanto = conMateria(new THREE.MeshPhysicalMaterial({ color: base.clone().lerp(chiaro, orb ? 0.82 : 0.3), roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.4, emissive: base, emissiveIntensity: orb ? 0.14 : 0.08 }), 'feltro');
  const mano = (l: number) => { const g = new THREE.Mesh(formaMano(), guanto); g.castShadow = true; g.scale.setScalar(1.18); g.position.set(l * 0.53, -0.14, 0.08); g.quaternion.copy(POSE[l > 0 ? 1 : 0].riposo); dentro.add(g); return g; };
  const [sx, dx] = [mano(-1), mano(1)];
  // Aperto verso chi legge: la costola in basso, le pagine che salgono ai lati, le righe dritte dal suo punto di vista.
  const libro = (() => {
    const f = new Fucina(), A = 0.2;
    for (const l of [-1, 1]) {
      const o = { rz: l * A, r: 0.008 }; f.cubo(0.25, 0.018, 0.34, l * 0.122, 0.006, 0, '#d9483b', o).cubo(0.228, 0.03, 0.305, l * 0.118, 0.026, 0, '#fff6e2', { ...o, di: 'liscio' });
      f.cubo(l < 0 ? 0.13 : 0.09, 0.003, 0.02, l * 0.112, 0.0575, 0.115, l < 0 ? '#d9483b' : '#4f8fc0', { rz: l * A, r: 0, di: 'liscio' });
      for (let i = 0; i < 6; i++) f.cubo(0.16 - (i % 3 === 2 ? 0.05 : 0), 0.002, 0.009, l * 0.118 + (i % 3 === 2 ? 0.025 : 0), 0.0575, 0.075 - i * 0.034, '#8b8073', { rz: l * A, r: 0, di: 'liscio' });
    }
    f.cubo(0.03, 0.02, 0.34, 0, -0.004, 0, '#a8352b', { r: 0.006 });
    const g = f.fine(); g.position.set(0, -0.24, 0.6); g.rotation.x = -0.72; dentro.add(g); return g;
  })();
  const alone = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.44, 32), new THREE.MeshBasicMaterial({ color: base, transparent: true, opacity: 0.32, depthWrite: false })); alone.rotation.x = -Math.PI / 2; alone.position.y = 0.035; gruppo.add(alone);
  let faccia = '', prossimo = 2 + Math.random() * 3, inclina = 0;
  return { gruppo, alto: 1.28, anima: ({ t, dt, muove, umore = 'curious', parla, dorme, lavora, legge }) => {
    prossimo -= dt; if (prossimo < -0.13) prossimo = 2 + Math.random() * 4;
    const chiusi = prossimo < 0, bocca = parla ? Math.round(Math.abs(Math.sin(t * 13) * Math.sin(t * 5.3)) * 4) / 4 : dorme ? Math.round((Math.sin(t * 1.6) + 1)) / 2 : 0, f = `${umore}${chiusi}${bocca}${dorme}`;
    if (f !== faccia) { faccia = f; occhi(cx, umore, luceOcchi, chiusi, bocca, Boolean(dorme)); tex.needsUpdate = true; }
    const salto = Math.abs(Math.sin(t * 7.5)) * 0.13 * muove, respiro = Math.sin(t * (dorme ? 1.5 : 2.2)) * 0.024;
    dentro.position.y = (dorme ? 0.86 : 0.62) + salto + respiro; dentro.scale.set(1 - salto * 0.35, 1 + salto * 0.55 + (dorme ? respiro : 0), 1 - salto * 0.35);
    inclina = THREE.MathUtils.damp(inclina, dorme ? -1.25 : legge && muove < 0.2 ? 0.2 : muove * 0.16, 6, dt); dentro.rotation.x = inclina; dentro.rotation.z = Math.sin(t * 7.5) * 0.06 * muove + (dorme ? 0 : Math.sin(t * 0.9) * 0.03);
    const tiene = legge || lavora, k = 1 - Math.exp(-9 * dt);
    for (const [m, l] of [[sx, -1], [dx, 1]] as const) {
      const q = POSE[l > 0 ? 1 : 0], alza = Boolean(parla) && l > 0 && !tiene, bat = lavora && !legge ? Math.max(0, Math.sin(t * 17 + l * 1.4)) * 0.045 : 0;
      m.position.x = THREE.MathUtils.damp(m.position.x, l * (legge ? 0.29 : tiene ? 0.27 : alza ? 0.6 : 0.53), 8, dt); m.position.z = THREE.MathUtils.damp(m.position.z, legge ? 0.52 : tiene ? 0.47 : alza ? 0.16 : 0.08 + Math.sin(t * 7.5) * 0.17 * muove * l, 8, dt);
      m.position.y = THREE.MathUtils.damp(m.position.y, legge ? -0.27 : tiene ? -0.12 + bat : alza ? 0.14 : -0.14 + (muove ? 0 : Math.sin(t * 2.2 + l) * 0.012), 12, dt);
      _q.copy(legge ? q.libro : tiene ? q.tavolo : alza ? q.saluto : q.riposo); if (alza) _q.premultiply(_g.setFromAxisAngle(ASSE_Z, -0.12 + Math.sin(t * 6) * 0.32)); else if (muove && !tiene) _q.premultiply(_g.setFromAxisAngle(ASSE_X, -Math.sin(t * 7.5) * 0.7 * muove * l));
      m.quaternion.slerp(_q, k);
    }
    libro.visible = Boolean(legge) && muove < 0.2; (alone.material as THREE.MeshBasicMaterial).opacity = dorme ? 0 : 0.26 + Math.sin(t * 2.6) * 0.08;
  } };
}

/** L'Architetto: un piccolo esploratore con cappello e zaino. */
/** Una persona. In visita ha la maglia del suo colore, così in due non ci si confonde. */
export function esploratore(maglia = '#f0a24a'): Corpo {
  const gruppo = new THREE.Group(), corpo = new THREE.Group(); gruppo.add(corpo);
  const f = new Fucina();
  f.cil(0.15, 0.21, 0.42, 0, 0.3, 0, maglia, { sopra: maglia === '#f0a24a' ? '#f6b765' : maglia, di: 'stoffa' }).cubo(0.36, 0.05, 0.3, 0, 0.36, 0, '#6f4a30').sfera(0.2, 0, 0.88, 0, '#ffd9b5').cubo(0.26, 0.3, 0.15, 0, 0.4, -0.2, '#5f9f8a', { r: 0.06, di: 'stoffa' }).cubo(0.28, 0.08, 0.1, 0, 0.72, -0.19, '#d9614f', { r: 0.04 }).cil(0.13, 0.15, 0.09, 0, 0.69, 0, '#d9614f', { di: 'stoffa' });
  f.cil(0.3, 0.32, 0.035, 0, 0.98, 0, '#c99a5f', { lati: 24, di: 'paglia' }).cil(0.15, 0.19, 0.16, 0, 1.01, 0, '#d8ab70', { di: 'paglia' }).cil(0.192, 0.196, 0.04, 0, 1.015, 0, '#6f4a30').sfera(0.024, -0.075, 0.89, 0.182, '#2b2430').sfera(0.024, 0.075, 0.89, 0.182, '#2b2430').sfera(0.03, -0.125, 0.835, 0.15, '#f7a690').sfera(0.03, 0.125, 0.835, 0.15, '#f7a690').cubo(0.07, 0.014, 0.01, 0, 0.82, 0.192, '#b5604c');
  corpo.add(f.fine());
  const arto = (x: number, y: number, col: string, fine: string, l: number, g = 0.055) => { const o = new THREE.Group(), q = new Fucina(); q.cil(g, g, l, 0, -l, 0, col, { lati: 9, di: 'stoffa' }).sfera(g * 1.25, 0, -l, g * 0.3, fine); o.add(q.fine()); o.position.set(x, y, 0); corpo.add(o); return o; };
  const ls = arto(-0.09, 0.34, '#4a5a8a', '#5a3c28', 0.25, 0.065), ld = arto(0.09, 0.34, '#4a5a8a', '#5a3c28', 0.25, 0.065), bs = arto(-0.21, 0.66, '#f0a24a', '#ffd9b5', 0.24), bd = arto(0.21, 0.66, '#f0a24a', '#ffd9b5', 0.24);
  let passo = 0;
  return { gruppo, alto: 1.42, anima: ({ t, dt, muove }) => { passo += dt * 11 * muove; const s = Math.sin(passo) * 0.8 * Math.min(1, muove); ls.rotation.x = s; ld.rotation.x = -s; bs.rotation.x = -s * 0.8; bd.rotation.x = s * 0.8; bs.rotation.z = -0.14; bd.rotation.z = 0.14; corpo.position.y = Math.abs(Math.cos(passo)) * 0.05 * muove + Math.sin(t * 2) * 0.006; corpo.rotation.x = 0.06 * muove; } };
}

/** Il mantello: rosso tigrato, con petto, pancia, muso e calzini chiari. Le strisce sono colore, non pezzi appoggiati. */
const ROSSO = new THREE.Color('#e8974c'), SCURO = new THREE.Color('#b4602a'), PANNA = new THREE.Color('#fff0da'), ROSA = new THREE.Color('#e9a39a'), passa = THREE.MathUtils.smoothstep;
const riga = (v: number, giro = 0.35) => passa(Math.sin(v), giro, giro + 0.4);
export function gatto(): Corpo {
  const gruppo = new THREE.Group(), corpo = new THREE.Group(), testa = new THREE.Group(); gruppo.add(corpo); corpo.add(testa);
  const pezzo = (g: THREE.BufferGeometry, dove: THREE.Object3D) => { const m = new THREE.Mesh(g, OPACO); m.castShadow = m.receiveShadow = true; dove.add(m); return m; };
  const tronco = [salsicciotto([0, 0.215, 0.12], [0, 0.21, -0.13], 0.092, 0.102), salsicciotto([0, 0.24, 0.12], [0, 0.325, 0.18], 0.07, 0.062), ...[-1, 1].flatMap((l) => [uovo([l * 0.052, 0.165, 0.12], [0.045, 0.062, 0.055]), uovo([l * 0.06, 0.17, -0.125], [0.05, 0.07, 0.07])])];
  pezzo(scolpisci((x, y, z) => tronco.reduce((d, q) => fondi(d, q(x, y, z), 0.05), 9), [0, 0.215, 0], [0.24, 0.24, 0.36], 26, (x, y, z, k) => {
    k.copy(ROSSO).lerp(SCURO, Math.max(riga(z * 88 + Math.abs(x) * 16 + Math.sin(y * 40) * 0.5) * passa(y, 0.16, 0.24), passa(y, 0.29, 0.31) * passa(-Math.abs(x), -0.022, -0.008) * passa(-z, -0.1, -0.04)) * 0.85);
    k.lerp(PANNA, Math.max(passa(-y, -0.155, -0.125), passa(z, 0.17, 0.215) * passa(-y, -0.3, -0.24)));
  }, 'pelo'), corpo);
  const muso = [uovo([0, 0, 0], [0.108, 0.095, 0.1]), ...[-1, 1].map((l) => uovo([l * 0.05, -0.034, 0.05], [0.05, 0.043, 0.046])), ...[-1, 1].map((l) => uovo([l * 0.017, -0.034, 0.098], [0.026, 0.021, 0.022])), uovo([0, -0.012, 0.088], [0.022, 0.03, 0.026])];
  testa.position.set(0, 0.362, 0.195);
  pezzo(scolpisci((x, y, z) => muso.reduce((d, q) => fondi(d, q(x, y, z), 0.022), 9), [0, 0, 0], [0.17, 0.16, 0.18], 24, (x, y, z, k) => {
    k.copy(ROSSO).lerp(SCURO, Math.max(riga(Math.cos(x * 108) * 1.5, 0.55) * passa(y, 0.045, 0.062) * passa(-Math.abs(x), -0.075, -0.06), riga(y * 170 + z * 30, 0.45) * passa(Math.abs(x), 0.078, 0.092) * passa(-y, -0.03, 0)) * 0.8);
    k.lerp(PANNA, Math.max(passa(z, 0.082, 0.096) * passa(-y, 0.002, 0.014), passa(-y, 0.05, 0.07) * passa(z, -0.02, 0.03), passa(z, 0.07, 0.09) * passa(-Math.abs(x), -0.013, -0.006) * passa(-y, -0.045, -0.015)));
  }, 'pelo'), testa);
  for (const l of [-1, 1]) {
    const orecchio = salsicciotto([l * 0.058, 0.066, 0], [l * 0.083, 0.146, 0], 0.036, 0.006);
    pezzo(scolpisci((x, y, z) => orecchio(x, y, (z + 0.008) * 1.9) / 1.9, [l * 0.066, 0.092, -0.008], [0.07, 0.08, 0.05], 12, (x, y, z, k) => { const dx = Math.abs(x - l * (0.058 + (y - 0.066) * 0.31)); k.copy(ROSSO).lerp(ROSA, passa(z, 0, 0.006) * passa(-dx, -0.021 + (y - 0.066) * 0.2, -0.012 + (y - 0.066) * 0.2)); }, 'pelo'), testa);
  }
  const f = new Fucina(), aperti = new THREE.Group(), chiusi = new THREE.Group(), o = new Fucina(), c = new Fucina();
  f.sfera(0.0105, 0, -0.012, 0.114, '#d9727a', { sx: 1.25, sy: 0.8, sz: 0.7, lucido: true });
  for (const l of [-1, 1]) {
    o.sfera(0.023, l * 0.043, 0.018, 0.081, '#93b84a', { sz: 0.55, ry: l * 0.38, lucido: true }).sfera(0.0165, l * 0.0445, 0.018, 0.0885, '#17131a', { sx: 0.72, sz: 0.4, ry: l * 0.38, lucido: true }).sfera(0.005, l * 0.0445 - 0.006, 0.026, 0.0955, '#ffffff', { luce: true });
    c.anello(0.018, 0.0028, l * 0.043, 0.02, 0.092, '#4a2c1c', { arco: Math.PI, rz: Math.PI, ry: l * 0.38 });
    for (const a of [-0.2, 0.02, 0.24]) f.cil(0.0004, 0.0011, 0.085, l * 0.076, -0.0745 - a * 0.045, 0.096, '#fffaf0', { lati: 4, rz: -l * (Math.PI / 2 + a), rx: 0 });
  }
  aperti.add(o.fine()); chiusi.add(c.fine()); testa.add(f.fine(), aperti, chiusi);
  const gamba = salsicciotto([0, 0, 0], [0, -0.125, 0], 0.037, 0.026), piede = uovo([0, -0.139, 0.014], [0.033, 0.021, 0.042]), forma = scolpisci((x, y, z) => fondi(gamba(x, y, z), piede(x, y, z), 0.02), [0, -0.07, 0.004], [0.08, 0.13, 0.09], 12, (_x, y, z, k) => k.copy(ROSSO).lerp(SCURO, riga(y * 150 + z * 10, 0.5) * 0.7).lerp(PANNA, passa(-y, 0.095, 0.11)), 'pelo');
  const zampe = [[-0.052, 0.125], [0.052, 0.125], [-0.056, -0.135], [0.056, -0.135]].map(([x, z]) => { const g = new THREE.Group(); pezzo(forma, g); g.position.set(x, 0.16, z); corpo.add(g); return g; });
  const coda = new THREE.Group(), curva = new THREE.CatmullRomCurve3([[0, 0, 0.03], [0, 0.02, -0.05], [0, 0.09, -0.12], [0, 0.19, -0.13], [0, 0.265, -0.085], [0, 0.29, -0.03]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const manto = (_x: number, y: number, z: number, k: THREE.Color) => k.copy(ROSSO).lerp(SCURO, riga((y - z) * 95, 0.2) * 0.85).lerp(PANNA, passa(y, 0.25, 0.272));
  pezzo(tingi(new THREE.TubeGeometry(curva, 48, 0.024, 14), manto, 'pelo'), coda); { const punta = new THREE.SphereGeometry(0.024, 16, 12); punta.translate(0, 0.29, -0.03); pezzo(tingi(punta, manto, 'pelo'), coda); }
  coda.position.set(0, 0.245, -0.2); corpo.add(coda);
  let passo = 0, sonno = 0, batte = 3;
  return { gruppo, alto: 0.55, anima: ({ t, dt, muove, dorme }) => {
    passo += dt * 13 * muove; sonno = THREE.MathUtils.damp(sonno, dorme ? 1 : 0, 4, dt); batte -= dt; if (batte < -0.12) batte = 2.5 + Math.random() * 4;
    zampe.forEach((z, i) => { const s = i < 2 ? -1 : 1; z.rotation.x = Math.sin(passo + (i % 3 ? 0 : Math.PI)) * 0.7 * Math.min(1, muove) * (1 - sonno) + s * 1.35 * sonno; });
    coda.rotation.set(-1.5 * sonno, 0.5 * sonno, Math.sin(t * (dorme ? 0.6 : 2.2)) * 0.3 * (1 - sonno * 0.7));
    testa.position.y = 0.362 - 0.075 * sonno; testa.rotation.set(0.35 * sonno, muove ? 0 : Math.sin(t * 0.7) * 0.22 * (1 - sonno), 0.18 * sonno);
    aperti.visible = !dorme && batte > 0; chiusi.visible = !aperti.visible; corpo.position.y = -0.085 * sonno; corpo.scale.y = 1 + Math.sin(t * 1.8) * 0.02 * sonno;
  } };
}
