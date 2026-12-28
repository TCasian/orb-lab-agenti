/** Le parti dell'isola che server e pagina devono calcolare allo stesso modo. Nessuna dipendenza: si provano da sole. */
type Dir = 'north' | 'south' | 'east' | 'west';
export type Cosa = { [k: string]: any };
export type Stanza = { id: string; name: string; gridX: number; gridZ: number; closedDoors?: Dir[]; furniture: Cosa[]; builtObjects: Cosa[]; [k: string]: any };
export const LATO = 360;
export const LIMITE = 158;

const VICINI: Array<[Dir, Dir, number, number]> = [['north', 'south', 0, -1], ['south', 'north', 0, 1], ['east', 'west', 1, 0], ['west', 'east', -1, 0]];
export function porta(a: Stanza, b: Stanza): Dir | null {
  const v = VICINI.find(([, , dx, dz]) => b.gridX === a.gridX + dx && b.gridZ === a.gridZ + dz);
  // Sul terreno si cammina liberi. Da una casa ci si scende dalla sua porta, da un recinto dal cancello a sud.
  if (a.ponti?.includes(b.id) || a.angoli?.[b.id]) return 'north';
  if (v && (a.terra || b.terra)) { const s = a.terra ? b : a, dir = a.terra ? v[1] : v[0]; return s.terra || (dir === 'south' && (s.uscita || s.aperta)) ? v[0] : null; }
  return v && !a.closedDoors?.includes(v[0]) && !b.closedDoors?.includes(v[1]) ? v[0] : null;
}
/** Le stanze insieme al terreno intorno, per camminarci: `casa` dice da dove si esce, `fuori` quali luoghi sono recinti. */
export function conTerreno(stanze: Stanza[], terreno: Iterable<string>, casa: Set<string>, fuori: (s: Stanza) => boolean, ponti: Array<{ a: string; b: string }> = []): Stanza[] {
  const piene = new Set(stanze.map((s) => `${s.gridX},${s.gridZ}`));
  const id = (k: string) => stanze.find((s) => `${s.gridX},${s.gridZ}` === k)?.id ?? `terra:${k}`, oltre = (k: string) => { const l = ponti.flatMap((p) => (p.a === k ? [id(p.b)] : p.b === k ? [id(p.a)] : [])); return l.length ? { ponti: l } : {}; };
  // Attorno allo spigolo di una casa si passa rasente, non dal centro della cella accanto: quello può essere già in mare.
  const tutte = new Set(terreno), libera = (x: number, z: number) => tutte.has(`${x},${z}`) && !piene.has(`${x},${z}`), spigoli = (gx: number, gz: number) => {
    const angoli: Record<string, { x: number; z: number }> = {}; for (const dx of [-1, 1]) for (const dz of [-1, 1]) { if (!libera(gx + dx, gz + dz)) continue; for (const [sx, sz, tx, tz] of [[gx + dx, gz, gx, gz + dz], [gx, gz + dz, gx + dx, gz]]) if (piene.has(`${sx},${sz}`) && !piene.has(`${tx},${tz}`) && !tutte.has(`${tx},${tz}`)) angoli[`terra:${gx + dx},${gz + dz}`] = { x: (sx + (tx - sx) * 0.7) * LATO, z: (sz + (tz - sz) * 0.7) * LATO }; }
    return Object.keys(angoli).length ? { angoli } : {};
  };
  return [...stanze.map((s) => ({ ...s, uscita: casa.has(s.id), aperta: fuori(s), ...oltre(`${s.gridX},${s.gridZ}`) })), ...[...terreno].filter((k) => !piene.has(k)).map((k) => { const [gridX, gridZ] = k.split(',').map(Number); return { id: `terra:${k}`, name: '', gridX, gridZ, furniture: [], builtObjects: [], terra: true, ...oltre(k), ...spigoli(gridX, gridZ) }; })];
}
/** Le stanze da attraversare, comprese la prima e l'ultima. Vuoto se non c'è strada. */
export function strada<T extends Stanza>(stanze: T[], da: string, a: string): T[] {
  const inizio = stanze.find((s) => s.id === da);
  if (!inizio) return [];
  const coda: T[][] = [[inizio]], viste = new Set([da]);
  while (coda.length) {
    const p = coda.shift()!, ultima = p[p.length - 1];
    if (ultima.id === a) return p;
    for (const s of stanze) if (!viste.has(s.id) && porta(ultima, s)) { viste.add(s.id); coda.push([...p, s]); }
  }
  return [];
}
/** I punti da toccare per arrivare: la soglia di ogni porta e poi la meta. Coordinate del mondo, in unità di stanza. */
export function percorso(stanze: Stanza[], da: string, a: string, meta: { x: number; z: number }): Array<{ x: number; z: number }> {
  const s = strada(stanze, da, a), fine = stanze.find((x) => x.id === a);
  if (!fine) return [];
  const punti: Array<{ x: number; z: number }> = [];
  for (let i = 1; i < s.length; i++) {
    const p = s[i - 1], q = s[i], dx = q.gridX - p.gridX, dz = q.gridZ - p.gridZ;
    if (p.angoli?.[q.id]) { punti.push(p.angoli[q.id]); continue; }
    // Un ponte si imbocca dritto, da centro a centro: tagliando l'angolo si finirebbe in acqua.
    if (p.ponti?.includes(q.id)) { for (const c of [p, q]) punti.push({ x: c.gridX * LATO, z: c.gridZ * LATO }); continue; }
    // Un po' prima e un po' dopo la soglia: così si passa dalla porta e non attraverso il muro.
    for (const k of [0.4, 0.6]) punti.push({ x: (p.gridX + dx * k) * LATO, z: (p.gridZ + dz * k) * LATO });
  }
  punti.push({ x: fine.gridX * LATO + meta.x, z: fine.gridZ * LATO + meta.z });
  return punti;
}
/** Dove mettersi per usare un oggetto: davanti, verso il centro della stanza e verso chi guarda. */
export function davanti(o: { x: number; z: number }, raggio: number): { x: number; z: number } {
  const d = raggio + 30, verso = o.z > 60 ? -1 : 1;
  const lato = Math.abs(o.x) > 40 ? -Math.sign(o.x) * 0.45 : 0.3;
  const n = Math.hypot(lato, verso);
  const stringi = (v: number) => Math.max(-LIMITE + 8, Math.min(LIMITE - 8, v));
  return { x: stringi(o.x + (lato / n) * d), z: stringi(o.z + (verso / n) * d) };
}
/**
 * Da che parte deve guardare un mobile: con la schiena al muro più vicino e il davanti verso la stanza.
 * 0 guarda a sud, verso chi osserva; 90 a ovest, 180 a nord, 270 a est. Lontano dai muri resta 0.
 */
export function versoDentro(x: number, z: number): number {
  const m = LATO / 2, [d, g] = ([[z + m, 0], [x + m, 270], [m - x, 90], [m - z, 180]] as const).reduce((a, b) => (b[0] < a[0] ? b : a));
  return d <= 75 ? g : 0;
}
/** Un mobile al coperto che guarda il muro, o che un agente ha lasciato di fianco, torna a guardare la stanza. */
export function raddrizza(c: Cosa): Cosa {
  const bene = versoDentro(c.x, c.z), r = (((Number(c.rotDeg) || 0) % 360) + 360) % 360, k = Math.cos(((r - bene) * Math.PI) / 180), m = LATO / 2;
  if (Math.min(m - Math.abs(c.x), m - Math.abs(c.z)) > 75) return c;
  if (k < -0.3) return { ...c, rotDeg: r % 90 ? 360 - r : bene };
  return r === 0 && bene !== 0 && (c.di || c.author === 'ai') ? { ...c, rotDeg: bene } : c;
}
/** Ingombro vero dei mobili, in unità di stanza: metà larghezza e metà profondità. Chi non c'è conta come un quadrato grande quanto il suo raggio. */
const MEZZI: Record<string, [number, number]> = { camino: [48, 20], divano: [48, 24], tavolino: [24, 20], cuccia: [18, 16], lucine: [44, 6], amaca: [62, 22], obsidian: [40, 14], desk: [50, 25], bed: [38, 65], cucina: [52, 24], espresso: [24, 20], python: [50, 26], acquario: [34, 16], giradischi: [27, 18], lavagna: [84, 14], poltrona: [30, 26], tavolo: [40, 40], panchina: [46, 18], lamp: [18, 18], plant: [20, 20], globo: [22, 22], systasks: [36, 14] };
/** Questi hanno una schiena: stanno contro un muro, mai in mezzo alla stanza. */
const A_MURO = new Set(['camino', 'lucine', 'obsidian', 'desk', 'bed', 'cucina', 'espresso', 'python', 'acquario', 'giradischi', 'lavagna', 'systasks']), SEDUTE = new Set(['divano', 'poltrona', 'panchina']), CENTRO = new Set(['tavolino', 'tavolo', 'falo', 'fontana']);
export type Corpo = { kind?: string; raggio: number; /** Un modello disegnato: metà larghezza, metà profondità, e se è alto e piatto come un armadio. */ mezzi?: [number, number]; muro?: boolean };
type Scatola = [number, number, number, number];
const scatola = (x: number, z: number, [a, b]: [number, number], rot: number): Scatola => { const g = (rot * Math.PI) / 180, c = Math.abs(Math.cos(g)), s = Math.abs(Math.sin(g)), w = a * c + b * s, d = a * s + b * c; return [x - w, x + w, z - d, z + d]; };
const tocca = (a: Scatola, b: Scatola, aria = 0) => a[0] < b[1] + aria && a[1] > b[0] - aria && a[2] < b[3] + aria && a[3] > b[2] - aria;
const mezziDi = (c: Corpo): [number, number] => c.mezzi ?? MEZZI[c.kind ?? ''] ?? [c.raggio * 0.8, c.raggio * 0.8];
/** Lo spazio davanti a ogni porta aperta: lì non si mette niente. */
const passaggi = (porte: Dir[]): Scatola[] => porte.map((d) => (d === 'north' ? [-50, 50, -180, -95] : d === 'south' ? [-50, 50, 95, 180] : d === 'west' ? [-180, -95, -50, 50] : [95, 180, -50, 50]));
/**
 * Dove va messa una cosa perché abbia senso, partendo da dove la si vorrebbe. Lo decide il programma: chi costruisce
 * non riceve regole da leggere, riceve un mobile al posto giusto. Armadi e scrivanie al muro, sedie verso il tavolo,
 * niente davanti alle porte, niente una dentro l'altra. Null se non c'è posto.
 */
export function postoSensato(stanza: Stanza, cosa: Corpo, porte: Dir[], corpoDi: (c: Cosa) => Corpo, voglio?: { x: number; z: number }, fuori = false): { x: number; z: number; rotDeg: number } | null {
  // Un tappeto sta sotto a tutto: non ingombra e niente lo ingombra.
  if (cosa.kind === 'tappeto') return { x: Math.round(voglio?.x ?? 0), z: Math.round(voglio?.z ?? 7), rotDeg: 0 };
  const altri = [...stanza.furniture, ...stanza.builtObjects].filter((c) => c.kind !== 'tappeto').map((c) => ({ c, s: scatola(c.x, c.z, mezziDi(corpoDi(c)), c.rotDeg ?? 0) })), liberi = passaggi(porte), m = mezziDi(cosa), k = cosa.kind ?? '', B = LATO / 2, giri: Array<{ x: number; z: number; rotDeg: number; v: number }> = [];
  const buono = (x: number, z: number, r: number) => { const s = scatola(x, z, m, r); return s[0] >= -B + 4 && s[1] <= B - 4 && s[2] >= -B + 4 && s[3] <= B - 4 && !altri.some((a) => tocca(s, a.s, 3)) && !liberi.some((p) => tocca(s, p)); };
  const lontano = (x: number, z: number) => (voglio ? Math.hypot(x - voglio.x, z - voglio.z) : 0);
  if (!fuori && (A_MURO.has(k) || cosa.muro)) {
    const d = B - m[1] - 7, l = B - m[0] - 7;
    for (const [r, muro] of [[0, 0], [270, 26], [90, 26], [180, 90]] as const) for (let t = -l; t <= l + 0.1; t += Math.max(6, l / 14)) {
      const x = r === 270 ? -d : r === 90 ? d : t, z = r === 0 ? -d : r === 180 ? d : t; if (!buono(x, z, r)) continue;
      // Davanti ci si deve poter stare.
      const g = (r * Math.PI) / 180, f = scatola(x - Math.sin(g) * (m[1] + 20), z + Math.cos(g) * (m[1] + 20), [m[0] * 0.7, 18], r); if (altri.some((a) => tocca(f, a.s))) continue;
      giri.push({ x, z, rotDeg: r, v: voglio ? lontano(x, z) + muro * 0.3 : muro - Math.abs(t) * 0.25 });
    }
  } else {
    const max = B - Math.max(...m) - 8, tavolo = altri.find((a) => CENTRO.has(a.c.kind ?? '')), p = 12;
    for (let x = -Math.floor(max / p) * p; x <= max; x += p) for (let z = -Math.floor(max / p) * p; z <= max; z += p) {
      const mira = tavolo?.c ?? { x: 0, z: 0 }, dx = mira.x - x, dz = mira.z - z, r = SEDUTE.has(k) ? ((Math.round((Math.atan2(-dx, dz) * 180) / Math.PI / 15) * 15) + 360) % 360 : fuori ? 0 : versoDentro(x, z); if (!buono(x, z, r)) continue;
      const c = Math.hypot(x, z), v = voglio ? lontano(x, z) : CENTRO.has(k) ? c : SEDUTE.has(k) ? Math.abs(Math.hypot(dx, dz) - (tavolo ? 95 : 130)) : (Math.abs(x) < 60 || Math.abs(z) < 60 ? 160 : 0) - c + z * 0.2;
      giri.push({ x, z, rotDeg: r, v });
    }
  }
  const g = giri.sort((a, b) => a.v - b.v)[0]; return g ? { x: Math.round(g.x), z: Math.round(g.z), rotDeg: g.rotDeg } : null;
}
/** Le porte di una stanza che danno su un'altra o sull'esterno. */
export function porteAperte(stanze: Stanza[], s: Stanza, esce: boolean): Dir[] { return [...new Set([...stanze.map((x) => (x.id === s.id ? null : porta(s, x))).filter((x): x is Dir => Boolean(x)), ...(esce ? ['south' as Dir] : [])])]; }
/** Ingombra un'uscita? Un tappeto no: ci si cammina sopra. */
export const ostruisce = (c: Cosa, porte: Dir[], corpoDi: (c: Cosa) => Corpo): boolean => { if (c.kind === 'tappeto') return false; const s = scatola(c.x, c.z, mezziDi(corpoDi(c)), c.rotDeg ?? 0); return passaggi(porte).some((p) => tocca(s, p, -12)); };
/** Sta dentro un'altra, davanti a una porta, o è un armadio in mezzo alla stanza? */
export function malmesso(stanza: Stanza, c: Cosa, porte: Dir[], corpoDi: (c: Cosa) => Corpo): boolean {
  if (c.kind === 'tappeto') return false; const mio = corpoDi(c), m = mezziDi(mio), s = scatola(c.x, c.z, m, c.rotDeg ?? 0), B = LATO / 2;
  if ([...stanza.furniture, ...stanza.builtObjects].some((a) => a !== c && a.kind !== 'tappeto' && tocca(s, scatola(a.x, a.z, mezziDi(corpoDi(a)), a.rotDeg ?? 0), -9)) || passaggi(porte).some((p) => tocca(s, p, -12))) return true;
  if (!A_MURO.has(c.kind ?? '') && !mio.muro) return false; const g = ((c.rotDeg ?? 0) * Math.PI) / 180, dietro = Math.min(...[[0, -1], [0, 1], [-1, 0], [1, 0]].map(([x, z]) => (x * Math.sin(g) - z * Math.cos(g) > 0.8 ? B - (x ? x * c.x : z * c.z) - m[1] : 999))); return dietro > 30;
}
/** Un posto libero in cui un oggetto ci sta, lontano dalle porte. Null se la stanza è piena. */
export function postoLibero(stanza: Stanza, raggio: number, raggioDi: (c: Cosa) => number): { x: number; z: number } | null {
  const cose = [...stanza.furniture, ...stanza.builtObjects].filter((c) => c.kind !== 'tappeto');
  const max = LIMITE - Math.min(raggio, 60) * 0.6;
  const giri: Array<{ x: number; z: number; v: number }> = [];
  for (let x = -max; x <= max; x += max / 5) for (let z = -max; z <= max; z += max / 5) {
    // Le due strisce centrali portano alle porte: ci si mette qualcosa solo se non c'è altro.
    const inMezzo = (Math.abs(x) < 34 + raggio * 0.5 && Math.abs(z) > 60) || (Math.abs(z) < 34 + raggio * 0.5 && Math.abs(x) > 60);
    giri.push({ x: Math.round(x), z: Math.round(z), v: (inMezzo ? 1000 : 0) + (Math.hypot(x, z) < 50 ? 400 : 0) - Math.hypot(x, z) + z * 0.2 });
  }
  giri.sort((a, b) => a.v - b.v);
  return giri.find((p) => p.v < 900 && cose.every((c) => Math.hypot(c.x - p.x, c.z - p.z) >= (raggio + raggioDi(c)) * 0.92)) ?? null;
}

// ── Modifiche: la pagina manda solo ciò che ha cambiato, così non cancella ciò che intanto ha fatto Orb ──
type Lista = { metti: Cosa[]; togli: string[] };
export type Modifica = { id: string; nuova?: Stanza; via?: true; campi?: Cosa; mobili?: Lista; oggetti?: Lista };
const uguali = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
function lista(prima: Cosa[], dopo: Cosa[], k: string): Lista | undefined {
  const vecchi = new Map(prima.map((x) => [x[k], x])), ids = new Set(dopo.map((x) => x[k]));
  const metti = dopo.filter((x) => !uguali(vecchi.get(x[k]), x)), togli = prima.filter((x) => !ids.has(x[k])).map((x) => String(x[k]));
  return metti.length || togli.length ? { metti, togli } : undefined;
}
export function differenze(prima: Stanza[], dopo: Stanza[]): Modifica[] {
  const vecchie = new Map(prima.map((s) => [s.id, s])), ids = new Set(dopo.map((s) => s.id));
  const out: Modifica[] = prima.filter((s) => !ids.has(s.id)).map((s) => ({ id: s.id, via: true as const }));
  for (const s of dopo) {
    const v = vecchie.get(s.id);
    if (!v) { out.push({ id: s.id, nuova: s }); continue; }
    if (v === s) continue;
    const campi: Cosa = {};
    for (const k of Object.keys(s)) if (k !== 'furniture' && k !== 'builtObjects' && k !== 'id' && !uguali(v[k], s[k])) campi[k] = s[k];
    const m: Modifica = { id: s.id, ...(Object.keys(campi).length ? { campi } : {}) };
    const mobili = lista(v.furniture, s.furniture, 'instanceId'), oggetti = lista(v.builtObjects, s.builtObjects, 'id');
    if (mobili) m.mobili = mobili;
    if (oggetti) m.oggetti = oggetti;
    if (m.campi || mobili || oggetti) out.push(m);
  }
  return out;
}
function applicaLista(l: Cosa[], m: Lista | undefined, k: string): Cosa[] {
  if (!m) return l;
  const nuovi = new Map(m.metti.map((x) => [x[k], x])), via = new Set(m.togli);
  const out = l.filter((x) => !via.has(String(x[k]))).map((x) => { const n = nuovi.get(x[k]); nuovi.delete(x[k]); return n ? { ...x, ...n } : x; });
  return [...out, ...nuovi.values()];
}
export function applica(stanze: Stanza[], modifiche: Modifica[]): Stanza[] {
  let out = stanze;
  for (const m of modifiche) {
    if (m.via) { out = out.filter((s) => s.id !== m.id); continue; }
    if (m.nuova) { if (!out.some((s) => s.id === m.id || (s.gridX === m.nuova!.gridX && s.gridZ === m.nuova!.gridZ))) out = [...out, m.nuova]; continue; }
    out = out.map((s) => (s.id === m.id ? { ...s, ...(m.campi ?? {}), id: s.id, furniture: applicaLista(s.furniture, m.mobili, 'instanceId'), builtObjects: applicaLista(s.builtObjects, m.oggetti, 'id') } : s));
  }
  return out;
}

/** La luna vera: 0 nuova, 0.5 piena. */
export function faseLuna(d = new Date()): { fase: number; nome: string } {
  const fase = ((((d.getTime() / 86_400_000 - 10_962.76) / 29.530588853) % 1) + 1) % 1;
  const nomi = ['luna nuova', 'luna crescente', 'primo quarto', 'gibbosa crescente', 'luna piena', 'gibbosa calante', 'ultimo quarto', 'luna calante'];
  return { fase, nome: nomi[Math.round(fase * 8) % 8] };
}

/** Un traguardo può essere lungo una pagina: sul tabellone va la prima frase. */
export const primaFrase = (t: string) => { const f = t.split(/\n|(?<=[.!?])\s/).map((x) => x.trim()).find(Boolean) ?? ''; return f.replace(/[.:]$/, ''); };

// ── Chi può leggere che cosa ──
type Detto = { role?: string; a?: string; agentName?: string; amico?: boolean };
/** A chi è scritto un messaggio della persona. Senza destinatario è per Orb. */
const destinatari = (m: Detto) => (m.a ?? 'Orb').split(', ');
const solo = (m: Detto) => { const l = destinatari(m); return l.length === 1 && !['tutti', 'gruppo'].includes(l[0]) ? l[0] : null; };
/**
 * Con chi è privato un messaggio, oltre alla persona; null se lo leggono tutti. Scritto a uno solo resta fra loro due, e così la
 * risposta. Se da quando ha parlato l'ultima volta gli è arrivato anche solo un messaggio privato, la risposta si tiene privata:
 * meglio nascondere una frase di troppo che raccontarne una.
 */
export function privatoCon(l: Detto[], i: number): string | null {
  const m = l[i]; if (m.amico) return null; if (m.role === 'user') return solo(m);
  const chi = m.agentName ?? 'Orb'; let ultimo: string | null | undefined;
  for (let j = i - 1; j >= 0; j--) {
    const x = l[j]; if (x.amico) continue;
    if (x.role !== 'user') { if ((x.agentName ?? 'Orb') === chi && ultimo !== undefined) break; continue; }
    if (!destinatari(x).includes(chi) && !destinatari(x).includes('tutti')) continue;
    const s = solo(x); if (s) return s; ultimo ??= null;
  }
  return null;
}
/** I messaggi di una chat che `chi` può sapere: quelli di tutti, e i suoi. */
export const visibiliA = <T extends Detto>(l: T[], chi: string): T[] => l.filter((_, i) => { const p = privatoCon(l, i); return !p || p === chi; });
/** Lo si dice a chi riceve il messaggio, perché si regoli. */
export const IN_PRIVATO = "[In privato: l'Architetto lo scrive solo a te, e la tua risposta la legge solo lui. Gli altri non vedono né la domanda né la risposta. Non raccontarla, a meno che te lo chieda lui.]";
export const DAVANTI_A_TUTTI = "[Davanti a tutti: l'Architetto lo scrive a più persone, e la tua risposta la leggono anche loro.]";
