import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { listAgents } from '../agentSwarm.ts';
import { coloreOspite, type LavoroVista } from '../src/mondo/catalogo.ts';
import { cartellaDi, progettoAttivo, STANZA_DIR } from './config.ts';
import { missioneDi } from './missioni.ts';
import { navigatore } from './navigatore.ts';
import { obiettivo } from './obiettivo.ts';
import { invitati } from './ospiti.ts';

/** Ciò che le costruzioni dell'isola mostrano del lavoro vero: lavagna, maxischermo, galleria, razzo, monitor. */
const file = (rel: string) => { const p = path.resolve(STANZA_DIR, rel); return p.startsWith(STANZA_DIR + path.sep) ? p : ''; };
const IMMAGINE = /\.(png|jpe?g|webp)$/i, PAGINA = /\.html?$/i, FILM = /\.(mp4|webm|mov)$/i;
const etichetta = (k: string) => k.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().replace(/^./, (x) => x.toUpperCase()).slice(0, 40);
const detto = (v: unknown): string => (v === null || v === undefined ? '' : Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? String((x as any).titolo ?? (x as any).nome ?? (x as any).title ?? (x as any).name ?? (x as any).argomento ?? Object.values(x).find((y) => typeof y === 'string') ?? '') : String(x))).filter(Boolean).slice(0, 4).join(', ') : typeof v === 'object' ? Object.values(v).filter((x) => typeof x !== 'object').slice(0, 3).join(', ') : typeof v === 'boolean' ? (v ? 'sì' : 'no') : String(v)).replace(/\s+/g, ' ').trim().slice(0, 220);
/** Un file di dati o di testo raccontato: è ciò che va sul maxischermo al posto delle parentesi. */
export function raccontato(nome: string, t: string): Array<[string, string]> {
  try {
    if (/\.json$/i.test(nome)) { const d = JSON.parse(t), o = Array.isArray(d) ? { Elementi: d.length, Contiene: d } : d; return Object.entries(o as object).map(([k, v]): [string, string] => [etichetta(k), detto(v)]).filter(([, v]) => v).slice(0, 7); }
    if (/\.csv$/i.test(nome)) return t.split(/\r?\n/).filter(Boolean).slice(0, 7).map((r): [string, string] => { const c = r.split(/[,;\t]/); return [c[0].slice(0, 40), c.slice(1, 5).join('   ')]; });
    if (/\.(md|txt)$/i.test(nome)) { const out: Array<[string, string]> = []; let titolo = ''; for (const p of t.replace(/^---[\s\S]*?\n---/, '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) { if (/^#/.test(p)) { titolo = p.replace(/^#+\s*/, ''); continue; } const x = p.replace(/^[-*>\d.)\s]+/, '').replace(/[*_`]|\[([^\]]+)\]\([^)]*\)/g, '$1').trim(); if (x.length > 3) { out.push([titolo.slice(0, 40), x.slice(0, 220)]); titolo = ''; } if (out.length > 5) break; } return out; }
  } catch { /* si mostra com'è */ } return [];
}
const righe = (rel: string): string[] => { try { let t = fs.readFileSync(file(rel), 'utf8'); if (PAGINA.test(rel)) { const i = Math.max(t.lastIndexOf('<script>'), 0) || t.indexOf('<body'); if (i > 0) t = t.slice(i + 8); } /* le prime righe di una pagina sono uguali per tutte */ t = t.slice(0, 4000); return t.split(/\r?\n/).filter((r) => r.trim()).slice(0, 20).map((r) => r.slice(0, 100)); } catch { return []; } };
let memo: { t: number; p: string; v: LavoroVista | undefined } = { t: 0, p: '', v: undefined };

export function lavoroVista(): LavoroVista | undefined {
  if (Date.now() - memo.t < 1200 && memo.p === progettoAttivo()) return memo.v;
  const colore = (n: string) => listAgents().find((a) => a.name === n)?.color ?? coloreOspite(n), o = obiettivo(), schermi: NonNullable<LavoroVista['schermi']> = {};
  for (const n of [...invitati().map((x) => x.nome)]) { const m = missioneDi(n), f = m?.stato === 'al lavoro' || m?.stato === 'finita' ? [...(m.file ?? []), ...m.passi.flatMap((p) => p.file)].at(-1) : undefined; if (f) schermi[n] = { file: f, righe: righe(f) }; }
  for (const c of o?.compiti ?? []) if (c.file.length && !schermi[c.chi]) schermi[c.chi] = { file: c.file.at(-1)!, righe: righe(c.file.at(-1)!) };
  let v: LavoroVista | undefined;
  if (o || Object.keys(schermi).length) {
    // Si mostra ciò che fa più scena: una pagina o un'immagine, altrimenti l'ultimo testo.
    const consegne = [...(o?.compiti ?? []).filter((c) => c.file.length).map((c) => ({ chi: c.chi, file: c.file })), ...Object.entries(schermi).map(([chi, s]) => ({ chi, file: [s.file] }))].flatMap((c) => c.file.map((f) => { try { return { chi: c.chi, file: f, t: fs.statSync(file(f)).mtimeMs }; } catch { return null; } })).filter((x) => x !== null);
    const ultimo = (r: RegExp) => consegne.filter((c) => r.test(c.file)).sort((a, b) => b.t - a.t)[0], m = ultimo(FILM) ?? ultimo(PAGINA) ?? ultimo(IMMAGINE) ?? ultimo(/./);
    v = { traguardo: o?.traguardo ?? '', stato: o?.stato ?? 'bozza', fatti: (o?.compiti ?? []).filter((c) => c.stato === 'fatto').length, tutti: o?.compiti.length ?? 0, finito: o?.finito, compiti: (o?.compiti ?? []).map((c) => ({ titolo: c.titolo, chi: c.chi, colore: colore(c.chi), stato: c.stato, file: c.file.at(-1) })), schermi, ...(m ? { mostra: { chi: m.chi, file: m.file, v: Math.round(m.t), righe: righe(m.file), immagine: IMMAGINE.test(m.file) || PAGINA.test(m.file) || FILM.test(m.file), titolo: o?.compiti.find((c) => c.file.includes(m.file))?.titolo, voci: /\.(json|csv|md|txt)$/i.test(m.file) ? raccontato(m.file, (() => { try { return fs.readFileSync(file(m.file), 'utf8').slice(0, 200_000); } catch { return ''; } })()) : undefined } } : {}) };
  }
  memo = { t: Date.now(), p: progettoAttivo(), v }; return v;
}

let scatta: Promise<Buffer | null> | null = null;
/** La foto dell'ultima pagina consegnata, o l'immagine com'è. Si scatta una volta per versione. */
export async function fotoVetrina(): Promise<{ dati: Buffer; tipo: string } | null> {
  const m = lavoroVista()?.mostra; if (!m?.immagine) return null;
  if (IMMAGINE.test(m.file)) return { dati: fs.readFileSync(file(m.file)), tipo: /png$/i.test(m.file) ? 'image/png' : /webp$/i.test(m.file) ? 'image/webp' : 'image/jpeg' };
  const dove = path.join(progettoAttivo() === 'casa' ? path.resolve(process.env.ORB_LOG_DIR || 'logs') : cartellaDi(progettoAttivo()), 'vetrina.jpg'), segno = `${dove}.txt`, chiave = `${m.file}@${m.v}`;
  try { if (fs.readFileSync(segno, 'utf8') === chiave) return { dati: fs.readFileSync(dove), tipo: 'image/jpeg' }; } catch { /* da scattare */ }
  scatta ??= (async () => {
    if (FILM.test(m.file)) return new Promise<Buffer | null>((si) => execFile('ffmpeg', ['-v', 'error', '-ss', '2', '-i', file(m.file), '-frames:v', '1', '-vf', 'scale=1600:-2', '-f', 'mjpeg', '-q:v', '3', '-'], { encoding: 'buffer', maxBuffer: 20_000_000, timeout: 20_000, windowsHide: true }, (_e, out) => si(out?.length ? (out as unknown as Buffer) : null)));
    try { const r = await navigatore.usa('Vetrina', { azione: 'apri', url: m.file }); if (/^(NON |BROWSER)/.test(r)) return null; await new Promise((f) => setTimeout(f, 1500)); const f = await navigatore.foto('Vetrina'); return f ? Buffer.from(f.base64, 'base64') : null; } catch { return null; } finally { await navigatore.chiudiScheda('Vetrina').catch(() => {}); }
  })().finally(() => { scatta = null; });
  const dati = await scatta; if (!dati) return null; fs.mkdirSync(path.dirname(dove), { recursive: true }); fs.writeFileSync(dove, dati); fs.writeFileSync(segno, chiave); return { dati, tipo: 'image/jpeg' };
}
