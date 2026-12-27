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

function apri(progetto: string) {
  fs.mkdirSync(cartella(progetto), { recursive: true });
  const d = new Database(path.join(cartella(progetto), 'orb-memory.db'));
  d.exec(`CREATE TABLE IF NOT EXISTS ricordi (
    id INTEGER PRIMARY KEY AUTOINCREMENT, argomento TEXT NOT NULL DEFAULT '', contenuto TEXT NOT NULL, fonte TEXT NOT NULL, creato TEXT NOT NULL, vettore TEXT
  );
  CREATE TABLE IF NOT EXISTS errors (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, message TEXT NOT NULL, context TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS turn_metrics (id INTEGER PRIMARY KEY AUTOINCREMENT, model TEXT NOT NULL, duration_ms INTEGER NOT NULL, input_chars INTEGER NOT NULL, output_chars INTEGER NOT NULL, fallback INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);`);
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

/** Il vettore del testo, se Ollama è acceso. Breve apposta: un ricordo non deve bloccare il turno. */
async function vettore(testo: string): Promise<number[] | null> {
  try {
    const r = await fetch(`${process.env.ORB_EMBEDDING_URL || 'http://127.0.0.1:11434'}/api/embed`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({ model: process.env.ORB_EMBEDDING_MODEL || 'nomic-embed-text:latest', input: testo.slice(0, 4000) }),
    });
    const v = r.ok ? ((await r.json()) as { embeddings?: number[][] }).embeddings?.[0] : null;
    return Array.isArray(v) ? v : null;
  } catch { return null; }
}
function vicinanza(a: number[], b: number[]) {
  let p = 0, aa = 0, bb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { p += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
  return aa && bb ? p / (Math.sqrt(aa) * Math.sqrt(bb)) : 0;
}
const parole = (t: string) => [...new Set(t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((x) => x.length > 2))];

/** Salva un ricordo. Se ce n'è già uno uguale, o con lo stesso argomento, quello nuovo lo sostituisce. */
export async function ricorda(contenuto: string, fonte: string, argomento = ''): Promise<{ id: number; sostituito: boolean } | null> {
  const testo = String(contenuto ?? '').trim().slice(0, 2000), tema = String(argomento ?? '').trim().slice(0, 80);
  if (!testo) return null;
  const qui = progettoAttivo(), v = await vettore(`${tema} ${testo}`); if (qui !== progettoAttivo()) return null; // hanno aperto un altro progetto: non è di qui
  return db().transaction(() => {
    const tolti = db().prepare("DELETE FROM ricordi WHERE lower(contenuto)=lower(?) OR (?<>'' AND lower(argomento)=lower(?))").run(testo, tema, tema).changes;
    const { lastInsertRowid } = db().prepare('INSERT INTO ricordi(argomento,contenuto,fonte,creato,vettore) VALUES(?,?,?,?,?)').run(tema, testo, fonte.slice(0, 80), new Date().toISOString(), v ? JSON.stringify(v) : null);
    db().prepare('DELETE FROM ricordi WHERE id NOT IN (SELECT id FROM ricordi ORDER BY id DESC LIMIT ?)').run(MAX_RICORDI);
    return { id: Number(lastInsertRowid), sostituito: tolti > 0 };
  })();
}

/** Per significato quando si può, per parole sempre: un ricordo salvato a Ollama spento non deve sparire. */
export async function cercaRicordi(domanda: string, quanti = 8): Promise<Ricordo[]> {
  const righe = db().prepare(`SELECT ${CAMPI}, vettore FROM ricordi`).all() as Array<Ricordo & { vettore: string | null }>;
  const cerco = parole(domanda);
  if (!righe.length || !cerco.length) return [];
  const v = righe.some((r) => r.vettore) ? await vettore(domanda) : null;
  return righe.map(({ vettore: suo, ...r }) => {
    const sue = parole(`${r.argomento} ${r.contenuto}`);
    const uguali = cerco.filter((p) => sue.some((s) => s === p || (p.length > 4 && s.startsWith(p.slice(0, -1))))).length / cerco.length;
    const senso = v && suo ? vicinanza(v, JSON.parse(suo)) : 0;
    return { r, punti: Math.max(uguali, senso > 0.55 ? senso : 0) };
  }).filter((x) => x.punti > 0).sort((a, b) => b.punti - a.punti || b.r.id - a.r.id).slice(0, quanti).map((x) => x.r);
}

export const elencoRicordi = (quanti = 200) => db().prepare(`SELECT ${CAMPI} FROM ricordi ORDER BY id DESC LIMIT ?`).all(quanti) as Ricordo[];
/** Gli ultimi ricordi, per il contesto di ogni turno. */
export const ricordiInBreve = (quanti = 15) => elencoRicordi(quanti).reverse().map((r) => `- ${r.argomento ? `${r.argomento}: ` : ''}${r.contenuto.replace(/\s+/g, ' ').slice(0, 300)} (${r.fonte}, ${r.creato.slice(0, 10)})`).join('\n');
export const eliminaRicordo = (id: number) => db().prepare('DELETE FROM ricordi WHERE id=?').run(id).changes > 0;
export async function modificaRicordo(id: number, contenuto: string): Promise<boolean> {
  const testo = String(contenuto ?? '').trim().slice(0, 2000);
  if (!testo) return false;
  const qui = progettoAttivo(), v = await vettore(testo); if (qui !== progettoAttivo()) return false;
  return db().prepare('UPDATE ricordi SET contenuto=?, vettore=? WHERE id=?').run(testo, v ? JSON.stringify(v) : null, id).changes > 0;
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
  try { righe = d.prepare(`SELECT ${CAMPI}, vettore FROM ricordi ORDER BY id`).all(); } finally { d.close(); }
  db().transaction(() => {
    db().exec('DELETE FROM ricordi');
    const metti = db().prepare('INSERT INTO ricordi(id,argomento,contenuto,fonte,creato,vettore) VALUES(@id,@argomento,@contenuto,@fonte,@creato,@vettore)');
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
