import * as THREE from 'three';
import type { Anima, Pezzo, SuonoUso } from '../../mondo/modelli';
import { Fucina } from './fucina';

/** Le parti che si muovono di un oggetto disegnato: ognuna è un gruppo suo, che gira intorno al proprio perno. */
export type Parte = { o: THREE.Group; a: Anima; base: THREE.Vector3; /** A che punto è: 0 ferma, 1 arrivata. */ k: number; giro: number };
export type Moto = { parti: Parte[]; /** L'ultimo uso già visto, e quando è cominciato qui. */ visto?: number; da: number; quale: string };
const centro = (l: Pezzo[]): [number, number, number] => { const b = new THREE.Box3(); for (const p of l) { const r = Math.max(...p.d) / 2, y = p.f === 'cubo' ? p.d[1] / 2 : p.f === 'cilindro' ? p.d[2] / 2 : p.f === 'cono' ? p.d[1] / 2 : 0; b.expandByPoint(new THREE.Vector3(p.p[0] - r, p.p[1] + y - r, p.p[2] - r)); b.expandByPoint(new THREE.Vector3(p.p[0] + r, p.p[1] + y + r, p.p[2] + r)); } const c = b.getCenter(new THREE.Vector3()); return [c.x, c.y, c.z]; };
export function monta(pezzi: Pezzo[], anima: Anima[], acceso: boolean): { fermi: Pezzo[]; moto: Moto | undefined; gruppi: THREE.Group[] } {
  const mosse = new Set(anima.map((a) => a.n)), fermi = pezzi.filter((p) => !p.n || !mosse.has(p.n)), parti: Parte[] = [], gruppi: THREE.Group[] = [];
  for (const n of mosse) {
    const suoi = pezzi.filter((p) => p.n === n); if (!suoi.length) continue; const sue = anima.filter((a) => a.n === n);
    // Più movimenti sulla stessa parte: un gruppo dentro l'altro, così si sommano.
    let dentro: THREE.Object3D | null = null, fuori: THREE.Group | null = null; const perno = sue.find((a) => a.perno)?.perno ?? centro(suoi);
    const corpo = new Fucina().daPezzi(suoi.map((p) => ({ ...p, p: [p.p[0] - perno[0], p.p[1] - perno[1], p.p[2] - perno[2]] as Pezzo['p'] })), acceso).fine(); dentro = corpo;
    for (const a of sue) { const g = new THREE.Group(); g.add(dentro!); dentro = g; fuori = g; parti.push({ o: g, a, base: new THREE.Vector3(), k: 0, giro: 0 }); }
    if (fuori) { fuori.position.set(...perno); parti.at(-1)!.base.set(...perno); gruppi.push(fuori); }
  }
  return { fermi, gruppi, moto: parti.length ? { parti, da: -1e9, quale: '' } : undefined };
}
const dolce = (x: number) => x * x * (3 - 2 * x);
/** Un fotogramma. `t` in secondi. */
export function muovi(m: Moto, cosa: { active?: boolean; uso?: { id: string; t: number } }, t: number, dt: number): void {
  const u = cosa.uso; if (m.visto === undefined) m.visto = u?.t ?? 0; else if (u && u.t !== m.visto) { m.visto = u.t; m.da = t; m.quale = u.id; }
  const acceso = cosa.active !== false;
  for (const p of m.parti) {
    if (p.a.fa === 'passa') { const q = t - m.da - (p.a.dopo ?? 0), su = (p.a.quando === 'uso' || p.a.quando === m.quale) && q >= 0 && q < p.a.ogni + (p.a.tieni ?? 0); p.o.position.copy(p.base); if (su) p.o.position[p.a.asse ?? 'x'] += p.a.quanto * Math.min(1, q / p.a.ogni); continue; }
    const { a, o } = p, asse = a.asse ?? 'y', rad = (a.quanto * Math.PI) / 180, resta = a.fa === 'apre' || a.fa === 'sposta', passato = t - m.da, usata = a.quando === 'uso' || (a.quando !== 'sempre' && a.quando !== 'acceso' && a.quando === m.quale);
    // Quanto è viva adesso: sempre, finché è acceso, oppure per il tempo di un uso.
    const viva = a.quando === 'sempre' || (a.quando === 'acceso' ? acceso : usata && passato < (resta ? a.ogni * 2 : Math.max(a.ogni, 1.2)));
    p.k = THREE.MathUtils.clamp(p.k + (viva ? 1 : -1) * dt / (resta ? a.ogni : 0.35), 0, 1); const k = dolce(p.k); if (!k && !p.giro && p.o.userData.fermo) continue; o.userData.fermo = !k;
    const onda = Math.sin((t * Math.PI * 2) / a.ogni), b = p.base; let mossa = 0, angolo = 0, scala = 1;
    if (a.fa === 'gira') { p.giro += (rad / a.ogni) * dt * k; if (a.quando !== 'sempre' && !k) p.giro = 0; angolo = p.giro; } else if (a.fa === 'oscilla') angolo = onda * rad * k; else if (a.fa === 'apre') angolo = rad * k; else if (a.fa === 'sale') mossa = (0.5 + onda / 2) * a.quanto * k; else if (a.fa === 'sposta') mossa = a.quanto * k; else if (a.fa === 'pulsa') scala = 1 + onda * a.quanto * k; else if (a.fa === 'lampeggia') o.visible = !k || (t % a.ogni) < a.ogni / 2;
    o.rotation.set(0, 0, 0); o.rotation[asse] = angolo; o.position.copy(b); o.position[asse] += mossa; o.scale.setScalar(Math.max(0.05, scala));
  }
}
let audio: AudioContext | null = null;
/** Un suono breve, solo perché l'hai premuto tu. */
export function suona(s: SuonoUso): void {
  try {
    audio ??= new AudioContext(); const c = audio, t = c.currentTime + 0.01; void c.resume();
    const nota = (f: number, da: number, dura: number, v = 0.16, tipo: OscillatorType = 'sine', fine = f) => { const o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t + da); o.frequency.exponentialRampToValueAtTime(fine, t + da + dura); g.gain.setValueAtTime(0.0001, t + da); g.gain.exponentialRampToValueAtTime(v, t + da + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + da + dura); o.connect(g).connect(c.destination); o.start(t + da); o.stop(t + da + dura + 0.05); };
    if (s === 'campana') { nota(880, 0, 1.4); nota(1760, 0, 0.9, 0.07); nota(2637, 0, 0.5, 0.04); } else if (s === 'click') nota(1400, 0, 0.05, 0.12, 'square', 500); else if (s === 'pop') nota(320, 0, 0.12, 0.2, 'sine', 900);
    else if (s === 'magia') [659, 784, 988, 1319].forEach((f, i) => nota(f, i * 0.07, 0.5, 0.09)); else if (s === 'tamburo') nota(170, 0, 0.28, 0.35, 'sine', 48); else if (s === 'motore') { nota(70, 0, 0.9, 0.1, 'sawtooth', 130); nota(140, 0, 0.9, 0.04, 'square', 260); } else if (s === 'successo') { nota(523, 0, 0.16, 0.12); nota(659, 0.12, 0.16, 0.12); nota(784, 0.24, 0.4, 0.12); } else { nota(330, 0, 0.18, 0.12, 'triangle'); nota(220, 0.16, 0.35, 0.12, 'triangle'); }
  } catch { /* niente audio: pazienza */ }
}
