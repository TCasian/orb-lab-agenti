import fs from 'fs';
import path from 'path';
import { gunzipSync } from 'zlib';

/**
 * GitHub in sola lettura: cercare, guardare, leggere e scaricare progetti pubblici.
 * Nessuna chiave e nessun `git`: si parla solo con api.github.com e codeload.github.com.
 * Ciò che si scarica è testo sul disco: non viene eseguito niente, e per lanciarlo
 * serve sempre il sì dell'Architetto (vedi esecuzioni.ts).
 */
const API = 'https://api.github.com';
const MAX_COMPRESSO = 40_000_000;
const MAX_APERTO = 150_000_000;
const MAX_FILE = 4000;

export const nomeRepo = (v: unknown): string => {
  const m = String(v ?? '').trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/\.git$/i, '').match(/^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})(?:\/|$|[?#])/);
  if (!m || /^\.+$/.test(m[2])) throw new Error('scrivi il progetto come "autore/nome", per esempio pallets/flask');
  return `${m[1]}/${m[2]}`;
};

async function chiedi(url: string, signal?: AbortSignal, accept = 'application/vnd.github+json'): Promise<Response> {
  const r = await fetch(url, { headers: { Accept: accept, 'User-Agent': 'OrbLab/1.0' }, signal: AbortSignal.any([AbortSignal.timeout(60_000), ...(signal ? [signal] : [])]) });
  if (r.ok) return r;
  if (r.status === 404) throw new Error('non esiste, oppure è privato. Controlla il nome con azione "cerca"');
  if (r.status === 403 || r.status === 429) {
    const min = Math.max(1, Math.ceil((Number(r.headers.get('x-ratelimit-reset')) * 1000 - Date.now()) / 60_000)) || 60;
    throw new Error(`GitHub ha esaurito le richieste gratuite: riprova fra ${min} minuti. Scaricare un progetto funziona lo stesso`);
  }
  throw new Error(`GitHub ha risposto ${r.status}`);
}

async function corpo(r: Response, max: number): Promise<Buffer> {
  const pezzi: Uint8Array[] = []; let letti = 0;
  if (r.body) for await (const p of r.body as any) { letti += p.length; if (letti > max) throw new Error(`troppo grande (oltre ${Math.round(max / 1e6)} MB)`); pezzi.push(p); }
  return Buffer.concat(pezzi);
}
const taglia = (t: string, max: number) => (t.length > max ? `${t.slice(0, max)}\n… (tagliato)` : t);

export async function cercaRepo(query: string, signal?: AbortSignal): Promise<string> {
  if (!query.trim()) throw new Error('scrivi cosa cercare in "query"');
  const trova = async (q: string) => (await chiedi(`${API}/search/repositories?per_page=6&q=${encodeURIComponent(q)}`, signal)).json() as any;
  const parole = query.slice(0, 200).trim().split(/\s+/);
  let d = await trova(parole.join(' '));
  // GitHub vuole TUTTE le parole: una frase intera non trova quasi mai niente. Si riprova con le più lunghe.
  if (!d.items?.length && parole.length > 2) d = await trova([...parole].filter((x) => !/^(python|library|the|for|and|with|small|simple|tool)$/i.test(x)).sort((a, b) => b.length - a.length).slice(0, 2).join(' ') || parole.slice(0, 2).join(' '));
  if (!d.items?.length) return 'Nessun progetto trovato. Usa meno parole, in inglese.';
  return d.items.map((x: any) => `${x.full_name} — ${taglia(String(x.description ?? 'senza descrizione'), 160)} (${x.language ?? '?'}, ${x.stargazers_count} stelle, aggiornato ${String(x.pushed_at).slice(0, 10)}, licenza ${x.license?.spdx_id ?? 'nessuna'})`).join('\n');
}

export async function guardaRepo(repo: string, signal?: AbortSignal): Promise<string> {
  const base = `${API}/repos/${nomeRepo(repo)}`;
  const [albero, readme] = await Promise.all([
    chiedi(`${base}/git/trees/HEAD?recursive=1`, signal).then((r) => r.json() as any),
    chiedi(`${base}/readme`, signal, 'application/vnd.github.raw').then((r) => corpo(r, 2_000_000)).then(String).catch(() => '(nessun README)'),
  ]);
  const file = (albero.tree ?? []).filter((x: any) => x.type === 'blob').map((x: any) => x.path as string);
  return `File (${file.length}):\n${file.slice(0, 120).join('\n')}${file.length > 120 ? '\n…' : ''}\n\nREADME:\n${taglia(readme, 5000)}`;
}

export async function leggiFileRepo(repo: string, percorso: string, signal?: AbortSignal): Promise<string> {
  const via = String(percorso ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!via || via.split('/').includes('..')) throw new Error('scrivi in "percorso" un file del progetto, per esempio src/main.py');
  const r = await chiedi(`${API}/repos/${nomeRepo(repo)}/contents/${via.split('/').map(encodeURIComponent).join('/')}`, signal, 'application/vnd.github.raw');
  const b = await corpo(r, 5_000_000);
  if (b.subarray(0, 8000).includes(0)) throw new Error('è un file binario, non si legge come testo');
  return taglia(b.toString('utf8'), 12_000);
}

/** Un nome che Windows accetta e che non esce dalla cartella; altrimenti null e il file si salta. */
function nomeSicuro(nome: string): string | null {
  const pezzi = nome.replace(/\\/g, '/').split('/').slice(1).filter(Boolean);
  if (!pezzi.length || pezzi[0] === '.git') return null;
  const male = (p: string) => p === '.' || p === '..' || /[<>:"|?*\x00-\x1f]/.test(p) || /[. ]$/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p);
  return pezzi.some(male) ? null : pezzi.join('/');
}

/** Legge un tar in memoria. Collegamenti e file speciali si ignorano: servono solo a uscire dalla cartella. */
export function* apriTar(b: Buffer): Generator<{ nome: string; dati: Buffer }> {
  const testo = (da: number, n: number, dove = b) => dove.toString('utf8', da, da + n).replace(/\0[\s\S]*$/, '');
  let lungo = '';
  for (let o = 0; o + 512 <= b.length;) {
    if (b[o] === 0) break;
    const dim = parseInt(testo(o + 124, 12).trim(), 8) || 0;
    const tipo = String.fromCharCode(b[o + 156]);
    const prefisso = testo(o + 345, 155);
    const nome = lungo || (prefisso ? `${prefisso}/` : '') + testo(o, 100);
    const dati = b.subarray(o + 512, o + 512 + dim);
    if (dati.length < dim) throw new Error('archivio incompleto');
    o += 512 + Math.ceil(dim / 512) * 512;
    if (tipo === 'x') { lungo = dati.toString('utf8').match(/(?:^|\n)\d+ path=([^\n]*)\n/)?.[1] ?? ''; continue; }
    if (tipo === 'L') { lungo = testo(0, dim, dati); continue; }
    if (tipo === 'g') continue;
    lungo = '';
    if (tipo === '0' || tipo === '\0') yield { nome, dati };
  }
}

export function estrai(tgz: Buffer, dest: string): { file: string[]; saltati: number } {
  const tar = gunzipSync(tgz, { maxOutputLength: MAX_APERTO });
  const file: string[] = []; let saltati = 0;
  for (const v of apriTar(tar)) {
    const rel = nomeSicuro(v.nome);
    const full = rel ? path.resolve(dest, rel) : null;
    if (!rel || !full || !full.startsWith(path.resolve(dest) + path.sep)) { saltati++; continue; }
    if (file.length >= MAX_FILE) throw new Error(`il progetto ha più di ${MAX_FILE} file`);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, v.dati);
    file.push(rel);
  }
  return { file, saltati };
}

/** Scarica un progetto in `dest`. Se qualcosa va storto non resta una cartella a metà. */
export async function scaricaRepo(repo: string, dest: string, ramo?: string, signal?: AbortSignal): Promise<{ file: string[]; saltati: number }> {
  const nome = nomeRepo(repo);
  const ref = String(ramo ?? '').trim() || 'HEAD';
  if (!/^[\w./-]{1,120}$/.test(ref) || ref.includes('..')) throw new Error('ramo non valido');
  if (fs.existsSync(dest)) throw new Error('è già scaricato: guardalo con Glob');
  const tgz = await corpo(await chiedi(`https://codeload.github.com/${nome}/tar.gz/${ref}`, signal, '*/*'), MAX_COMPRESSO);
  const provvisoria = `${dest}.parziale-${Date.now()}`;
  try {
    const esito = estrai(tgz, provvisoria);
    if (!esito.file.length) throw new Error('il progetto è vuoto');
    fs.renameSync(provvisoria, dest);
    return esito;
  } finally { fs.rmSync(provvisoria, { recursive: true, force: true }); }
}
