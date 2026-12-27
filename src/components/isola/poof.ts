import * as THREE from 'three';

/** Lo sbuffo di quando qualcosa compare o sparisce: nuvolette che si aprono e qualche scintilla di colore. */
const PALLA = new THREE.IcosahedronGeometry(1, 2), STELLA = new THREE.OctahedronGeometry(1, 0); PALLA.userData.condiviso = STELLA.userData.condiviso = true;
const DURA = 1.25, TINTE = ['#ffd24a', '#ff9ac2', '#8fd0ff', '#a6e88a', '#ffffff'];
type Pezzo = { o: THREE.Mesh; d: THREE.Vector3; r: number; stella: boolean };
type Sbuffo = { gruppo: THREE.Group; pezzi: Pezzo[]; nuvola: THREE.MeshStandardMaterial; eta: number };
export class Poof {
  /** Preparati all'inizio e riusati: crearli sul momento farebbe scattare l'immagine proprio mentre la si guarda. */
  private tutti: Sbuffo[];
  constructor(scena: THREE.Scene) {
    this.tutti = Array.from({ length: 8 }, () => {
      const gruppo = new THREE.Group(), nuvola = new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 1, transparent: true, emissive: '#fff4e4', emissiveIntensity: 0.35, depthWrite: false }), pezzi: Pezzo[] = [];
      for (let i = 0; i < 25; i++) { const stella = i >= 16, o = new THREE.Mesh(stella ? STELLA : PALLA, stella ? new THREE.MeshBasicMaterial({ color: TINTE[i % TINTE.length], transparent: true }) : nuvola); gruppo.add(o); pezzi.push({ o, d: new THREE.Vector3(), r: 0, stella }); }
      gruppo.visible = false; scena.add(gruppo); return { gruppo, pezzi, nuvola, eta: DURA };
    });
  }
  /** `largo` è quanto occupa in metri: uno sgabello fa una nuvoletta, una stanza un nuvolone. */
  fai(x: number, z: number, largo = 0.5) {
    const s = this.tutti.reduce((a, b) => (b.eta > a.eta ? b : a)); s.eta = 0; s.gruppo.position.set(x, 0, z); s.gruppo.visible = true;
    s.pezzi.forEach((p, i) => {
      const a = p.stella ? Math.random() * 6.2832 : (i / 16) * 6.2832 + Math.random() * 0.5, c = Math.cos(a), n = Math.sin(a);
      if (p.stella) { p.o.position.set(0, 0.3, 0); p.d.set(c * (0.6 + largo * 1.6), 1.8 + Math.random() * 1.4, n * (0.6 + largo * 1.6)); p.r = 0.075 + Math.random() * 0.05; } else { p.o.position.set(c * largo * 0.35, 0.12 + Math.random() * largo * 0.6, n * largo * 0.35); p.d.set(c * largo * 1.5, 0.5 + Math.random() * 0.9, n * largo * 1.5); p.r = Math.min(0.75, 0.2 + largo * 0.3) * (0.7 + Math.random() * 0.6); }
    });
  }
  passa(dt: number) {
    for (const s of this.tutti) {
      if (!s.gruppo.visible) continue;
      s.eta += dt; const k = Math.min(1, s.eta / DURA), frena = Math.exp(-s.eta * 3.2) * dt; s.nuvola.opacity = 0.95 * (1 - k) ** 1.4; if (k >= 1) { s.gruppo.visible = false; continue; }
      for (const p of s.pezzi) { p.o.position.addScaledVector(p.d, p.stella ? dt * (1 - k * 0.6) : frena * 3.2); if (p.stella) { p.d.y -= dt * 4.4; p.o.rotation.y += dt * 9; (p.o.material as THREE.MeshBasicMaterial).opacity = 1 - k * k; } p.o.scale.setScalar(p.r * (p.stella ? 1 - k * 0.5 : 0.35 + 1.15 * Math.sin(Math.min(1, k * 1.7) * 1.57) - k * 0.35)); }
    }
  }
}
/** Da niente a intero, con un piccolo rimbalzo. */
export const spunta = (t: number) => { const k = Math.min(1, t / 0.5) - 1; return t <= 0 ? 0.001 : 1 + 2.3 * k * k * k + 1.3 * k * k; };
