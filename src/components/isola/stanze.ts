import * as THREE from 'three';
import { LUOGHI, type LuogoTipo } from '../../mondo/catalogo';
import { muriDi, vivace } from '../../mondo/modelli';
import { LATO, porta, type Stanza } from '../../mondo/regole';
import { caso, Fucina } from './fucina';
import { BUIO, type Materia } from './materia';

/** Muri e pavimenti. Le stanze sono aperte in alto come una casa di bambole. I muri sono alti; quelli che coprirebbero la vista si abbassano da soli. */
export const M = 0.015;
export const PASSO = LATO * M;
const META = PASSO / 2, PIENO = 2.5, TAGLIO = 1.12, PORTA = 2.05, DAVANZALE = 0.72, SOPRA = 1.8, SPESSO = 0.14, VARCO = 1.5;
/** All'aperto, ma con un pavimento posato sopra l'erba. */
export const posata = (s: Stanza) => Boolean(s.pavimento?.c) && s.pavimento.m !== 'erba';
export const all_aperto = (s: Stanza) => Boolean(LUOGHI[s.luogo as LuogoTipo]?.fuori);

export const TINTE: Record<string, { muro: string; bordo: string; terra: string; tappeto: string; piastra?: string }> = {
  classic: { muro: '#7f9bd0', bordo: '#f6ecd8', terra: '#c08d5f', tappeto: '#4f6fae' }, sunrise: { muro: '#d98f6c', bordo: '#f6ecd8', terra: '#94623f', tappeto: '#a8433f' },
  obsidian: { muro: '#8fa9b5', bordo: '#eef3f5', terra: '#b9c6cb', piastra: '#e6edef', tappeto: '#e0a94a' }, ivory: { muro: '#f1dfba', bordo: '#ffffff', terra: '#e9d3ac', piastra: '#c9785a', tappeto: '#7fb0a0' },
  amethyst: { muro: '#a08fd0', bordo: '#f3ecff', terra: '#8a6f9f', tappeto: '#5a4a94' }, emerald: { muro: '#86bd98', bordo: '#f6ecd8', terra: '#b08a5e', tappeto: '#3f8a68' },
};

const PIASTRELLE = new Set(['obsidian', 'ivory']);
/** Ogni stanza nasce con una texture sua ai muri; chi vuole la cambia. */
const MURI: Record<string, Materia> = { classic: 'carta', sunrise: 'intonaco', obsidian: 'mattoni', ivory: 'intonaco', amethyst: 'carta', emerald: 'assi' };
/** Le finiture della stanza, con il pavimento e i muri che qualcuno ha rifatto. */
export const tinteDi = (s: Stanza) => {
  const t = TINTE[s.theme] ?? TINTE.classic, m = muriDi(s);
  return { ...t, tappeto: vivace(t.tappeto), muro: vivace(m.c ?? t.muro, m.m, true), parete: (m.m === 'legno' ? 'assi' : m.m ?? MURI[s.theme] ?? 'intonaco') as Materia, ...(s.pavimento?.c ? { terra: vivace(String(s.pavimento.c), s.pavimento.m, true), piastra: undefined } : {}) };
};
/** Un vetro vero: si vede da tutte e due le parti, e la sera si accende. */
const VETRO = new THREE.MeshStandardMaterial({ color: '#cfeaf5', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, emissive: '#ffb765', emissiveIntensity: 0, depthWrite: false }); VETRO.userData.condiviso = true;
const POSA = new Set(['mattoni', 'pietra', 'tappeto', 'erba', 'sabbia', 'terriccio']);
/** La parte di un muro sopra il taglio. Sale e scende da sola: `nx, nz` è da che parte sta il fuori, zero se il muro divide due stanze. */
export type Parete = { alto: THREE.Group; cima: THREE.Group; nx: number; nz: number; x: number; z: number; k: number };
/** In prima persona tutto è alto e tutto si tocca. Dall'alto la parte sopra non deve fermare i clic su ciò che le sta dietro. */
export const OCCHI = { value: false };
/** Alza i muri che stanno dietro alla stanza e abbassa quelli che la coprirebbero. Più si guarda da sopra, più ne restano in piedi. */
export function regolaPareti(g: THREE.Group, camera: THREE.Vector3, /** Quanto si guarda in giù, in radianti. */ alta: number, dt: number) {
  const l = g.userData.pareti as Parete[] | undefined; if (!l) return; if (g.userData.tetto) (g.userData.tetto as THREE.Group).visible = OCCHI.value;
  for (const p of l) {
    const dx = camera.x - g.position.x - p.x, dz = camera.z - g.position.z - p.z, davanti = p.nx || p.nz ? p.nx * dx + p.nz * dz > 0 : null;
    // Un muro di fondo non copre niente. Uno davanti copre la stanza, uno in mezzo quella dietro: contano solo se si guarda di taglio.
    const su = OCCHI.value || davanti === false || alta > (davanti ? 1.1 : 0.98), k = THREE.MathUtils.damp(p.k, su ? 1 : 0, 9, dt); p.k = Math.abs(k - (su ? 1 : 0)) < 0.004 ? (su ? 1 : 0) : k;
    p.alto.visible = p.k > 0.02; p.alto.scale.y = Math.max(0.001, p.k); p.cima.visible = p.k < 0.5;
  }
}
export function guscio(s: Stanza, tutte: Stanza[], /** Ha una porta che dà sul terreno. */ uscita = false): THREE.Group {
  const f = new Fucina(), fuori = all_aperto(s), t = tinteDi(s), r = caso(s.id), posa = s.pavimento?.m as string | undefined;
  const vicina = (dx: number, dz: number) => tutte.find((x) => x.gridX === s.gridX + dx && x.gridZ === s.gridZ + dz);
  const c = new THREE.Color(), H = PIENO, vetri: THREE.Mesh[] = [], pareti: Parete[] = [], insieme = new THREE.Group();
  const tono = (hex: string, k: number) => `#${c.set(hex).multiplyScalar(k).getHexString()}`;

  if (!fuori) {
    f.cubo(PASSO, 0.24, PASSO, 0, -0.25, 0, tono(t.terra, 0.62), { r: 0.01 });
    if (posa && POSA.has(posa)) f.cubo(PASSO, 0.03, PASSO, 0, -0.03, 0, t.terra, { r: 0.006, di: posa as Materia });
    else if (posa === 'ceramica' || (!posa && PIASTRELLE.has(s.theme))) {
      // Cucina e laboratorio hanno le piastrelle, le altre stanze le assi.
      const n = 8, w = PASSO / n; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) f.cubo(w - 0.018, 0.03, w - 0.018, -META + w * (i + 0.5), -0.03, -META + w * (k + 0.5), tono((i + k) % 2 ? t.terra : t.piastra ?? tono(t.terra, 0.82), 0.95 + r() * 0.09), { r: 0.006, di: 'ceramica' });
    } else {
      const n = 11, w = PASSO / n;
      for (let i = 0; i < n; i++) { let z = -META; while (z < META - 0.01) { const l = Math.min(META - z, 1.1 + r() * 1.5); f.cubo(w - 0.014, 0.03, l - 0.014, -META + w * (i + 0.5), -0.03, z + l / 2, tono(t.terra, 0.86 + r() * 0.26), { r: 0.006, di: 'legno' }); z += l; } }
    }
  } else {
    // Il prato è quello dell'isola, allo stesso livello dei pavimenti di casa: una lastra c'è solo se qualcuno ha posato altro.
    if (posata(s)) f.cubo(PASSO, 0.06, PASSO, 0, -0.06, 0, t.terra, { r: 0.008, di: (posa as Materia) || 'pietra' });
    // Sentieri verso i vicini.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!vicina(dx, dz)) continue; for (let i = 0; i < 6; i++) { const d = 0.42 + i * 0.44; f.cil(0.19 + r() * 0.05, 0.21, 0.03, dx * d + (r() - 0.5) * 0.14, -0.012, dz * d + (r() - 0.5) * 0.14, i % 2 ? '#d9cbb0' : '#cbbb9d', { lati: 9, di: 'pietra' }); } }
  }
  for (const [dir, dx, dz] of [['north', 0, -1], ['west', -1, 0], ['south', 0, 1], ['east', 1, 0]] as const) {
    const v = vicina(dx, dz), oriz = dz !== 0, aperto = v ? porta(s, v) !== null : uscita && dir === 'south';
    if (v && (dir === 'south' || dir === 'east')) continue; // Il muro in comune lo disegna l'altra stanza.
    if (fuori && (!v || all_aperto(v))) { if (!v && dir === 'south') { stecca(-META, -0.9); stecca(0.9, META); } else if (!v || !aperto) stecca(-META, META); continue; }

    // Di qua la finitura di questa stanza, di là quella dell'altra. Se una delle due è all'aperto vale quella di casa.
    const su = new Fucina(), cima = new Fucina(), pezzi: THREE.Mesh[] = [], casa = fuori ? v! : s, mia = tinteDi(casa), sua = v && !all_aperto(v) && !fuori ? tinteDi(v) : mia, esterno = !v || fuori || all_aperto(v);
    /** Un pezzo di muro da `da` ad `a` lungo la parete, da y0 a y1. Ciò che sta sopra il taglio va nella parte che si alza e si abbassa. */
    const blocco = (da: number, a: number, y0: number, y1: number) => {
      if (a - da < 0.02) return; const m = (da + a) / 2, l = a - da;
      for (const [dove, da0, a1] of [[f, y0, Math.min(y1, TAGLIO)], [su, Math.max(y0, TAGLIO), Math.min(y1, H)]] as const) if (a1 - da0 > 0.02) for (const [k, q] of [[-1, mia], [1, sua]] as const) { const o = ((dx + dz) * k * SPESSO) / 4; dove.cubo(oriz ? l : SPESSO / 2, a1 - da0, oriz ? SPESSO / 2 : l, oriz ? m : dx * META + o, da0, oriz ? dz * META + o : m, q.muro, { r: 0.001, di: q.parete }); }
    };
    const asse = (da: number, a: number, y: number, h: number, sp: number) => { if (a - da > 0.02) for (const [dove, y0, y1] of [[f, y, Math.min(y + h, TAGLIO)], [su, Math.max(y, TAGLIO), Math.min(y + h, H + 0.05)]] as const) if (y1 - y0 > 0.012) dove.cubo(oriz ? a - da : sp, y1 - y0, oriz ? sp : a - da, oriz ? (da + a) / 2 : dx * META, y0, oriz ? dz * META : (da + a) / 2, mia.bordo, { r: 0.012, di: 'legno' }); };
    /** Il bordo che chiude il muro quando è abbassato. */
    const chiudi = (da: number, a: number) => { if (a - da > 0.02) cima.cubo(oriz ? a - da : SPESSO + 0.04, 0.05, oriz ? SPESSO + 0.04 : a - da, oriz ? (da + a) / 2 : dx * META, TAGLIO, oriz ? dz * META : (da + a) / 2, mia.bordo, { r: 0.012, di: 'legno' }); };
    // Le aperture: la porta al centro se c'è un vicino, le finestre solo sui muri che danno fuori.
    const n = esterno ? Math.max(0, Math.min(3, Number(casa.finestre ?? (oriz ? 1 : 2)))) : 0, posti = aperto ? [[], [1.72], [-1.72, 1.72], [-1.72, 1.72]][n] : [[], [0], [-1.25, 1.25], [-1.7, 0, 1.7]][n], L = aperto ? 0.95 : 1.15;
    const buchi = [...posti.map((x) => ({ da: x - L / 2, a: x + L / 2, y0: DAVANZALE, y1: SOPRA, porta: false })), ...(aperto ? [{ da: -VARCO / 2, a: VARCO / 2, y0: 0, y1: PORTA, porta: true }] : [])].sort((x, y) => x.da - y.da);
    // Negli angoli un muro solo arriva fino in fondo: due sovrapposti sfarfallano.
    const prima = oriz && tutte.some((x) => x.gridX === casa.gridX - 1 && x.gridZ === casa.gridZ && !all_aperto(x));
    let qui = -META + (oriz ? (prima ? SPESSO / 2 : -SPESSO / 2) : 0); const fine = META + (oriz ? SPESSO / 2 : 0);
    for (const b of buchi) {
      blocco(qui, b.da, 0, H); chiudi(qui, b.da); asse(qui, b.da, H, 0.05, SPESSO + 0.04); asse(qui, b.da, 0, 0.1, SPESSO + 0.03);
      blocco(b.da, b.a, 0, b.y0); blocco(b.da, b.a, b.y1, H); asse(b.da, b.a, H, 0.05, SPESSO + 0.04); if (!b.porta) asse(b.da, b.a, 0, 0.1, SPESSO + 0.03);
      const largo = b.porta ? 0.14 : 0.07; for (const x of [b.da, b.a]) asse(x - largo / 2, x + largo / 2, b.y0, b.y1 - b.y0 + (b.porta ? 0.05 : 0), SPESSO + 0.07);
      asse(b.da - 0.1, b.a + 0.1, b.y1, 0.09, SPESSO + 0.09);
      if (!b.porta) {
        asse(b.da - 0.09, b.a + 0.09, b.y0 - 0.05, 0.055, SPESSO + 0.17); asse((b.da + b.a) / 2 - 0.02, (b.da + b.a) / 2 + 0.02, b.y0, b.y1 - b.y0, 0.06); asse(b.da, b.a, (b.y0 + b.y1) / 2 + 0.1, 0.04, 0.06);
        for (const [y0, y1, sopra] of [[b.y0, TAGLIO, false], [TAGLIO, b.y1, true]] as const) { const h = y1 - y0, g = new THREE.Mesh(new THREE.BoxGeometry(oriz ? b.a - b.da : 0.02, h, oriz ? 0.02 : b.a - b.da), VETRO); g.position.set(oriz ? (b.da + b.a) / 2 : dx * META, y0 + h / 2, oriz ? dz * META : (b.da + b.a) / 2); g.renderOrder = 2; (sopra ? pezzi : vetri).push(g); }
      }
      qui = b.a;
    }
    blocco(qui, fine, 0, H); chiudi(qui, fine); asse(qui, fine, H, 0.05, SPESSO + 0.04); asse(qui, fine, 0, 0.1, SPESSO + 0.03);
    { // La parte alta è un gruppo a sé, con i piedi sul taglio: così si accorcia senza staccarsi dal resto.
      const alto = new THREE.Group(), dentro = su.fine(), sopra = cima.fine(), verso = fuori ? -1 : 1; pezzi.forEach((x) => dentro.add(x)); dentro.position.y = -TAGLIO; alto.position.y = TAGLIO; alto.add(dentro);
      // Alta com'è, la sua ombra coprirebbe la stanza intera; e dall'alto non deve fermare i clic su ciò che le sta dietro.
      alto.traverse((o) => { o.castShadow = false; const m = o as THREE.Mesh; if (m.isMesh) m.raycast = (raggio, l) => { if (OCCHI.value) THREE.Mesh.prototype.raycast.call(m, raggio, l); }; });
      insieme.add(alto, sopra); pareti.push({ alto, cima: sopra, nx: esterno ? dx * verso : 0, nz: esterno ? dz * verso : 0, x: dx * META, z: dz * META, k: 1 });
    }

    function stecca(da: number, a: number) {
      const n = Math.round((a - da) / 0.54);
      for (let i = 0; i <= n; i++) { const p = da + ((a - da) * i) / n; f.cubo(0.08, 0.46, 0.08, oriz ? p : dx * META, -0.02, oriz ? dz * META : p, CREMA, { r: 0.03, di: 'legno' }); }
      for (const y of [0.14, 0.32]) f.cubo(oriz ? a - da : 0.04, 0.05, oriz ? 0.04 : a - da, oriz ? (da + a) / 2 : dx * META, y, oriz ? dz * META : (da + a) / 2, CREMA, { r: 0.01 });
    }
  }
  const g = f.fine();
  g.add(insieme); g.userData.pareti = pareti;
  if (!fuori) {
    // Il tetto c'è solo per chi è sceso sull'isola: da dentro si vedono le travi, da fuori le tegole.
    const q = new Fucina(), n = 9, w = PASSO / n; for (let i = 0; i < n; i++) q.cubo(w - 0.01, 0.05, PASSO, -META + w * (i + 0.5), PIENO + 0.04, 0, tono('#f3e6cc', 0.93 + r() * 0.1), { r: 0.004, di: 'legno' });
    for (const z of [-1.8, 0, 1.8]) q.cubo(PASSO, 0.16, 0.14, 0, PIENO - 0.11, z, '#9a683f', { r: 0.02, di: 'legno' });
    const largo = META + 0.28; q.cono(largo * Math.SQRT2, 1.55, 0, PIENO + 0.1, 0, vivace('#cf5b3c'), { lati: 4, ry: Math.PI / 4, piatto: true, di: 'perline' }).cubo(largo * 2, 0.09, largo * 2, 0, PIENO + 0.05, 0, t.bordo, { r: 0.02, di: 'legno' });
    const tetto = q.fine(); tetto.visible = false; tetto.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.raycast = (raggio, l) => { if (OCCHI.value) THREE.Mesh.prototype.raycast.call(m, raggio, l); }; } }); g.add(tetto); g.userData.tetto = tetto;
  }
  if (vetri[0]) vetri[0].onBeforeRender = () => { const v = OCCHI.value ? 0 : BUIO.value; VETRO.emissiveIntensity = v * 0.7; VETRO.opacity = (OCCHI.value ? 0.1 : 0.22) + v * 0.4; };
  vetri.forEach((x) => g.add(x));
  return g;
}
const CREMA = '#f3e6cc';
