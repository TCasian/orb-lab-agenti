import fs from 'fs';
import http from 'http';
import path from 'path';
import dns from 'dns';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { gzipSync } from 'zlib';
import { spawn, type ChildProcess } from 'child_process';
import { listAgents } from '../agentSwarm.ts';
import { progettoAttivo } from './config.ts';
import { allegato, copri, messaggi, paginaCon, type Messaggio } from './condivisione.ts';
import { mondo } from './mondo.ts';
import { destinatari, parlaOspite, sceglie } from './parlaOspite.ts';
import { legameOspite } from './ospitalita.ts';
import { agisce, cammina, esce, mondoPer, ripulisci, sposta, type Visita } from './visite.ts';
import { invitati } from './ospiti.ts';
import { vita } from './vita.ts';

/**
 * Una chat in diretta: un amico apre un link, la vede mentre va avanti e può scriverci.
 *
 * Fuori non si affaccia Orb. Si affaccia un server a parte, piccolo, che conosce solo quella chat e risponde solo a chi
 * ha il link: niente file oltre a quelli consegnati lì, niente impostazioni, niente comandi.
 * Ciò che l'amico scrive può andare dritto agli agenti: finché lavorano per lui usano solo strumenti chiusi nel progetto (ospitalita.ts).
 */
type Amico = { visita?: Visita; dentro?: number; nome: string; visto: number; ultimo: number; quanti: number };
type Diretta = { chat: string; progetto: string; titolo: string; scrive: boolean; conIsola: boolean; /** Può scendere sull'isola, e può costruirci. */ entra: boolean; costruisce: boolean; /** I suoi messaggi vanno agli agenti da soli. */ diretto: boolean; richieste: number[]; chiave: string; server: http.Server; porta: number; tunnel?: ChildProcess; url?: string; stato: 'apre' | 'aperta' | 'caduta'; errore?: string; amici: Map<string, Amico>; da: number; orologio?: NodeJS.Timeout; fine: number; /** L'ultima cosa vista: se l'Architetto apre un altro progetto si resta qui, e di là non si vede niente. */ ferma?: { chat: { titolo: string; messaggi: Messaggio[]; pensano: string[] } } };
const G = globalThis as { __orbDiretta?: Diretta | null; __orbDirettaFine?: boolean };
const PROGRAMMA = () => path.resolve(process.env.ORB_CLOUDFLARED || '.orb-programmi/cloudflared.exe');
const ORE = 4, MAX_AMICI = 8, VIVO = 40_000, ATTESA = 20_000, PASSO = 700, MAX_TESTO = 2000, /** Risposte in un'ora, per tutti gli ospiti insieme: quelle di un Claude sono contate. */ MAX_RICHIESTE = 40;
const impronta = (x: unknown) => createHash('sha1').update(JSON.stringify(x)).digest('base64url').slice(0, 12);
const pulito = (t: unknown, n: number) => String(t ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);

/** Un amico non può farsi passare per qualcun altro. */
export function nomeAmico(grezzo: unknown, presi: string[] = []): string {
  const n = pulito(grezzo, 60).replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24), no = ['orb', 'architetto', 'tutti', 'tu', 'gruppo', ...listAgents().map((a) => a.name.toLowerCase()), ...invitati().map((o) => o.nome.toLowerCase()), ...presi.map((x) => x.toLowerCase())];
  if (n.length < 2) throw new Error('scrivi il tuo nome, almeno due lettere'); if (no.includes(n.toLowerCase())) throw new Error('questo nome è già preso, scegline un altro'); return n;
}
/** Ciò che vede l'amico adesso. */
function chatOra(d: Diretta): { titolo: string; messaggi: Messaggio[]; pensano: string[] } {
  if (progettoAttivo() !== d.progetto) return { ...(d.ferma?.chat ?? { titolo: d.titolo, messaggi: [] }), pensano: [] };
  const c = (vita()?.istantanea?.chats ?? []).find((x: any) => x?.id === d.chat), occ = vita()?.pensaIn;
  const x = copri({ titolo: pulito(c?.titolo || d.titolo, 80), messaggi: messaggi(c?.messaggi), pensano: [...(occ === d.chat ? ['Orb'] : []), ...invitati().filter((o) => o.risponde).map((o) => o.nome)] }).pulito; d.ferma = { chat: x }; return x;
}
/** L'isola per lui, o niente se non si vede o se intanto è aperto un altro progetto. */
const isolaOra = (d: Diretta, nome: string, vStanze: number) => (d.conIsola && progettoAttivo() === d.progetto ? mondoPer(nome, vStanze) : null);
legameOspite.costruisce = () => Boolean(G.__orbDiretta?.costruisce && G.__orbDiretta.entra && G.__orbDiretta.conIsola);
/** A chi può scrivere, se i suoi messaggi arrivano da soli. */
const scelte = (d: Diretta) => (d.scrive && d.diretto && progettoAttivo() === d.progetto ? sceglie(d.chat) : []);
const vivi = (d: Diretta) => [...d.amici.values()].filter((a) => Date.now() - a.visto < VIVO);

function rispondi(q: http.IncomingMessage, r: http.ServerResponse, codice: number, dati: unknown, tipo = 'application/json; charset=utf-8') {
  let b = Buffer.from(typeof dati === 'string' ? dati : JSON.stringify(dati)); const zip = /\bgzip\b/.test(String(q.headers['accept-encoding'])) && b.length > 1200; if (zip) b = gzipSync(b);
  r.writeHead(codice, { 'Content-Type': tipo, 'Content-Length': b.length, ...(zip ? { 'Content-Encoding': 'gzip' } : {}), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data: blob:; media-src data: blob:; connect-src 'self'; frame-src 'self' data: about:; base-uri 'none'; form-action 'none'" }); r.end(b);
}
const corpo = (q: http.IncomingMessage) => new Promise<any>((si, no) => { let t = ''; q.setEncoding('utf8'); q.on('data', (c) => { t += c; if (t.length > 12_000) { no(new Error('troppo lungo')); q.destroy(); } }); q.on('end', () => { try { si(JSON.parse(t || '{}')); } catch { no(new Error('non si legge')); } }); q.on('error', no); });

async function servi(d: Diretta, q: http.IncomingMessage, r: http.ServerResponse): Promise<void> {
  const u = new URL(q.url ?? '/', 'http://x'), [, chiave = '', cosa = '', parte = ''] = u.pathname.split('/'), a = Buffer.from(chiave), b = Buffer.from(d.chiave);
  // Senza la chiave giusta non si dice nemmeno che qui c'è qualcosa.
  if (a.length !== b.length || !timingSafeEqual(a, b)) { rispondi(q, r, 404, 'Non c\'è niente qui.', 'text/plain; charset=utf-8'); return; }
  if (G.__orbDiretta !== d) { rispondi(q, r, 410, { finita: true }); return; }
  if (q.method === 'GET' && !cosa) { if (!u.pathname.endsWith('/')) { r.writeHead(302, { Location: `/${d.chiave}/` }); r.end(); return; } const o = chatOra(d); rispondi(q, r, 200, await paginaCon(o.titolo, { titolo: o.titolo, quando: new Date(d.da).toISOString(), messaggi: o.messaggi, isola: isolaOra(d, '', -1), file: {}, viva: true, scrive: d.scrive, entra: d.entra, costruisce: d.costruisce, agenti: scelte(d) }), 'text/html; charset=utf-8'); return; }
  const id = String(u.searchParams.get('io') ?? '').slice(0, 40); if (!/^[\w-]{12,40}$/.test(id)) { rispondi(q, r, 400, { errore: 'richiesta non valida' }); return; }
  if (!d.amici.has(id)) { for (const [k, x] of d.amici) if (!x.nome && Date.now() - x.visto > VIVO) d.amici.delete(k); if (d.amici.size >= MAX_AMICI * 3 || vivi(d).length >= MAX_AMICI) { rispondi(q, r, 429, { errore: 'siete già in tanti: riprova fra poco' }); return; } d.amici.set(id, { nome: '', visto: Date.now(), ultimo: 0, quanti: 0 }); }
  const io = d.amici.get(id)!; io.visto = Date.now();
  if (q.method === 'GET' && cosa === 'stato') {
    // Si tiene in attesa finché non cambia qualcosa: così arriva subito, e non si chiede cento volte per niente.
    const vecchio = u.searchParams.get('m') ?? '', fine = Date.now() + ATTESA; let chiuso = false; r.on('close', () => { chiuso = true; });
    for (;;) {
      if (chiuso) return; if (G.__orbDiretta !== d) { rispondi(q, r, 410, { finita: true }); return; } io.visto = Date.now();
      const c = chatOra(d), extra = { scrive: d.scrive, conIsola: d.conIsola, entra: d.entra, costruisce: d.costruisce, agenti: scelte(d), presenti: vivi(d).filter((x) => x.nome).map((x) => x.nome) }, m = impronta([c, extra]);
      if (m !== vecchio || Date.now() > fine) { rispondi(q, r, 200, { m, ...extra, ...(m !== vecchio ? c : {}) }); return; }
      await new Promise((x) => setTimeout(x, PASSO));
    }
  }
  if (q.method === 'GET' && cosa === 'file') { const p = String(u.searchParams.get('p') ?? ''); const f = chatOra(d).messaggi.some((x) => x.file?.includes(p)) ? allegato(p) : null; rispondi(q, r, f ? 200 : 404, f ?? { errore: 'questo file non c\'è' }); return; }
  if (q.method === 'GET' && cosa === 'mondo') { const x = isolaOra(d, io.dentro ? io.nome : '', Number(u.searchParams.get('vStanze')) || -1); rispondi(q, r, x ? 200 : 403, x ?? { error: 'l\'isola adesso non si vede' }); return; }
  // Solo dalla pagina stessa: un altro sito aperto dall'amico non può agire al posto suo.
  if (q.method === 'POST' && (!/^application\/json/.test(String(q.headers['content-type'])) || (q.headers['sec-fetch-site'] && q.headers['sec-fetch-site'] !== 'same-origin'))) { rispondi(q, r, 403, { errore: 'non da qui', error: 'non da qui' }); return; }
  const chiamalo = (nome: unknown) => { if (!io.nome) io.nome = nomeAmico(nome, [...d.amici.values()].filter((y) => y !== io).map((y) => y.nome).filter(Boolean)); };
  if (q.method === 'POST' && cosa === 'mondo') {
    try {
      const x = await corpo(q); if (parte === 'esci') { if (io.visita) esce(io.visita); io.dentro = undefined; rispondi(q, r, 200, { ok: true }); return; }
      if (!d.entra || !d.conIsola) throw new Error('adesso sull\'isola si può solo guardare'); if (progettoAttivo() !== d.progetto) throw new Error('chi ti ha invitato sta guardando un altro progetto: riprova fra poco');
      if (parte === 'entra') { chiamalo(x.nome); io.visita ??= { nome: io.nome, costruito: 0, terre: [], ultima: 0 }; io.dentro = Date.now(); rispondi(q, r, 200, { nome: io.nome }); return; }
      const v = io.visita; if (!v || !io.dentro) throw new Error('prima entra sull\'isola');
      if (parte === 'passo') { cammina(v, x); rispondi(q, r, 200, { ok: true }); return; }
      const vS = Number(x.vStanze) || -1;
      if (parte === 'fai') { const esito = await agisce(v, x, d.costruisce); rispondi(q, r, 200, { esito: copri(esito).pulito, stato: isolaOra(d, v.nome, esito.ok ? vS : -1) }); return; }
      if (parte === 'modifica') { const ok = sposta(v, x.modifiche, d.costruisce); if (!ok) { rispondi(q, r, 400, { error: d.costruisce ? 'Puoi spostare solo ciò che hai messo tu.' : 'Adesso qui si può solo passeggiare.' }); return; } rispondi(q, r, 200, { stato: isolaOra(d, v.nome, -1) }); return; }
      throw new Error('non si può');
    } catch (e) { const t = e instanceof Error ? e.message : 'non è andata'; rispondi(q, r, 400, { errore: t, error: t }); } return;
  }
  if (q.method === 'POST' && cosa === 'scrivi') {
    try {
      const x = await corpo(q); if (!d.scrive) throw new Error('adesso si può solo guardare');
      chiamalo(x.nome);
      let t = pulito(x.testo, MAX_TESTO); if (!t) throw new Error('scrivi qualcosa'); if (Date.now() - io.ultimo < 1500) throw new Error('un attimo, vai troppo veloce'); if (io.quanti >= 300) throw new Error('hai scritto molto: basta per questa volta');
      if (progettoAttivo() !== d.progetto) throw new Error('chi ti ha invitato sta guardando un altro progetto: riprova fra poco');
      io.ultimo = Date.now(); io.quanti++; d.richieste = d.richieste.filter((h) => h > Date.now() - 3_600_000); if (x.a !== 'Tutti' && scelte(d).includes(x.a) && !destinatari(t, '').a.every((n) => n === x.a)) t = `@${x.a} ${t}`; const chi = destinatari(t, d.chat), va = d.diretto && d.richieste.length + chi.a.length <= MAX_RICHIESTE; if (va) d.richieste.push(...chi.a.map(() => Date.now()));
      mondo()?.scriviGli(io.nome, t, { chat: d.chat, amico: true, passato: va }); if (d.diretto && !va) throw new Error('il messaggio c\'è, ma gli agenti hanno già risposto molto in quest\'ora: riprova più tardi');
      if (va) void parlaOspite({ nome: io.nome, testo: t, chat: d.chat, ...chi }).catch(() => {}); rispondi(q, r, 200, { nome: io.nome });
    } catch (e) { rispondi(q, r, 400, { errore: e instanceof Error ? e.message : 'non è andata' }); } return;
  }
  rispondi(q, r, 404, { errore: 'non c\'è' });
}

/** Il collegamento da internet. Lo si dà solo quando l'indirizzo risponde davvero: cercarlo prima lo farebbe sembrare inesistente per minuti. */
function collega(d: Diretta): void {
  const f = PROGRAMMA(), cade = (perche: string) => { if (G.__orbDiretta !== d || d.stato === 'caduta') return; d.stato = 'caduta'; d.errore = perche; };
  if (!fs.existsSync(f)) { cade('manca cloudflared.exe nella cartella .orb-programmi di Orb'); return; }
  const p = d.tunnel = spawn(f, ['tunnel', '--no-autoupdate', '--config', 'NUL', '--url', `http://127.0.0.1:${d.porta}`], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let host = '', pronto = false;
  const leggi = (b: Buffer) => { const t = String(b); host ||= /https:\/\/([a-z0-9-]+\.trycloudflare\.com)/.exec(t)?.[1] ?? ''; if (!pronto && host && /Registered tunnel/.test(t)) { pronto = true; void apri(); } };
  const apri = async () => { const r = new dns.promises.Resolver(); r.setServers(['1.1.1.1', '8.8.8.8']); for (let i = 0; i < 25 && G.__orbDiretta === d; i++) { if (await r.resolve4(host).then((x) => x.length > 0, () => false)) break; await new Promise((x) => setTimeout(x, 1000)); } if (G.__orbDiretta === d && d.stato === 'apre') { d.url = `https://${host}/${d.chiave}/`; d.stato = 'aperta'; } };
  p.stdout.on('data', leggi); p.stderr.on('data', leggi); p.on('error', () => cade('il collegamento non è partito')); p.on('close', () => cade('il collegamento si è chiuso: riaprila, il link sarà nuovo'));
  setTimeout(() => { if (d.stato === 'apre') { cade('internet non risponde: riprova'); p.kill(); } }, 60_000).unref();
}
export function statoDiretta() {
  const d = G.__orbDiretta; if (!d) return { attiva: false as const };
  return { attiva: true as const, stato: d.stato, errore: d.errore, url: d.url, chat: d.chat, progetto: d.progetto, scrive: d.scrive, conIsola: d.conIsola, entra: d.entra, costruisce: d.costruisce, diretto: d.diretto, costruttori: [...d.amici.values()].filter((a) => a.visita?.costruito).map((a) => ({ nome: a.nome, quante: a.visita!.costruito })), da: d.da, fine: d.fine, amici: vivi(d).map((a) => a.nome || 'qualcuno che guarda') };
}
export function chiudiDiretta(): void { const d = G.__orbDiretta; G.__orbDiretta = null; if (!d) return; clearTimeout(d.orologio); for (const a of d.amici.values()) if (a.visita) esce(a.visita);
  // Da adesso non risponde più a nessuno; resta su un attimo solo per dire "è finita" a chi stava guardando.
  setTimeout(() => { d.tunnel?.kill(); d.server.closeAllConnections(); d.server.close(); }, 1800); }
export async function apriDiretta(x: { chat: string; titolo?: string; scrive?: boolean; conIsola?: boolean; entra?: boolean; costruisce?: boolean; diretto?: boolean }, conTunnel = true): Promise<{ porta: number; chiave: string }> {
  if (!(vita()?.istantanea?.chats ?? []).some((c: any) => c?.id === x.chat && c.messaggi?.length)) throw new Error('questa chat è vuota'); chiudiDiretta();
  const chiave = randomBytes(24).toString('base64url'), server = http.createServer((q, r) => { void servi(d, q, r).catch(() => { if (!r.headersSent) rispondi(q, r, 500, { errore: 'qualcosa non va' }); }); });
  const d: Diretta = { chat: x.chat, progetto: progettoAttivo(), titolo: pulito(x.titolo, 80) || 'Una chat', scrive: x.scrive !== false, conIsola: x.conIsola !== false, entra: x.entra !== false, costruisce: x.costruisce !== false, diretto: x.diretto !== false, richieste: [], chiave, server, porta: 0, stato: 'apre', amici: new Map(), da: Date.now(), fine: Date.now() + ORE * 3_600_000 };
  server.requestTimeout = 30_000; server.maxConnections = 60; await new Promise<void>((si, no) => { server.once('error', no); server.listen(0, '127.0.0.1', si); }); d.porta = (server.address() as { port: number }).port; G.__orbDiretta = d;
  d.orologio = setTimeout(chiudiDiretta, ORE * 3_600_000); d.orologio.unref();
  if (!G.__orbDirettaFine) { G.__orbDirettaFine = true; process.on('exit', () => G.__orbDiretta?.tunnel?.kill()); }
  if (conTunnel) collega(d); return { porta: d.porta, chiave };
}
export function regolaDiretta(x: { scrive?: boolean; conIsola?: boolean; entra?: boolean; costruisce?: boolean; diretto?: boolean }): void { const d = G.__orbDiretta; if (!d) throw new Error('la diretta è chiusa'); for (const k of ['scrive', 'conIsola', 'entra', 'costruisce', 'diretto'] as const) if (typeof x[k] === 'boolean') d[k] = x[k]!; if (!d.entra || !d.conIsola) for (const a of d.amici.values()) if (a.visita && a.dentro) { esce(a.visita); a.dentro = undefined; } }
/** Via tutto ciò che ha costruito un amico. */
export function ripulisciAmico(nome: string): number { const d = G.__orbDiretta, a = d && [...d.amici.values()].find((x) => x.nome === nome); if (!d || !a?.visita) throw new Error('non trovo che cosa ha costruito'); if (progettoAttivo() !== d.progetto) throw new Error('riapri il progetto della diretta'); return ripulisci(a.visita); }
