/**
 * La terra dell'isola: quali celle sono emerse, dove corre la riva, che cosa ci cresce sopra.
 * Server e pagina devono dire la stessa cosa, quindi sta qui, senza dipendenze.
 *
 * La terra è l'unione delle stanze e dei pezzi di terreno messi a mano. Alberi, pietre e palme non si salvano: ogni cella
 * genera sempre i suoi, dallo stesso seme, così aggiungere un pezzo non rimescola il resto. Si salva solo ciò che
 * l'Architetto ha spostato o tolto.
 */
export type Cella = { gridX: number; gridZ: number };
export type Pianta = 'albero' | 'pino' | 'palma' | 'cespuglio' | 'sasso';
/** Spostata a mano, oppure null se è stata tolta. */
export type Ritocchi = Record<string, { x: number; z: number; tipo: Pianta; scala: number } | null>;
export type Cresciuta = { id: string; tipo: Pianta; x: number; z: number; scala: number; giro: number; riva: number };
/** Lato di una cella in metri. */
export const CELLA = 5.4;
/** Quanta terra c'è oltre l'ultima cella, prima dell'acqua. */
export const BORDO = 4.4;
export const MAX_TERRENO = 80;
/** Quante celle di mare può scavalcare un pezzo nuovo. */
export const LARGO_MARE = 4;
const LATI = [[0, -1], [0, 1], [1, 0], [-1, 0]] as const;
export const chiave = (x: number, z: number) => `${x},${z}`;
const daChiave = (k: string): Cella => { const [gridX, gridZ] = k.split(',').map(Number); return { gridX, gridZ }; };
export const emerse = (stanze: Cella[], terreno: string[]): Set<string> => new Set([...stanze.map((s) => chiave(s.gridX, s.gridZ)), ...terreno]);
/** Tutte le celle collegate fra loro? Un pezzo staccato sarebbe irraggiungibile. */
export function unite(celle: Set<string>): boolean {
  const [prima] = celle; if (!prima) return true; const viste = new Set([prima]), coda = [prima];
  while (coda.length) { const { gridX, gridZ } = daChiave(coda.pop()!); for (const [x, z] of LATI) { const k = chiave(gridX + x, gridZ + z); if (celle.has(k) && !viste.has(k)) { viste.add(k); coda.push(k); } } }
  return viste.size === celle.size;
}
export type Lavoro = 'terreno' | 'stanza' | 'togli';
/** Si può fare lì? Null se sì, altrimenti il motivo, detto a chi costruisce. */
export function siPuo(cosa: Lavoro, c: Cella, stanze: Cella[], terreno: string[]): string | null {
  // Un pezzo può stare anche staccato: il ponte ce lo mette l'isola. Ma non in mezzo all'oceano.
  const terra = emerse(stanze, terreno), lontana = (n: number) => ![...terra].some((q) => { const p = daChiave(q); return Math.max(Math.abs(p.gridX - c.gridX), Math.abs(p.gridZ - c.gridZ)) <= n; }), k = chiave(c.gridX, c.gridZ), qui = stanze.some((s) => s.gridX === c.gridX && s.gridZ === c.gridZ), vicina = LATI.some(([x, z]) => terra.has(chiave(c.gridX + x, c.gridZ + z)));
  if (cosa === 'terreno') return terra.has(k) ? 'qui la terra c\'è già' : lontana(LARGO_MARE) ? 'è troppo lontano dall\'isola' : terreno.length >= MAX_TERRENO ? `al massimo ${MAX_TERRENO} pezzi di terreno` : null;
  if (cosa === 'stanza') return qui ? 'qui c\'è già una stanza' : !terra.has(k) && !vicina ? 'deve toccare l\'isola' : null;
  if (qui) return null; if (!terra.has(k)) return 'qui non c\'è niente'; return terra.size > 1 ? null : 'è l\'ultimo pezzo di terra';
}
/** I rettangoli dentro cui stanno già le stanze: serve una volta, alle isole nate rotonde. */
export function riempita(stanze: Cella[]): string[] {
  if (!stanze.length) return []; const xs = stanze.map((s) => s.gridX), zs = stanze.map((s) => s.gridZ), out: string[] = [], piene = new Set(stanze.map((s) => chiave(s.gridX, s.gridZ)));
  for (let x = Math.min(...xs); x <= Math.max(...xs); x++) for (let z = Math.min(...zs); z <= Math.max(...zs); z++) if (!piene.has(chiave(x, z)) && out.length < MAX_TERRENO) out.push(chiave(x, z));
  return unite(emerse(stanze, out)) ? out : [];
}
/** Quanto manca alla riva, in metri: negativo sulla terra, positivo in mare. Gli angoli sono tondi e la costa è mossa. */
export function costa(celle: Cella[]): (x: number, z: number) => number {
  const l = celle.map((c) => [c.gridX * CELLA, c.gridZ * CELLA]), M = CELLA / 2 - 1.3, K = 2.6;
  return (x, z) => {
    let d = 1e3;
    for (const [cx, cz] of l) { const a = Math.abs(x - cx) - M, b = Math.abs(z - cz) - M; if (a > 26 || b > 26) { d = Math.min(d, Math.max(a, b)); continue; } const e = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 1.3, h = Math.max(0, K - Math.abs(d - e)) / K; d = Math.min(d, e) - h * h * K * 0.25; }
    return d - BORDO + 0.55 * Math.sin(x * 0.47 + z * 0.21) + 0.4 * Math.sin(z * 0.71 - x * 0.29 + 1.3) + 0.22 * Math.sin(x * 1.45 + z * 1.13 + 2.1);
  };
}
/** Dove si cammina: le celle emerse e quelle di bordo che hanno il centro all'asciutto. */
export function asciutte(stanze: Cella[], terreno: string[]): Set<string> {
  const terra = emerse(stanze, terreno), riva = costa([...terra].map(daChiave)), out = new Set(terra);
  for (const k of terra) { const { gridX, gridZ } = daChiave(k); for (const [x, z] of LATI) if (riva((gridX + x) * CELLA, (gridZ + z) * CELLA) < -0.75) out.add(chiave(gridX + x, gridZ + z)); }
  return out;
}
/** Un ponte: le due celle che unisce, e dove l'asse tocca terra di qua e di là. */
export type Ponte = { a: string; b: string; x0: number; z0: number; x1: number; z1: number; lungo: number };
export const LARGO_PONTE = 1.5;
/** I pezzi di terra separati dal mare, ognuno con le sue celle. */
export function gruppi(via: Set<string>): string[][] {
  const isole: string[][] = [], viste = new Set<string>();
  for (const k of via) { if (viste.has(k)) continue; const gruppo = [k]; viste.add(k); for (let i = 0; i < gruppo.length; i++) { const { gridX, gridZ } = daChiave(gruppo[i]); for (const [x, z] of LATI) { const q = chiave(gridX + x, gridZ + z); if (via.has(q) && !viste.has(q)) { viste.add(q); gruppo.push(q); } } } isole.push(gruppo); }
  return isole;
}
export type Isola<S extends Cella = Cella> = { n: number; nome: string; /** Rispetto alla principale: "a nord". */ dove: string; celle: Cella[]; stanze: S[] };
/** Le isole come le conosce chi ci abita. La prima è quella della stanza più vecchia; le altre tengono il numero dell'ordine in cui sono nate. */
export function isoleDi<S extends Cella>(stanze: S[], terreno: string[]): Isola<S>[] {
  const terra = emerse(stanze, terreno), l = gruppi(asciutte(stanze, terreno)).map((g) => { const qui = new Set(g), celle = g.filter((k) => terra.has(k)); return { celle: celle.map(daChiave), stanze: stanze.filter((s) => qui.has(chiave(s.gridX, s.gridZ))), nata: Math.min(...celle.map((k) => { const i = terreno.indexOf(k); return i < 0 ? 999 : i; })) }; });
  const prima = l.find((x) => x.stanze.includes(stanze[0])) ?? l[0]; if (!prima) return [];
  const media = (c: Cella[]) => [c.reduce((t, q) => t + q.gridX, 0) / c.length, c.reduce((t, q) => t + q.gridZ, 0) / c.length], [mx, mz] = media(prima.celle);
  return [prima, ...l.filter((x) => x !== prima).sort((a, b) => a.nata - b.nata)].map(({ celle, stanze: sue }, i) => {
    const [x, z] = media(celle), dx = x - mx, dz = z - mz, ns = dz < 0 ? 'nord' : 'sud', eo = dx > 0 ? 'est' : 'ovest', dove = Math.abs(dx) < Math.abs(dz) * 0.4 ? `a ${ns}` : Math.abs(dz) < Math.abs(dx) * 0.4 ? `a ${eo}` : `a ${ns}-${eo}`;
    return { n: i + 1, nome: i ? `Isola ${i + 1}` : 'Isola principale', dove: i ? dove : '', celle, stanze: sue };
  });
}
/** Fra pezzi separati dal mare nasce un ponte, il più corto possibile, lungo quanto serve. Con tre isole ne nascono due: si arriva ovunque. */
export function ponti(stanze: Cella[], terreno: string[]): Ponte[] {
  const via = asciutte(stanze, terreno), riva = costa([...emerse(stanze, terreno)].map(daChiave)), piene = new Set(stanze.map((s) => chiave(s.gridX, s.gridZ))), isole = gruppi(via), out: Ponte[] = [];
  while (isole.length > 1) {
    let meglio: { costo: number; j: number; p: Ponte } | null = null;
    for (let j = 1; j < isole.length; j++) for (const a of isole[0]) for (const b of isole[j]) {
      const A = daChiave(a), B = daChiave(b), dx = (B.gridX - A.gridX) * CELLA, dz = (B.gridZ - A.gridZ) * CELLA, l = Math.hypot(dx, dz), storto = Math.min(Math.abs(dx), Math.abs(dz)) > 0.1 ? 2.5 : 0; if (meglio && l > meglio.costo + 1) continue;
      let t0 = 0, t1 = 1, casa = 0; for (let i = 0; i <= 60; i++) { const t = i / 60, x = A.gridX * CELLA + dx * t, z = A.gridZ * CELLA + dz * t; if (piene.has(chiave(Math.round(x / CELLA), Math.round(z / CELLA)))) casa++; }
      while (t0 < 0.5 && riva(A.gridX * CELLA + dx * t0, A.gridZ * CELLA + dz * t0) < -1.15) t0 += 0.1 / l; while (t1 > 0.5 && riva(A.gridX * CELLA + dx * t1, A.gridZ * CELLA + dz * t1) < -1.15) t1 -= 0.1 / l;
      const costo = l + storto + casa * 0.6; if (meglio && costo >= meglio.costo) continue;
      const P = (t: number) => [A.gridX * CELLA + dx * t, A.gridZ * CELLA + dz * t], [x0, z0] = P(Math.max(0, t0 - 0.35 / l)), [x1, z1] = P(Math.min(1, t1 + 0.35 / l)); meglio = { costo, j, p: { a, b, x0, z0, x1, z1, lungo: Math.hypot(x1 - x0, z1 - z0) } };
    }
    if (!meglio) break; out.push(meglio.p); isole[0].push(...isole[meglio.j]); isole.splice(meglio.j, 1);
  }
  return out;
}
/** Quanto è alta la passerella in quel punto: null se lì non c'è un ponte. Fa un arco leggero, più alto se è lungo. */
export function sulPonte(l: Ponte[], x: number, z: number, largo = LARGO_PONTE / 2): number | null {
  for (const p of l) { const dx = (p.x1 - p.x0) / p.lungo, dz = (p.z1 - p.z0) / p.lungo, t = (x - p.x0) * dx + (z - p.z0) * dz, lato = Math.abs((x - p.x0) * dz - (z - p.z0) * dx); if (t >= -0.1 && t <= p.lungo + 0.1 && lato <= largo) return arco(p, t); }
  return null;
}
export const arco = (p: Pick<Ponte, 'lungo'>, t: number) => { const k = Math.min(1, Math.max(0, t / p.lungo)); return 0.03 + Math.min(0.95, 0.22 + p.lungo * 0.045) * Math.sin(k * Math.PI) ** 0.8; };
/** Lo spazio che ogni pianta occupa con la chioma, e quello che le serve sempre dai muri di una casa: un albero addosso alla finestra non piace a nessuno. */
const CHIOMA: Record<Pianta, number> = { albero: 1.25, pino: 0.85, palma: 1.35, cespuglio: 0.45, sasso: 0.4 }, ARIA: Record<Pianta, number> = { albero: 1.5, pino: 1.3, palma: 1.4, cespuglio: 0.8, sasso: 0.7 };
/** Una pianta spostata a mano ci sta, lì? Non in mare, non dentro o addosso a una casa. */
export function ciSta(tipo: Pianta, x: number, z: number, stanze: Luogo2[], riva: (x: number, z: number) => number): string | null {
  if (riva(x, z) > -0.5) return 'lì c\'è l\'acqua'; return stanze.some((s) => s.dentro && Math.max(Math.abs(x - s.gridX * CELLA), Math.abs(z - s.gridZ * CELLA)) - CELLA / 2 < CHIOMA[tipo] + 0.15) ? 'troppo vicino a una casa' : null;
}
export const NOMI: Record<Pianta, string> = { albero: 'Albero', pino: 'Pino', palma: 'Palma', cespuglio: 'Cespuglio', sasso: 'Pietra' };
/** Numeri a caso, ma sempre gli stessi per la stessa cella. */
function dado(seme: string) { let h = 2166136261; for (const c of seme) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const PROVE = 9;
export type Luogo2 = Cella & { /** Al coperto. */ dentro: boolean };
/** Che cosa cresce adesso. `stanze` libera il suo spazio: al coperto con un margine, all'aperto solo dentro il recinto. */
export function natura(stanze: Luogo2[], terreno: string[], ritocchi: Ritocchi = {}): Cresciuta[] {
  const terra = emerse(stanze, terreno); if (!terra.size) return []; const celle = [...terra].map(daChiave), riva = costa(celle), xs = celle.map((c) => c.gridX), zs = celle.map((c) => c.gridZ), out: Cresciuta[] = [];
  const dista = (s: Cella, x: number, z: number) => Math.max(Math.abs(x - s.gridX * CELLA), Math.abs(z - s.gridZ * CELLA)) - CELLA / 2;
  const passerelle = ponti(stanze, terreno), imbocco = (x: number, z: number) => passerelle.some((p) => { const t = Math.min(1, Math.max(0, ((x - p.x0) * (p.x1 - p.x0) + (z - p.z0) * (p.z1 - p.z0)) / (p.lungo * p.lungo))); return Math.hypot(x - p.x0 - (p.x1 - p.x0) * t, z - p.z0 - (p.z1 - p.z0) * t) < 1.9; });
  const messa = (p: Cresciuta, aMano: boolean) => {
    if (!aMano && imbocco(p.x, p.z)) return;
    if (p.riva > -0.35) return; for (const s of stanze) { const d = dista(s, p.x, p.z); if (d < (s.dentro ? CHIOMA[p.tipo] + (aMano ? 0.15 : ARIA[p.tipo]) : aMano ? -99 : CHIOMA[p.tipo] * 0.8)) return; }
    if (!aMano && out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < CHIOMA[q.tipo] + CHIOMA[p.tipo] * 0.9)) return; out.push(p);
  };
  // Prima ciò che è stato messo a mano: il resto gli fa posto.
  for (const [id, r] of Object.entries(ritocchi)) if (r) messa({ id, tipo: r.tipo, x: r.x, z: r.z, scala: r.scala, giro: dado(id)() * 6.28, riva: riva(r.x, r.z) }, true);
  for (let gx = Math.min(...xs) - 1; gx <= Math.max(...xs) + 1; gx++) for (let gz = Math.min(...zs) - 1; gz <= Math.max(...zs) + 1; gz++) {
    const r = dado(`terra${gx},${gz}`);
    for (let i = 0; i < PROVE; i++) {
      const x = (gx - 0.5 + r()) * CELLA, z = (gz - 0.5 + r()) * CELLA, a = r(), s = r(), giro = r() * 6.28, id = `${gx},${gz}:${i}`; if (id in ritocchi) continue; const d = riva(x, z); if (d > -0.35) continue;
      // Davanti a una casa niente chiome alte: coprirebbero la vista di chi guarda dall'alto.
      const davanti = stanze.some((q) => { const dx = x - q.gridX * CELLA, dz = z - q.gridZ * CELLA; return dx + dz > 0 && Math.max(Math.abs(dx), Math.abs(dz)) < CELLA * 1.5; });
      const tipo: Pianta = d > -1.55 ? (a < 0.62 || davanti ? 'sasso' : 'palma') : davanti ? (a < 0.68 ? 'cespuglio' : 'sasso') : a < 0.36 ? 'pino' : a < 0.68 ? 'albero' : a < 0.88 ? 'cespuglio' : 'sasso';
      messa({ id, tipo, x, z, scala: Math.round((0.85 + s * 0.4) * 100) / 100, giro, riva: d }, false);
    }
  }
  return out;
}
/** Le stanze al coperto da cui non si uscirebbe: ognuna ha una porta a sud che dà sul terreno. Una per gruppo di stanze collegate. */
export function uscite<S extends Cella & { id: string; closedDoors?: string[] }>(stanze: S[], fuori: (s: S) => boolean): Set<string> {
  const out = new Set<string>(), viste = new Set<S>(), a = (x: number, z: number) => stanze.find((q) => q.gridX === x && q.gridZ === z);
  for (const s of stanze) {
    if (viste.has(s) || fuori(s)) continue; const gruppo = [s]; viste.add(s); let esce = false;
    for (let i = 0; i < gruppo.length; i++) for (const [x, z] of LATI) { const q = a(gruppo[i].gridX + x, gruppo[i].gridZ + z); if (!q) continue; if (fuori(q)) esce = true; else if (!viste.has(q)) { viste.add(q); gruppo.push(q); } }
    if (!esce) { const g = gruppo.filter((q) => !q.closedDoors?.includes('south') && !a(q.gridX, q.gridZ + 1)).sort((p, q) => q.gridZ - p.gridZ || Math.abs(p.gridX) - Math.abs(q.gridX))[0]; if (g) out.add(g.id); }
  }
  return out;
}
