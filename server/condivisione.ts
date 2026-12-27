import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { execFile } from 'child_process';
import { STANZA_DIR } from './config.ts';
import { safeStanzaPath } from './stanzaFs.ts';
import { mondo } from './mondo.ts';

/**
 * Condividere una chat: una pagina sola, con la conversazione e l'isola com'è adesso.
 *
 * È una fotografia: chi la riceve la guarda senza Orb, e da lì non può tornare indietro né vedere altro.
 * Dentro c'è solo ciò che si è scelto. Chiavi, email, portafogli e percorsi del PC si coprono prima di uscire.
 */
export type Messaggio = { role: string; shown: string; agentName?: string; agentColor?: string; a?: string; tipo?: string; verso?: string; file?: string[]; amico?: boolean };
export type Condivisa = { html: string; coperti: number; peso: number; file: string[]; saltati: string[] };

const SEGRETI: Array<[RegExp, string]> = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[chiave nascosta]'],
  [/(?<![0-9a-f])(0x)?[0-9a-f]{64}(?![0-9a-f])/gi, '[chiave nascosta]'],
  [/\b(sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AIza[\w-]{30,}|AKIA[A-Z0-9]{16}|xox[abpr]-[\w-]{10,}|hf_\w{20,}|gsk_\w{20,}|nvapi-[\w-]{20,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})/g, '[chiave nascosta]'],
  [/\b((?:password|passwd|pwd|api[_ -]?key|token|secret|segreto)["']?\s*[:=]\s*)["']?[^\s"',;]{6,}["']?/gi, '$1[nascosto]'],
  [/(?<![0-9a-f])0x[0-9a-f]{40}(?![0-9a-f])/gi, '[portafoglio nascosto]'],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/gi, '[email nascosta]'],
  [/([a-z]:[\\/]+users[\\/]+)[^\\/\s"'<>|]+/gi, '$1…'],
];
/** Copre ciò che non deve uscire, dentro qualunque cosa. Restituisce anche quante volte è servito. */
export function copri<T>(x: T): { pulito: T; coperti: number } {
  let coperti = 0; const testo = (t: string) => SEGRETI.reduce((s, [r, al]) => s.replace(r, (...a) => { coperti++; return al.replace('$1', String(a[1] ?? '')); }), t);
  const giro = (v: any): any => (typeof v === 'string' ? testo(v) : Array.isArray(v) ? v.map(giro) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, giro(y)])) : v);
  return { pulito: giro(x), coperti };
}
const s = (v: unknown, n: number) => String(v ?? '').slice(0, n);
const consegnati = (m: any): string[] => [...new Set([...(Array.isArray(m.file) ? m.file : []), ...(Array.isArray(m.passi) ? m.passi : []).filter((p: any) => p?.tool === 'Write' && p.path).map((p: any) => p.path)].map((f) => s(f, 300)))].slice(-4);
export const messaggi = (l: unknown): Messaggio[] => (Array.isArray(l) ? l : []).slice(-200).filter((m) => m?.shown).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', shown: s(m.shown, 30_000), ...(m.agentName ? { agentName: s(m.agentName, 40) } : {}), ...(/^#[0-9a-f]{3,8}$/i.test(m.agentColor) ? { agentColor: m.agentColor } : {}), ...(m.a ? { a: s(m.a, 200) } : {}), ...(m.tipo ? { tipo: s(m.tipo, 12) } : {}), ...(m.verso ? { verso: s(m.verso, 40) } : {}), ...(m.amico ? { amico: true } : {}), ...(consegnati(m).length ? { file: consegnati(m) } : {}) }));

/** L'isola senza ciò che non si vede: niente cronaca, posta, missioni, codice degli oggetti. */
export function isola(vStanze = -1) {
  const m = mondo(); if (!m) return null; const t = m.stato(vStanze);
  const oggetto = ({ code: _c, fnConfig: _f, scriptPath: _s, description: _d, stato: _t, ...o }: any) => o;
  return { ...(t.rooms ? { rooms: t.rooms.map((r: any) => ({ ...r, furniture: r.furniture.map(oggetto), builtObjects: r.builtObjects.map(oggetto) })), modelli: t.modelli ?? {} } : {}), terreno: t.terreno, natura: t.natura, gatto: t.gatto, meteo: t.meteo, ora: t.ora, adesso: Date.now(), libri: (t.libri ?? []).map((l: any) => ({ ...l, f: path.posix.basename(l.f) })), abitanti: t.abitanti.filter((a: any) => a.id !== 'Architetto').map(({ dice: _x, porta: _p, ...a }: any) => a) };
}

const TIPI: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', pdf: 'application/pdf' }, TESTO = /\.(md|txt|html?|csv|json|py|js|mjs|ts|css)$/i, MAX_FILE = 25e6, MAX_TESTO = 400_000;
/** Un file solo, per la diretta: i segreti nei testi si coprono anche qui. */
export function allegato(p: string): { testo?: string; dati?: string } | null { const f = allegati([p]).file[p]; return !f ? null : f.testo !== undefined ? { testo: copri(f.testo).pulito } : f; }
/** Solo i file consegnati in quella chat, e solo se stanno nella stanza. */
function allegati(nomi: string[]) {
  const file: Record<string, { testo?: string; dati?: string }> = {}, saltati: string[] = []; let somma = 0;
  for (const p of [...new Set(nomi)].slice(0, 24)) {
    const f = safeStanzaPath(STANZA_DIR, p), n = path.basename(p); if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile()) continue;
    const q = fs.statSync(f).size, tipo = TIPI[path.extname(p).slice(1).toLowerCase()];
    if (TESTO.test(p) && q <= MAX_TESTO) { file[p] = { testo: fs.readFileSync(f, 'utf8') }; somma += q; } else if (tipo && somma + q <= MAX_FILE) { file[p] = { dati: `data:${tipo};base64,${fs.readFileSync(f).toString('base64')}` }; somma += q; } else saltati.push(n);
  }
  return { file, saltati };
}

const CARTELLA = path.resolve('.orb-condivisa');
let inCorso: Promise<string> | null = null;
function impronta(): string { const h = createHash('sha1'), giro = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) giro(p); else { const x = fs.statSync(p); h.update(`${p}${x.size}${Math.round(x.mtimeMs)}`); } } }; giro(path.resolve('src')); h.update(fs.readFileSync(path.resolve('server/condivisa-build.mjs'))); return h.digest('hex').slice(0, 16); }
/** La pagina vuota, da riempire. Si costruisce una volta e si rifà solo quando Orb cambia. */
export function paginaVuota(): Promise<string> {
  const f = path.join(CARTELLA, `${impronta()}.html`); if (fs.existsSync(f)) return Promise.resolve(fs.readFileSync(f, 'utf8'));
  return inCorso ??= new Promise<string>((si, no) => execFile(process.execPath, [path.resolve('server/condivisa-build.mjs'), f], { timeout: 120_000, windowsHide: true, env: { ...process.env, NODE_ENV: 'production' } }, (e, _o, err) => {
    if (e || !fs.existsSync(f)) { no(new Error(`la pagina da condividere non si è preparata: ${(err || String(e)).slice(-300)}`)); return; }
    for (const v of fs.readdirSync(CARTELLA)) if (v.endsWith('.html') && path.join(CARTELLA, v) !== f) fs.rmSync(path.join(CARTELLA, v), { force: true });
    si(fs.readFileSync(f, 'utf8'));
  })).finally(() => { inCorso = null; });
}
const perHtml = (t: string) => t.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
/** La pagina con dentro i suoi dati. */
export async function paginaCon(titolo: string, x: object): Promise<string> { const dati = JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); return (await paginaVuota()).replace('%TITOLO%', () => perHtml(titolo)).replace('%DATI%', () => dati); }
export async function condividi(x: { titolo?: unknown; messaggi?: unknown; conIsola?: unknown; conFile?: unknown }): Promise<Condivisa> {
  const l = messaggi(x.messaggi); if (!l.length) throw new Error('questa chat è vuota');
  const a = x.conFile === true ? allegati(l.flatMap((m) => m.file ?? [])) : { file: {}, saltati: [] };
  const { pulito, coperti } = copri({ titolo: s(x.titolo, 80) || 'Una chat', quando: new Date().toISOString(), messaggi: x.conFile === true ? l : l.map(({ file: _f, ...m }) => m), isola: x.conIsola === false ? null : isola(), file: Object.fromEntries(Object.entries(a.file).filter(([, v]) => v.testo !== undefined)) });
  // I dati dei video non passano dalla ricerca dei segreti: sono milioni di lettere a caso.
  const html = await paginaCon(pulito.titolo, { ...pulito, file: { ...pulito.file, ...Object.fromEntries(Object.entries(a.file).filter(([, v]) => v.dati)) } });
  return { html, coperti, peso: Buffer.byteLength(html), file: Object.keys(a.file).map((p) => path.posix.basename(p)), saltati: a.saltati };
}
