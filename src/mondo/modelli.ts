/**
 * I modelli 3D scritti da un'AI: il formato, il prompt da darle e il controllo di ciò che risponde.
 * Lo usano sia il server sia la pagina. Un modello è un elenco di pezzi semplici, gli stessi con cui
 * sono fatti gli arredi dell'isola: per questo uno nuovo non stona con quelli di serie.
 */
export const FORME = ['cubo', 'cilindro', 'cono', 'sfera', 'sasso', 'anello'] as const;
export const MATERIALI = ['liscio', 'legno', 'corteccia', 'pietra', 'metallo', 'stoffa', 'tappeto', 'foglia', 'intonaco', 'ceramica', 'perline', 'paglia', 'feltro', 'terriccio'] as const;
export type Pezzo = {
  f: (typeof FORME)[number]; /** Misure in metri: dipendono dalla forma. */ d: number[]; /** x, y, z in metri. */ p: [number, number, number];
  /** Il nome della parte a cui appartiene: serve a muoverla. */ n?: string;
  c: string; m?: (typeof MATERIALI)[number]; /** Rotazione in gradi. */ g?: [number, number, number]; /** Bordi arrotondati, solo cubo. */ r?: number; /** Superficie lucida, o che fa luce. */ s?: 'lucido' | 'luce';
};
export const MOVIMENTI = ['gira', 'oscilla', 'sale', 'pulsa', 'lampeggia', 'apre', 'sposta', 'passa'] as const, SUONI_USO = ['campana', 'click', 'pop', 'magia', 'tamburo', 'motore', 'successo', 'errore'] as const;
export type SuonoUso = (typeof SUONI_USO)[number];
/** Un movimento di una parte. "apre" e "sposta" vanno in posizione e ci restano; gli altri si ripetono. */
export type Anima = { n: string; fa: (typeof MOVIMENTI)[number]; asse?: 'x' | 'y' | 'z'; /** Gradi, metri o frazione, secondo il movimento. */ quanto: number; /** Secondi per un giro, o per arrivare. */ ogni: number; /** 'sempre', 'acceso', 'uso', o l'id di un uso solo. */ quando: string; perno?: [number, number, number]; /** Solo "passa": quanti secondi aspetta prima di partire, e quanti resta in fondo. */ dopo?: number; tieni?: number };
/** Che cosa succede usandolo. Tutto dichiarato: chi disegna sceglie, non scrive codice che gira nella pagina. */
export type UsoMio = { id: string; nome: string; chiede?: string; accende?: 'si' | 'no' | 'cambia'; dice?: string[]; suona?: SuonoUso; chiama?: true; /** Uno script Python della stanza: parte davvero, e ciò che stampa si legge. */ script?: string };
export type Modello = {
  anima?: Anima[]; usi?: UsoMio[];
  id: string; nome: string; cosa: string; pezzi: Pezzo[]; raggio: number;
  /** Si comporta come un oggetto di serie: si accende come la lampada, ci si siede come sulla poltrona. */ come?: string;
  di: string; t: string;
};
export type Bozza = Pick<Modello, 'nome' | 'cosa' | 'pezzi' | 'come' | 'anima' | 'usi'>;
/** Ciò che un oggetto disegnato può saper fare, detto a parole all'AI. */
export const COME: Record<string, string> = { lamp: 'si accende e si spegne', poltrona: 'ci si siede', bed: 'ci si dorme', espresso: 'si beve qualcosa', giradischi: 'suona musica', telescopio: 'si guarda il cielo', fontana: 'si esprime un desiderio', cassetta: 'ci si lasciano biglietti', campanello: 'suonandolo arriva chi abita la stanza' };

export const MAX_PEZZI = 80, MAX_MODELLI = 60;
const LARGO = 2.6, ALTO = 4;
const MISURE: Record<Pezzo['f'], [number, number]> = { cubo: [3, 3], cilindro: [3, 3], cono: [2, 2], sfera: [1, 3], sasso: [1, 3], anello: [2, 2] };
const SINONIMI: Record<string, Pezzo['f']> = { box: 'cubo', cube: 'cubo', cylinder: 'cilindro', cil: 'cilindro', cone: 'cono', sphere: 'sfera', rock: 'sasso', torus: 'anello', ring: 'anello' };

const numero = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : NaN);
const terna = (v: unknown): [number, number, number] | null => { const l = Array.isArray(v) ? v.map(numero) : []; return l.length === 3 && l.every(Number.isFinite) ? [l[0], l[1], l[2]] : null; };
const tondo = (n: number) => Math.round(n * 1000) / 1000;

/** Un pezzo giusto, oppure il motivo per cui non lo è. */
function controlla(x: any): Pezzo | string {
  if (!x || typeof x !== 'object') return 'non è un oggetto';
  const detta = String(x.f ?? x.forma ?? x.shape ?? '').toLowerCase(), f = (SINONIMI[detta] ?? detta) as Pezzo['f'];
  if (!FORME.includes(f)) return `la forma "${detta}" non esiste`;
  const d: number[] = (Array.isArray(x.d) ? x.d : [x.d]).map(numero), [min, max] = MISURE[f];
  if (d.length < min || d.length > max || !d.every(Number.isFinite) || (d.length === 2 && f !== 'cono' && f !== 'anello')) return `${f} vuole ${min === max ? min : `${min} o ${max}`} misure in "d"`;
  // Un cilindro può finire a punta: solo i suoi raggi possono valere zero.
  if (d.some((n, i) => n < 0 || n > 5 || (n < 0.003 && !(f === 'cilindro' && i < 2))) || (f === 'cilindro' && d[0] + d[1] < 0.003)) return 'misure fuori scala: sono in metri, da 0.005 a 5';
  const p = terna(x.p); if (!p) return 'manca la posizione "p": [x, y, z]';
  if (Math.abs(p[0]) > LARGO || Math.abs(p[2]) > LARGO || p[1] < -0.5 || p[1] > ALTO) return `posizione fuori dai limiti (x e z fra -${LARGO} e ${LARGO}, y fra 0 e ${ALTO})`;
  const corto = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(String(x.c ?? '')), c = corto ? `#${corto[1]}${corto[1]}${corto[2]}${corto[2]}${corto[3]}${corto[3]}` : String(x.c ?? '');
  if (!/^#[0-9a-f]{6}$/i.test(c)) return 'il colore "c" va scritto come #a9744a';
  const g = x.g === undefined ? null : terna(x.g), r = numero(x.r);
  return { f, d: d.map(tondo), p: p.map(tondo) as Pezzo['p'], c, ...(MATERIALI.includes(x.m) ? { m: x.m } : {}), ...(g && g.some(Boolean) ? { g: g.map(tondo) as Pezzo['p'] } : {}), ...(f === 'cubo' && r > 0 ? { r: Math.min(0.5, tondo(r)) } : {}), ...(x.s === 'lucido' || x.s === 'luce' ? { s: x.s } : {}), ...(idDa(x.n) ? { n: idDa(x.n) } : {}) };
}
const idDa = (v: unknown) => (typeof v === 'string' ? v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) : ''), corto = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const SERIE: Record<Anima['fa'], [number, number, number]> = { gira: [360, -3600, 3600], oscilla: [20, 1, 180], apre: [90, -180, 180], sale: [0.1, -2, 2], sposta: [0.3, -2.5, 2.5], pulsa: [0.1, 0.01, 0.8], lampeggia: [1, 1, 1], passa: [0.8, -2.5, 2.5] };
/** Usi e movimenti: tiene ciò che sta in piedi, e dice che cosa ha scartato e perché. */
function leggiVita(d: any, pezzi: Pezzo[], avvisi: string[]): Pick<Bozza, 'anima' | 'usi'> {
  const parti = new Set(pezzi.map((p) => p.n).filter(Boolean)), usi: UsoMio[] = [], anima: Anima[] = [];
  for (const x of (Array.isArray(d.usi) ? d.usi : []).slice(0, 5)) {
    const nome = corto(x?.nome, 32), id = idDa(x?.id) || idDa(nome); if (!nome || !id || usi.some((q) => q.id === id)) { avvisi.push('Un uso scartato: vuole un "nome" suo.'); continue; }
    const script = typeof x.script === 'string' && /^[\w./ -]+\.py$/.test(x.script) && !x.script.includes('..') ? x.script.replace(/^\.?\//, '') : ''; if (x.script && !script) avvisi.push(`"${nome}": lo script dev'essere un file .py della cartella condivisa.`);
    const u: UsoMio = { id, nome, ...(x.chiede ? { chiede: corto(x.chiede, 40) } : {}), ...(['si', 'no', 'cambia'].includes(x.accende) ? { accende: x.accende } : x.accende === true ? { accende: 'cambia' as const } : {}), ...(x.dice ? { dice: (Array.isArray(x.dice) ? x.dice : [x.dice]).map((t: unknown) => corto(t, 280)).filter(Boolean).slice(0, 12) } : {}), ...(SUONI_USO.includes(x.suona) ? { suona: x.suona } : {}), ...(x.chiama ? { chiama: true as const } : {}), ...(script ? { script } : {}) };
    usi.push(u);
  }
  for (const x of (Array.isArray(d.anima) ? d.anima : []).slice(0, 10)) {
    const n = idDa(x?.n), fa = String(x?.fa ?? '') as Anima['fa']; if (!MOVIMENTI.includes(fa)) { avvisi.push(`Movimento "${corto(x?.fa, 20)}" sconosciuto: ${MOVIMENTI.join(', ')}.`); continue; } if (!parti.has(n)) { avvisi.push(`Il movimento "${fa}" vuole muovere "${n || '?'}", ma nessun pezzo ha "n":"${n || '...'}".`); continue; }
    const [base, min, max] = SERIE[fa], q = numero(x.quanto), o = numero(x.ogni), quando = idDa(x.quando) || 'sempre', p = x.perno === undefined ? null : terna(x.perno); if (!['sempre', 'acceso', 'uso'].includes(quando) && !usi.some((u) => u.id === quando)) avvisi.push(`"quando":"${quando}" non è un uso di questo oggetto: vale come "uso".`);
    anima.push({ n, fa, ...(['x', 'y', 'z'].includes(x.asse) ? { asse: x.asse } : {}), quanto: Number.isFinite(q) && q ? Math.max(min, Math.min(max, q)) : base, ogni: Number.isFinite(o) ? Math.max(0.15, Math.min(60, o)) : fa === 'gira' ? 3 : 1, quando: ['sempre', 'acceso', 'uso'].includes(quando) || usi.some((u) => u.id === quando) ? quando : 'uso', ...(p ? { perno: p } : {}), ...(fa === 'passa' ? { dopo: Math.max(0, Math.min(30, numero(x.dopo) || 0)), tieni: Math.max(0, Math.min(30, numero(x.tieni) || 0)) } : {}) });
  }
  if (anima.some((a) => a.quando !== 'sempre') && !usi.length && !d.come) avvisi.push('Ha movimenti che partono usandolo, ma nessun uso: aggiungi "usi".');
  return { ...(anima.length ? { anima } : {}), ...(usi.length ? { usi } : {}) };
}
/** Che cosa sa fare davvero, in una riga: lo legge chi l'ha appena fatto. */
export function cosaFa(m: Pick<Bozza, 'anima' | 'usi' | 'come'>): string {
  const a = (m.anima ?? []).map((x) => `${x.n} ${x.fa} (${x.quando})`), u = (m.usi ?? []).map((x) => `«${x.nome}»: ${[x.accende && 'accende e spegne', x.script && `lancia ${x.script}`, x.dice && 'dice una frase', x.suona && `suona ${x.suona}`, x.chiama && 'chiama chi abita la stanza', (m.anima ?? []).some((y) => y.quando === 'uso' || y.quando === x.id) && 'muove le sue parti'].filter(Boolean).join(', ') || 'NON FA NIENTE'}`);
  return [a.length ? `Si muove: ${a.join('; ')}.` : '', u.length ? `Usi: ${u.join('; ')}.` : m.come ? `Funziona come: ${COME[m.come] ?? m.come}.` : ''].filter(Boolean).join(' ');
}
const VITA = `"anima" muove le parti: dai lo stesso "n" ai pezzi che si muovono insieme, poi {"n":"pala","fa":"gira","asse":"z","quanto":360,"ogni":2,"quando":"sempre"}. "fa": gira e oscilla (gradi), sale (metri, su e giù), pulsa (0.1 = 10%), lampeggia; apre (gradi) e sposta (metri) arrivano e restano, per sportelli, coperchi, cassetti; passa (metri) scorre una volta come su un nastro, con "dopo" (secondi di attesa) e "tieni" (secondi in fondo). "ogni": secondi. "quando": sempre, acceso, uso, o il nome di un uso. "perno" [x,y,z] facoltativo: il punto attorno a cui gira, per uno sportello il cardine.
"usi" è ciò che si può farci, da 1 a 5: {"nome":"Accendi","accende":"cambia","suona":"click"}. In un uso: "accende" si, no o cambia; "dice" una frase o un elenco, ne esce una a caso; "suona" ${SUONI_USO.join(', ')}; "chiama":true fa venire chi abita la stanza; "script":"agenti/nome/file.py" lancia quello script Python vero e mostra ciò che stampa; "chiede":"che cosa scrivere" fa scrivere una riga, che lo script trova in sys.argv[1] (non può usare input()).`;

/** Gli oggetti {...} completi dentro un testo: servono quando la risposta è stata tagliata a metà. */
function interi(testo: string): any[] {
  const out: any[] = [];
  for (const m of testo.matchAll(/\{[^{}]*\}/g)) try { const x = JSON.parse(m[0]); if (x.f || x.shape || x.forma) out.push(x); } catch { /* pezzo rotto */ }
  return out;
}
/** Legge la risposta di un'AI, anche con parole intorno, in un blocco di codice o tagliata. */
export function leggiModello(testo: string): { bozza?: Bozza; avvisi: string[] } {
  const pulito = String(testo ?? '').replace(/[\u201c\u201d]/g, '"').replace(/\u00a0/g, ' '), avvisi: string[] = [];
  const da = pulito.indexOf('{'), a = pulito.lastIndexOf('}');
  if (da < 0) return { avvisi: ['Qui non c\'è un modello: la risposta deve contenere un JSON con "pezzi".'] };
  let d: any = null;
  try { d = JSON.parse(pulito.slice(da, a + 1).replace(/,\s*([\]}])/g, '$1')); } catch { /* si prova a salvare i pezzi interi */ }
  if (!d || typeof d !== 'object' || !Array.isArray(d.pezzi)) {
    const pezzi = interi(pulito); if (!pezzi.length) return { avvisi: ['Non trovo l\'elenco "pezzi". Chiedile di rispondere solo con il JSON.'] };
    const campo = (k: string) => new RegExp(`"${k}"\\s*:\\s*"([^"]*)"`).exec(pulito)?.[1];
    d = { nome: campo('nome'), cosa: campo('cosa'), come: campo('come'), pezzi }; avvisi.push(`La risposta era rotta o tagliata: ho tenuto i ${pezzi.length} pezzi interi.`);
  }
  const pezzi: Pezzo[] = [];
  (d.pezzi as unknown[]).slice(0, MAX_PEZZI).forEach((x, i) => { const r = controlla(x); if (typeof r === 'string') avvisi.push(`Pezzo ${i + 1} scartato: ${r}.`); else pezzi.push(r); });
  if (d.pezzi.length > MAX_PEZZI) avvisi.push(`Ho usato i primi ${MAX_PEZZI} pezzi su ${d.pezzi.length}.`);
  if (!pezzi.length) return { avvisi: avvisi.length ? avvisi : ['Il modello non ha nessun pezzo.'] };
  const testoDi = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  return { bozza: { nome: testoDi(d.nome, 40) || 'Oggetto nuovo', cosa: testoDi(d.cosa, 140), pezzi, ...(Object.hasOwn(COME, String(d.come)) ? { come: String(d.come) } : {}), ...leggiVita(d, pezzi, avvisi) }, avvisi };
}

/** Quanto è largo, profondo e alto, in metri. */
export function misure(pezzi: Pezzo[]): { largo: number; fondo: number; alto: number } {
  let x = 0, z = 0, y = 0;
  for (const p of pezzi) { const [a, b, c] = p.d, mx = p.f === 'cubo' ? a / 2 : p.f === 'cilindro' ? Math.max(a, b) : p.f === 'anello' ? a + b : a, mz = p.f === 'cubo' ? c / 2 : p.f === 'anello' ? b : p.f === 'cilindro' ? Math.max(a, b) : c ?? a, su = p.f === 'cubo' || p.f === 'cono' ? b : p.f === 'cilindro' ? c : b ?? a; x = Math.max(x, Math.abs(p.p[0]) + mx); z = Math.max(z, Math.abs(p.p[2]) + mz); y = Math.max(y, p.p[1] + su); }
  return { largo: x * 2, fondo: z * 2, alto: y };
}
/** Quanto spazio occupa a terra, in unità di stanza. */
export function ingombro(pezzi: Pezzo[]): number {
  const m = Math.max(...pezzi.map((x) => { const largo = x.f === 'cubo' ? Math.hypot(x.d[0], x.d[2]) / 2 : x.f === 'cilindro' ? Math.max(x.d[0], x.d[1]) : x.f === 'anello' ? x.d[0] + x.d[1] : x.f === 'cono' ? x.d[0] : Math.max(x.d[0], x.d[2] ?? x.d[0]); return Math.hypot(x.p[0], x.p[2]) + largo; }));
  return Math.round(Math.max(14, Math.min(110, (m * 0.85) / 0.015)));
}
const riga = (x: Pezzo) => JSON.stringify(x);
export const inTesto = (b: { nome: string; cosa: string; come?: string; anima?: Anima[]; usi?: UsoMio[]; pezzi: Pezzo[] }) => `{"nome":${JSON.stringify(b.nome)},"cosa":${JSON.stringify(b.cosa)},${b.come ? `"come":"${b.come}",` : ''}${b.usi?.length ? `"usi":${JSON.stringify(b.usi)},` : ''}${b.anima?.length ? `"anima":${JSON.stringify(b.anima)},` : ''}"pezzi":[\n${b.pezzi.map(riga).join(',\n')}\n]}`;

/** Il prompt da dare a un'AI qualsiasi. Con `attuale` le si chiede di rifare un modello che c'è già. */
export function promptModello(o: { nome: string; richiesta: string; attuale?: { nome: string; cosa: string; pezzi: Pezzo[]; anima?: Anima[]; usi?: UsoMio[] }; /** L'oggetto è di serie: ciò che fa resta com'è. */ diSerie?: boolean; nota?: string }): string {
  return `${o.attuale ? `Ridisegna questo oggetto 3D di un gioco: "${o.attuale.nome}" (${o.attuale.cosa})` : `Disegna un oggetto 3D per un gioco: ${o.nome ? `"${o.nome}"` : 'scegli tu il nome'}.`}
${o.richiesta.trim() ? `${o.attuale ? 'Cosa cambiare' : 'Come deve essere'}: ${o.richiesta.trim()}` : o.attuale ? 'Rendilo più bello e più ricco di dettagli, ma riconoscibile.' : 'Fallo bello e ricco di dettagli.'}

Rispondi SOLO con un JSON, senza spiegazioni e senza usare strumenti:
{"nome":"...","cosa":"una frase che dice cos'è",${o.diSerie ? '' : '"come":"...",'}"pezzi":[{"f":"cubo","d":[1.2,0.06,0.6],"p":[0,0.7,0],"c":"#a9744a","m":"legno","r":0.02}, ...]}

Il gioco è un'isola in stile cartone morbido e caldo: forme piene, bordi arrotondati, colori vivi. Una persona è alta 1.3 metri.
Ogni pezzo:
- "f" forma e "d" misure in metri: cubo [larghezza, altezza, profondità]; cilindro [raggio sopra, raggio sotto, altezza]; cono [raggio, altezza]; sfera [raggio] o [rx, ry, rz]; sasso [raggio] o [rx, ry, rz], a facce, va bene anche per le chiome; anello [raggio, spessore], in piedi e rivolto verso z.
- "p" posizione [x, y, z] in metri. Terra a y = 0, fronte verso +z, oggetto centrato su x = 0 e z = 0. Per cubo, cilindro e cono y è la BASE del pezzo; per sfera, sasso e anello è il CENTRO.
- "c" colore #rrggbb. "m" materiale: ${MATERIALI.join(', ')}.
- facoltativi: "g" rotazione in gradi [x, y, z] intorno al centro del pezzo; "r" raggio dei bordi (solo cubo); "s" "lucido" per vetro e smalto, "luce" per ciò che si illumina.
${o.diSerie ? '' : `"come" è facoltativo, dice cosa ci si fa: ${Object.entries(COME).map(([k, v]) => `${k} (${v})`).join(', ')}.\n${VITA}\nUsi e movimenti metti quelli che hanno senso per questo oggetto.\n`}
Regole: da 12 a 45 pezzi, ognuno appoggiato o attaccato a un altro, niente che galleggia. Larghezza al massimo 2 metri, altezza 3. Prima la struttura, poi i dettagli che lo fanno riconoscere. Scrivi un pezzo per riga, senza commenti.${o.nota ? `\n${o.nota}` : ''}${o.attuale ? `\n\nCom'è fatto adesso:\n${inTesto(o.attuale)}` : ''}`;
}

/** Lo stesso formato in poche righe: lo riceve chi prova a costruire qualcosa che non c'è, e solo in quel momento. */
export const formatoBreve = (): string => `Ripeti "costruisci" con lo stesso oggetto e in "testo" solo questo JSON:
{"cosa":"una frase","usi":[{"nome":"Accendi","accende":"cambia","suona":"motore"}],"anima":[{"n":"pala","fa":"gira","asse":"z","ogni":1,"quando":"acceso"}],"pezzi":[{"f":"cubo","d":[0.6,0.5,0.6],"p":[0,0,0],"c":"#a9744a","m":"legno"},{"f":"cubo","d":[0.1,0.9,0.03],"p":[0,0.6,0.35],"c":"#e0733d","n":"pala"}]}
Misure in metri, terra a y=0, fronte verso +z, tutto fra -2.6 e 2.6. "d": cubo [largo,alto,profondo], cilindro [raggio sopra,raggio sotto,alto], cono [raggio,alto], sfera o sasso [raggio], anello [raggio,spessore]. "p" [x,y,z]: y è la base, per sfera, sasso e anello il centro. Facoltativi: "g" gradi [x,y,z], "s" "luce" o "lucido". "m": ${MATERIALI.slice(0, 10).join(', ')}.
Da 8 a 45 pezzi attaccati fra loro. Solo oggetti: le case si fanno a stanze.
${VITA}
Il disegno da solo è fermo e non fa niente: se te l'hanno chiesto perché serva a qualcosa, metti gli usi, scrivi prima lo script se ne lancia uno, e dopo PROVALO con azione "usa". Se qualcosa non si può fare così, dillo.`;

// ── Pavimenti e muri di una stanza, detti a parole ──
const COLORI: Record<string, string> = { bianc: '#f4efe4', ner: '#2f3138', ross: '#b8493f', blu: '#4668a8', azzurr: '#86bfe0', verd: '#6fa35a', giall: '#e8c15a', grigi: '#9aa3a8', marron: '#7a5236', ros: '#e2a0b0', viol: '#8a6fb8', aranci: '#dd8a4a', beige: '#e3cfa8', crem: '#f3e6cc', turches: '#4fb0a8' };
const TERRE: Array<[RegExp, string, string]> = [[/matton|cotto/, 'mattoni', '#b5694f'], [/legn|parquet|assi\b/, 'legno', '#c08d5f'], [/piastrell|ceramic/, 'ceramica', '#e6edef'], [/pietr|sass|marm|lastr/, 'pietra', '#b5bcbf'], [/parati|cart[ae]\b|righe/, 'carta', '#d8c6a0'], [/intonac/, 'intonaco', '#f2e6d0'], [/tappet|moquette|stoff/, 'tappeto', '#a8433f'], [/erba|prato/, 'erba', '#79b560'], [/sabbi/, 'sabbia', '#e8d3a0'], [/terr(a|icci)|fang/, 'terriccio', '#7a5a42']];
export const PER_MURI = ['intonaco', 'mattoni', 'legno', 'pietra', 'carta', 'ceramica'], PER_TERRA = ['legno', 'ceramica', 'mattoni', 'pietra', 'tappeto', 'erba', 'sabbia', 'terriccio'];
export const COLORE_DI = Object.fromEntries(TERRE.map(([, m, c]) => [m, c])) as Record<string, string>;
export type Finitura = { c?: string; m?: string };
/** I muri di una stanza. Una volta erano solo un colore. */
export const muriDi = (s: { [k: string]: any }): Finitura => (typeof s.muri === 'string' ? { c: s.muri } : (s.muri as Finitura) ?? {});
/**
 * I colori dell'isola sono vivaci per regola, non per richiesta: un grigio spento o un marrone fango si ravvivano quando si disegnano.
 * Restano com'erano i bianchi, i neri degli schermi, i metalli e le pietre. Il dato salvato non cambia e a nessuna AI si chiede niente.
 */
export function vivace(hex: string, m?: string, parete = false): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const duro = m === 'metallo' || m === 'pietra', neutro = s < 0.1 || d < 0.045; if (neutro && (duro || l > 0.72 || (l < 0.22 && !parete))) return hex;
  const h = neutro ? 212 : ((max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360;
  const s2 = neutro ? 0.26 : duro ? Math.min(1, s * 1.25) : s < 0.62 ? s * 0.55 + 0.3 : s, l2 = Math.min(0.86, Math.max(l, parete ? 0.4 : 0.3)), k = s2 * Math.min(l2, 1 - l2);
  return `#${[0, 8, 4].map((n) => { const q = (n + h / 30) % 12; return Math.round(255 * (l2 - k * Math.max(-1, Math.min(q - 3, 9 - q, 1)))).toString(16).padStart(2, '0'); }).join('')}`;
}
const schiara = (c: string, k: number) => `#${[1, 3, 5].map((i) => { const n = parseInt(c.slice(i, i + 2), 16); return Math.round(k > 0 ? n + (255 - n) * k : n * (1 + k)).toString(16).padStart(2, '0'); }).join('')}`;
/** "cucina e camera, muri di mattoni rossi, pavimento in legno chiaro, 2 finestre" diventa un progetto. */
export function progetto(testo: string, stanze: string[]): { stanze: string[]; muri: Finitura; pavimento: Finitura; finestre?: number } {
  const out = { stanze: [] as string[], muri: {} as Finitura, pavimento: {} as Finitura, finestre: undefined as number | undefined };
  for (const p of testo.toLowerCase().replace(/soggiorno/g, 'salotto').replace(/camera da letto|stanza da letto/g, 'camera').split(/[;,.\n]+|\s(?:e|con)\s/)) {
    if (/finestr/.test(p)) { const n = /\d/.exec(p)?.[0]; out.finestre = n ? Math.min(3, Number(n)) : /senza|nessun/.test(p) ? 0 : /\bun[a]?\b/.test(p) ? 1 : /\bdue\b/.test(p) ? 2 : 3; }
    else if (/\bmur[oi]\b|paret/.test(p)) out.muri = finitura(p, PER_MURI); else if (/paviment/.test(p)) out.pavimento = finitura(p, PER_TERRA);
    else for (const m of p.matchAll(new RegExp(`\\b(${stanze.join('|')})\\b`, 'g'))) if (out.stanze.length < 5) out.stanze.push(m[1]);
  }
  return out;
}
export function finitura(detto: string, buoni?: string[]): Finitura {
  const t = detto.toLowerCase(), hex = /#[0-9a-f]{6}\b/.exec(t)?.[0], terra = TERRE.find(([r, m]) => r.test(t) && (!buoni || buoni.includes(m))), tono = (c: string) => (/scur/.test(t) ? schiara(c, -0.38) : /chiar/.test(t) ? schiara(c, 0.35) : c);
  // "rosso" prima di "rosa": vince la radice più lunga che si trova.
  const nome = Object.keys(COLORI).filter((k) => new RegExp(`(^|[^a-zà-ù])${k}`).test(t)).sort((a, b) => b.length - a.length)[0];
  return { ...(hex || nome || terra ? { c: hex ?? tono(nome ? COLORI[nome] : terra![2]) } : {}), ...(terra ? { m: terra[1] } : {}) };
}

/** Le si chiede un oggetto da inventare? Allora le regole arrivano con la richiesta: scoprirle dopo vuol dire rifare lo script. */
export function guidaOggetti(testo: string): string {
  const cosa = /(?<!\p{L})(oggett[oi]|bottone|pulsante|macchin[ae]|macchinari\p{L}*|distributore|congegno|giocattolo|giostra|robot|interattiv\p{L}*|animat[aoie]|animazion\p{L}*|manovella|leva)(?!\p{L})/iu, fare = /(?<!\p{L})(cre\p{L}+|costru\p{L}+|disegn\p{L}+|invent\p{L}+|fa(?:i|te|mmi|temi|cci)|mett\p{L}+|aggiung\p{L}+|vogli\p{L}+|vorrei|serv\p{L}+)(?!\p{L})/iu, qui = /(?<!\p{L})(isol[ae]|mondo|stanz[ae]|laboratorio|camera|giardino|3d)(?!\p{L})/iu;
  return cosa.test(testo) && fare.test(testo) && qui.test(testo) ? `[Se è un oggetto dell'isola da inventare] Si fa con azione "costruisci": oggetto il nome, dove la stanza. ${formatoBreve()}` : '';
}
