import fs from 'fs';
import path from 'path';
import type { Connect } from 'vite';
import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { MIME, STANZA_DIR } from '../config.ts';
import { safeStanzaPath, versionedWrite } from '../stanzaFs.ts';
import { butta, eliminaChi, rimetti } from '../cestino.ts';
import { listStanza } from '../orb/creazioni.ts';

const RADICE = path.resolve('.');
const SOLO_ARCHITETTO = "Solo la pagina dell'Architetto può leggere e salvare i file.";
const VIETATI = /(^|\/)(\.env|\.git\/|node_modules\/|archivio\/|isole\/|\.orb-[a-z0-9-]*\.json)/i;
const BINARI = /\.(png|jpe?g|gif|webp|ico|pdf|zip|exe|dll|db|sqlite3?|woff2?|ttf|otf|mp4|mp3|wav)$/i;

/** Il file del progetto da aprire nell'editor, oppure un errore. Il divieto si controlla sul percorso già risolto. */
function delProgetto(p: unknown): { full: string; rel: string } {
  const full = path.resolve(RADICE, String(p ?? '').replace(/^[/\\]+/, ''));
  const rel = path.relative(RADICE, full).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || VIETATI.test(rel) || BINARI.test(rel)) throw new ErroreHttp(400, 'percorso non ammesso');
  return { full, rel };
}

const prova = <T,>(f: () => T): T => { try { return f(); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } };
export const rotteFile: Rotta[] = [
  post('/api/stanza/elimina', async ({ corpo }) => { const b = await corpo(); return prova(() => butta(String(b.path ?? ''))); }, SOLO_ARCHITETTO),
  post('/api/stanza/rimetti', async ({ corpo }) => { const b = await corpo(); return { path: prova(() => rimetti(String(b.id ?? ''))) }; }, SOLO_ARCHITETTO),
  post('/api/stanza/elimina-chi', async ({ corpo }) => { const b = await corpo(); return prova(() => eliminaChi(String(b.cartella ?? ''))); }, SOLO_ARCHITETTO),
  get('/api/stanza', async () => ({ files: await listStanza() })),
  post('/api/stanza/write', async ({ corpo }) => {
    const { path: rel, content } = await corpo();
    const full = safeStanzaPath(STANZA_DIR, rel);
    if (!full || full === STANZA_DIR) throw new ErroreHttp(400, 'Percorso non valido dentro stanza/.');
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const pulito = path.relative(STANZA_DIR, full).replace(/\\/g, '/');
    versionedWrite(full, pulito, String(content ?? ''));
    return { ok: true, path: pulito };
  }, SOLO_ARCHITETTO),
  // Editor dei file del progetto (codice e testo). SOLO Architetto: Orb non può usarlo.
  get('/api/file', ({ query }) => {
    const { full, rel } = delProgetto(query.get('path'));
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) throw new ErroreHttp(400, 'file inesistente');
    if (fs.statSync(full).size > 2_000_000) throw new ErroreHttp(400, "file troppo grande per l'editor");
    return { path: rel, content: fs.readFileSync(full, 'utf8') };
  }, SOLO_ARCHITETTO),
  post('/api/file', async ({ corpo }) => {
    const { path: p, content } = await corpo();
    const { full, rel } = delProgetto(p);
    if (typeof content !== 'string') throw new ErroreHttp(400, 'contenuto mancante');
    if (fs.existsSync(full)) {
      try {
        const dir = path.resolve('archivio', 'file-backup');
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(full, path.join(dir, `${rel.replace(/\//g, '__')}.${Date.now()}`));
      } catch { /* backup best-effort */ }
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
    return { ok: true, path: rel, bytes: content.length };
  }, SOLO_ARCHITETTO),
];

/** Le pagine scritte da Orb, servite isolate: non possono usare le API di Orb a nome dell'Architetto. */
/**
 * Mette CSS, script e immagini vicini dentro la pagina.
 * La pagina è isolata (sandbox), quindi per il browser è di "un altro sito" rispetto a localhost,
 * e le richieste ai file accanto venivano bloccate: si vedeva l'HTML nudo, senza stile e senza ricette.
 */
export function paginaIntera(file: string): string {
  const accanto = (via: string): string | null => {
    if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(via)) return null;
    let pulita: string;
    try { pulita = decodeURIComponent(via.split(/[?#]/)[0]); } catch { return null; }
    const full = pulita.startsWith('/stanza/') ? path.resolve(STANZA_DIR, pulita.slice(8)) : path.resolve(path.dirname(file), pulita.replace(/^\/+/, ''));
    return full.startsWith(STANZA_DIR + path.sep) && fs.existsSync(full) && fs.statSync(full).isFile() && fs.statSync(full).size < 5_000_000 ? full : null;
  };
  const dati = (full: string) => `data:${(MIME[path.extname(full).toLowerCase()] ?? 'application/octet-stream').split(';')[0]};base64,${fs.readFileSync(full).toString('base64')}`;
  const attributo = (tag: string, nome: string) => { const m = tag.match(new RegExp(`\\s${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? m[1] ?? m[2] ?? m[3] : ''; };
  return fs.readFileSync(file, 'utf8')
    .replace(/<link\b[^>]*>/gi, (tag) => {
      const full = /stylesheet/i.test(attributo(tag, 'rel')) ? accanto(attributo(tag, 'href')) : null;
      if (!full) return tag;
      const css = fs.readFileSync(full, 'utf8').replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi, (tutto, u) => { const f = /^(data:|https?:|#)/i.test(u) ? null : path.resolve(path.dirname(full), u); return f && f.startsWith(STANZA_DIR + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile() ? `url(${dati(f)})` : tutto; });
      return `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`;
    })
    // src come data: e non codice nella pagina: così defer e type="module" restano validi.
    .replace(/<(script|img|source|audio|video)\b[^>]*>/gi, (tag) => { const via = attributo(tag, 'src'); const full = via ? accanto(via) : null; return full ? tag.replace(/(\ssrc\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s>]+)/i, (_t, a) => `${a}"${dati(full)}"`) : tag; });
}

export const pagineStanza: Connect.NextHandleFunction = (req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.url?.startsWith('/stanza/')) return next();
  const assente = () => { res.statusCode = 404; res.end('non trovato nella stanza'); };
  let rel: string;
  try { rel = decodeURIComponent(req.url.slice('/stanza/'.length).split('?')[0]); } catch { return assente(); }
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  const full = path.resolve(STANZA_DIR, rel);
  if (!full.startsWith(STANZA_DIR + path.sep) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) return assente();
  // Un PDF non è una pagina: dentro la sandbox il lettore del browser non si apre.
  if (!/\.pdf$/i.test(full)) res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-forms allow-modals allow-popups'); res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', MIME[path.extname(full).toLowerCase()] ?? 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  if (/\.html?$/i.test(full)) { res.end(paginaIntera(full)); return; }
  // A pezzi: un video si guarda da qualunque punto senza caricarlo tutto in memoria.
  const n = fs.statSync(full).size, m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? '')); let da = 0, a = n - 1; res.setHeader('Accept-Ranges', 'bytes');
  if (m && (m[1] || m[2])) { da = m[1] ? Number(m[1]) : Math.max(0, n - Number(m[2])); a = m[1] && m[2] ? Math.min(n - 1, Number(m[2])) : n - 1; if (da > a || da >= n) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${n}`); res.end(); return; } res.statusCode = 206; res.setHeader('Content-Range', `bytes ${da}-${a}/${n}`); }
  res.setHeader('Content-Length', Math.max(0, a - da + 1)); if (req.method === 'HEAD' || !n) { res.end(); return; }
  const f = fs.createReadStream(full, { start: da, end: a }); f.on('error', () => res.destroy()); res.on('close', () => f.destroy()); f.pipe(res);
};
