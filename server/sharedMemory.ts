import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { cartellaDi, progettoAttivo } from './config.ts';

/**
 * I ricordi di Orb e dei suoi agenti: una tabella sola, scritta con lo strumento Ricorda.
 *
 * Prima qui c'erano otto tabelle (affermazioni, conflitti, progetti, versioni, istantanee…)
 * che si riempivano da sole con i registri dei turni, mentre di ricordi veri non ce n'era
 * nessuno: Orb non aveva modo di scriverne. La conversazione la tiene Mastra.
 */
/** Ogni progetto ha la sua memoria: ciò che si impara in uno non si ricorda in un altro. */
const cartella = (p: string) => (p === 'casa' ? path.resolve(process.env.ORB_MEMORIA_DIR || path.join('libreria', 'memoria')) : path.join(cartellaDi(p), 'memoria'));
const copie = () => (progettoAttivo() === 'casa' ? path.resolve('archivio', 'copie-memoria') : path.join(cartellaDi(progettoAttivo()), 'copie-memoria'));
const MAX_RICORDI = 2000;
const MAX_REGISTRO = 500;

const haModello = (d: Database.Database) => (d.prepare('PRAGMA table_info(ricordi)').all() as Array<{ name: string }>).some((c) => c.name === 'modello');
function apri(progetto: string) {
  fs.mkdirSync(cartella(progetto), { recursive: true });
  const d = new Database(path.join(cartella(progetto), 'orb-memory.db'));
  d.exec(`CREATE TABLE IF NOT EXISTS ricordi (
    id INTEGER PRIMARY KEY AUTOINCREMENT, argomento TEXT NOT NULL DEFAULT '', contenuto TEXT NOT NULL, fonte TEXT NOT NULL, creato TEXT NOT NULL, vettore TEXT, modello TEXT
  );
  CREATE TABLE IF NOT EXISTS errors (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, message TEXT NOT NULL, context TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS turn_metrics (id INTEGER PRIMARY KEY AUTOINCREMENT, model TEXT NOT NULL, duration_ms INTEGER NOT NULL, input_chars INTEGER NOT NULL, output_chars INTEGER NOT NULL, fallback INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);`);
  if (!haModello(d)) d.exec('ALTER TABLE ricordi ADD COLUMN modello TEXT'); // i vettori di prima non dicono chi li ha fatti: si rifanno
  return d;
}
let di = progettoAttivo(), aperto = apri(di);
/** Lascia libero il file: serve a chi deve spostarlo o cancellarlo. */
export const chiudiMemoria = () => { aperto.close(); };
/** L'archivio del progetto aperto adesso. */
function db() { if (di !== progettoAttivo()) { aperto.close(); di = progettoAttivo(); aperto = apri(di); } return aperto; }
migra();

/** Dal vecchio schema: prima una copia intera in archivio, poi si tengono solo i ricordi veri. */
function migra() {
  const c = (t: string) => Boolean(db().prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t));
  if (!c('memories')) return;
  fs.mkdirSync(copie(), { recursive: true });
  db().prepare('VACUUM INTO ?').run(path.join(copie(), `${marca()}-schema-vecchio.db`));
  db().transaction(() => {
    db().exec("INSERT INTO ricordi(argomento,contenuto,fonte,creato,vettore) SELECT kind, content, source, created_at, embedding FROM memories WHERE kind NOT LIKE 'turno%'");
    db().exec('DROP TRIGGER IF EXISTS memories_ai; DROP TRIGGER IF EXISTS memories_ad; DROP TABLE IF EXISTS memory_search');
    for (const t of ['memories', 'memory_versions', 'conflicts', 'claims', 'projects', 'project_versions', 'snapshots', 'file_versions']) db().exec(`DROP TABLE IF EXISTS ${t}`);
  })();
  db().exec('VACUUM');
}

function marca() { return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19); }

export type Ricordo = { id: number; argomento: string; contenuto: string; fonte: string; creato: string };
const CAMPI = 'id, argomento, contenuto, fonte, creato';

/**
 * Chi trasforma le parole in vettori. Con una chiave OpenRouter lo fa un modello in rete, che capisce l'italiano; senza, Ollama sul PC.
 * Se ORB_EMBEDDING_URL è scritto, si usa solo quello (è un Ollama).
 */
type Chi = { nome: string; fai: (testi: string[], domanda: boolean, ms: number) => Promise<unknown> };
function embedder(): Chi {
  const chiave = process.env.OPENROUTER_API_KEY, manda = async (url: string, corpo: unknown, ms: number, h = {}) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, signal: AbortSignal.timeout(ms), body: JSON.stringify(corpo) }); if (!r.ok) throw new Error(`embedding: ${r.status}`); return r.json() as Promise<any>; };
  if (chiave && !process.env.ORB_EMBEDDING_URL) {
    const model = process.env.ORB_EMBEDDING_MODEL || 'baai/bge-m3'; // un centesimo di dollaro ogni milione di token; in italiano sbaglia molto meno di nomic
    // I Nemotron vogliono sapere se è una domanda o una cosa da trovare.
    const segno = (t: string, d: boolean) => (/nemotron/.test(model) ? `${d ? 'query' : 'passage'}: ${t}` : t);
    return { nome: model, fai: async (testi, d, ms) => ((await manda(`${process.env.ORB_OPENROUTER_URL || 'https://openrouter.ai/api/v1'}/embeddings`, { model, input: testi.map((t) => segno(t, d)) }, ms, { Authorization: `Bearer ${chiave}` })).data as Array<{ index: number; embedding: number[] }>).sort((x, y) => x.index - y.index).map((x) => x.embedding) };
  }
  const model = process.env.ORB_EMBEDDING_MODEL || 'nomic-embed-text:latest';
  return { nome: model, fai: async (testi, _d, ms) => (await manda(`${process.env.ORB_EMBEDDING_URL || 'http://127.0.0.1:11434'}/api/embed`, { model, input: testi }, ms)).embeddings };
}
/** I vettori dei testi, o niente se il modello non risponde: un ricordo non deve bloccare il turno. */
async function vettori(testi: string[], domanda = false, ms = 8_000): Promise<number[][] | null> {
  try {
    const v = await embedder().fai(testi.map((t) => t.slice(0, 4000)), domanda, ms);
    return Array.isArray(v) && v.length === testi.length && v.every((x) => Array.isArray(x) && x.length) ? v as number[][] : null;
  } catch { return null; }
}
const vettore = async (testo: string, domanda = false, ms?: number) => (await vettori([testo], domanda, ms))?.[0] ?? null;

let rifacendo = false, riprovaDa = 0;
/** I ricordi salvati quando il modello non rispondeva, o fatti con un altro modello, prendono il loro vettore appena si può. */
export async function rifaiVettori(): Promise<number> {
  if (rifacendo || Date.now() < riprovaDa) return 0;
  rifacendo = true; let fatti = 0;
  try {
    const qui = progettoAttivo(), nome = embedder().nome;
    for (;;) {
      const righe = db().prepare('SELECT id, argomento, contenuto FROM ricordi WHERE vettore IS NULL OR modello IS NOT ? ORDER BY id DESC LIMIT 32').all(nome) as Ricordo[];
      if (!righe.length) return fatti;
      const v = await vettori(righe.map((r) => `${r.argomento} ${r.contenuto}`), false, 30_000);
      if (qui !== progettoAttivo()) return fatti;
      if (!v) { riprovaDa = Date.now() + 5 * 60_000; return fatti; } riprovaDa = 0;
      const metti = db().prepare('UPDATE ricordi SET vettore=?, modello=? WHERE id=? AND contenuto=?');
      db().transaction(() => righe.forEach((r, i) => metti.run(JSON.stringify(v[i]), nome, r.id, r.contenuto)))(); fatti += righe.length;
    }
  } catch { return fatti; /* archivio chiuso nel frattempo */ } finally { rifacendo = false; }
}

function vicinanza(a: number[], b: number[]) {
  let p = 0, aa = 0, bb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { p += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
  return aa && bb ? p / (Math.sqrt(aa) * Math.sqrt(bb)) : 0;
}
/** Parole che stanno in ogni frase: averle in comune non vuol dire niente. */
const VUOTE = new Set('che chi come cosa quale quali quando quanto quanta quanti quante dove perche per con del dello della dei degli delle dal dalla nel nella sul sulla una uno gli alla allo non sono era essere fare fai fatto piu mio mia tuo tua suo sua questo questa quello quella anche sempre solo dopo prima'.split(' '));
const parole = (t: string) => [...new Set(t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !VUOTE.has(x)))];

/** Salva un ricordo. Se ce n'è già uno uguale, o con lo stesso argomento, quello nuovo lo sostituisce. */
export async function ricorda(contenuto: string, fonte: string, argomento = ''): Promise<{ id: number; sostituito: boolean } | null> {
  const testo = String(contenuto ?? '').trim().slice(0, 2000), tema = String(argomento ?? '').trim().slice(0, 80);
  if (!testo) return null;
  const qui = progettoAttivo(), nome = embedder().nome, v = await vettore(`${tema} ${testo}`); if (qui !== progettoAttivo()) return null; // hanno aperto un altro progetto: non è di qui
  return db().transaction(() => {
    const tolti = db().prepare("DELETE FROM ricordi WHERE lower(contenuto)=lower(?) OR (?<>'' AND lower(argomento)=lower(?))").run(testo, tema, tema).changes;
    const { lastInsertRowid } = db().prepare('INSERT INTO ricordi(argomento,contenuto,fonte,creato,vettore,modello) VALUES(?,?,?,?,?,?)').run(tema, testo, fonte.slice(0, 80), new Date().toISOString(), v ? JSON.stringify(v) : null, v ? nome : null);
    db().prepare('DELETE FROM ricordi WHERE id NOT IN (SELECT id FROM ricordi ORDER BY id DESC LIMIT ?)').run(MAX_RICORDI);
    return { id: Number(lastInsertRowid), sostituito: tolti > 0 };
  })();
}

/** Da che somiglianza in su un ricordo c'entra, per i modelli misurati (orb-misura, domande in italiano). Per gli altri vale lo stacco dal ricordo di mezzo. */
const SOGLIE: Record<string, number> = { 'baai/bge-m3': 0.4 }, STACCO = 0.12;
/** Per significato quando si può, per parole sempre: un ricordo salvato col modello spento non deve sparire. */
export async function cercaRicordi(domanda: string, quanti = 8, ms?: number): Promise<Ricordo[]> {
  const cerco = parole(domanda), nome = embedder().nome, qui = progettoAttivo();
  const leggi = () => db().prepare(`SELECT ${CAMPI}, vettore, modello FROM ricordi`).all() as Array<Ricordo & { vettore: string | null; modello: string | null }>;
  let righe = leggi();
  if (!righe.length || !cerco.length) return [];
  if (righe.some((r) => !r.vettore || r.modello !== nome)) void rifaiVettori();
  // Si confrontano solo vettori dello stesso modello: due modelli diversi parlano lingue diverse.
  const v = righe.some((r) => r.vettore && r.modello === nome) ? await vettore(domanda, true, ms) : null;
  if (qui !== progettoAttivo()) return []; if (v) righe = leggi();
  const sensi = righe.map((r) => (v && r.vettore && r.modello === nome ? vicinanza(v, JSON.parse(r.vettore)) : null)), noti = sensi.filter((x): x is number => x !== null).sort((a, b) => a - b);
  // Ogni modello ha la sua scala: alcuni danno 0,5 anche a frasi che non c'entrano niente. Conta quanto uno stacca dal ricordo di mezzo.
  const fissa = SOGLIE[nome], mezzo = noti.length >= 4 ? noti[noti.length >> 1] : 0.35;
  return righe.map(({ vettore: _v, modello: _m, ...r }, i) => {
    const sue = parole(`${r.argomento} ${r.contenuto}`);
    const uguali = cerco.filter((p) => sue.some((s) => s === p || (p.length > 4 && s.startsWith(p.slice(0, -1))))).length / cerco.length;
    const senso = sensi[i] === null ? 0 : fissa ? (sensi[i]! >= fissa ? sensi[i]! : 0) : (sensi[i]! - mezzo) / (1 - mezzo);
    // Se il significato si può misurare, una parola in comune da sola non basta: deve esserci almeno metà della domanda.
    return { r, punti: (v && uguali < 0.5 && !(senso > STACCO) ? 0 : uguali * 0.3) + (senso > STACCO ? senso : 0) };
  }).filter((x) => x.punti > 0).sort((a, b) => b.punti - a.punti || b.r.id - a.r.id).slice(0, quanti).map((x) => x.r);
}

export const elencoRicordi = (quanti = 200) => db().prepare(`SELECT ${CAMPI} FROM ricordi ORDER BY id DESC LIMIT ?`).all(quanti) as Ricordo[];
const riga = (r: Ricordo) => `- ${r.argomento ? `${r.argomento}: ` : ''}${r.contenuto.replace(/\s+/g, ' ').slice(0, 300)} (${r.fonte}, ${r.creato.slice(0, 10)})`;
/** Per il contesto di ogni turno: i ricordi che c'entrano con la richiesta, anche vecchi, e poi gli ultimi. */
export async function ricordiInBreve(richiesta = '', quanti = 15): Promise<string> {
  const vicini = richiesta.trim() ? await cercaRicordi(richiesta.slice(0, 600), 6, 2_500) : [], ultimi = elencoRicordi(quanti).filter((r) => !vicini.some((x) => x.id === r.id)).slice(0, quanti - vicini.length).reverse();
  return [...ultimi, ...vicini.reverse()].map(riga).join('\n');
}
export const eliminaRicordo = (id: number) => db().prepare('DELETE FROM ricordi WHERE id=?').run(id).changes > 0;
export async function modificaRicordo(id: number, contenuto: string): Promise<boolean> {
  const testo = String(contenuto ?? '').trim().slice(0, 2000);
  if (!testo) return false;
  const qui = progettoAttivo(), nome = embedder().nome, tema = (db().prepare('SELECT argomento FROM ricordi WHERE id=?').get(id) as Ricordo | undefined)?.argomento ?? '', v = await vettore(`${tema} ${testo}`); if (qui !== progettoAttivo()) return false;
  return db().prepare('UPDATE ricordi SET contenuto=?, vettore=?, modello=? WHERE id=?').run(testo, v ? JSON.stringify(v) : null, v ? nome : null, id).changes > 0;
}

/** Copie della memoria che si possono davvero ripristinare: sono il database intero. */
export function copiaMemoria(nota = 'manuale'): string {
  fs.mkdirSync(copie(), { recursive: true });
  let nome = `${marca()}-${nota.replace(/[^\w-]/g, '').slice(0, 30)}`;
  for (let i = 2; fs.existsSync(path.join(copie(), `${nome}.db`)); i++) nome = `${nome.replace(/_\d+$/, '')}_${i}`;
  db().prepare('VACUUM INTO ?').run(path.join(copie(), `${nome}.db`));
  return nome;
}
export function elencoCopie(): Array<{ nome: string; quando: number; ricordi: number }> {
  if (!fs.existsSync(copie())) return [];
  return fs.readdirSync(copie()).filter((f) => f.endsWith('.db')).flatMap((f) => {
    try {
      const file = path.join(copie(), f), d = new Database(file, { readonly: true });
      if (d.prepare("SELECT 1 FROM sqlite_master WHERE name='memories'").get()) { d.close(); return []; } // vecchio schema: resta su disco ma non si può ripristinare
      try { return [{ nome: f.slice(0, -3), quando: fs.statSync(file).mtimeMs, ricordi: (d.prepare('SELECT count(*) n FROM ricordi').get() as { n: number }).n }]; } finally { d.close(); }
    } catch { return []; } // file rovinato
  }).sort((a, b) => b.quando - a.quando);
}
export function ripristinaCopia(nome: string): { ricordi: number; prima: string } {
  const file = path.join(copie(), `${nome}.db`);
  if (!elencoCopie().some((c) => c.nome === nome)) throw new Error('questa copia non esiste');
  // Prima si salva lo stato di adesso: anche un ripristino sbagliato si può annullare.
  const prima = copiaMemoria('prima-del-ripristino');
  const d = new Database(file, { readonly: true });
  let righe: any[];
  try { righe = d.prepare(`SELECT ${CAMPI}, vettore, ${haModello(d) ? 'modello' : 'NULL AS modello'} FROM ricordi ORDER BY id`).all(); } finally { d.close(); }
  db().transaction(() => {
    db().exec('DELETE FROM ricordi');
    const metti = db().prepare('INSERT INTO ricordi(id,argomento,contenuto,fonte,creato,vettore,modello) VALUES(@id,@argomento,@contenuto,@fonte,@creato,@vettore,@modello)');
    for (const r of righe) metti.run(r);
  })();
  return { ricordi: righe.length, prima };
}

/** Copia il database in `dove` e svuota la mente. Restano solo i tempi dei modelli. */
export function archiviaMemoria(dove: string): string {
  fs.mkdirSync(dove, { recursive: true });
  const copia = path.join(dove, 'orb-memory.db');
  db().prepare('VACUUM INTO ?').run(copia);
  db().exec('DELETE FROM ricordi; DELETE FROM errors;');
  return copia;
}

export function recordSharedError(source: string, message: string, context = '') {
  db().prepare('INSERT INTO errors(source,message,context,created_at) VALUES(?,?,?,?)').run(source, message.slice(0, 1000), context.slice(0, 2000), new Date().toISOString());
  db().prepare('DELETE FROM errors WHERE id <= (SELECT max(id) FROM errors) - ?').run(MAX_REGISTRO);
}
export const listSharedErrors = () => db().prepare('SELECT * FROM errors ORDER BY id DESC LIMIT 50').all();
export function recordMetric(model: string, durationMs: number, inputChars: number, outputChars: number, fallback = false) {
  db().prepare('INSERT INTO turn_metrics(model,duration_ms,input_chars,output_chars,fallback,created_at) VALUES(?,?,?,?,?,?)').run(model, Math.round(durationMs), inputChars, outputChars, fallback ? 1 : 0, new Date().toISOString());
  db().prepare('DELETE FROM turn_metrics WHERE id <= (SELECT max(id) FROM turn_metrics) - ?').run(MAX_REGISTRO);
}
export const listMetrics = () => db().prepare('SELECT * FROM turn_metrics ORDER BY id DESC LIMIT 50').all();
