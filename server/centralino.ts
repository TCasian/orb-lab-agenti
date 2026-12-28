import fs from 'fs';
import http from 'http';
import path from 'path';
import { randomBytes } from 'crypto';
import { cifra, decifra } from './cifra.ts';
import { haFuori } from '../cloudBrain.ts';
import { FORNITORI, type Fornitore, type Modello } from './fornitori.ts';

/**
 * Il centralino dei modelli gratuiti: un indirizzo solo, e dietro tanti servizi.
 *
 * Riceve una richiesta nel formato di OpenAI, sceglie chi può servirla adesso, e se quello rifiuta passa al prossimo.
 * L'idea è di FreeLLMAPI (github.com/tashfeenahmed/freellmapi, licenza MIT); qui c'è solo ciò che serve a Orb, riscritto:
 * una persona, una chiave per servizio, nessun programma in più da tenere acceso.
 *
 * Ascolta su 127.0.0.1, su una porta a caso, con una parola d'ordine nuova a ogni avvio. Le chiavi non escono mai verso la pagina.
 */
const FILE = () => path.resolve(process.env.ORB_MODELLI_FILE || '.orb-modelli.json'), USO = () => FILE().replace(/\.json$/, '-uso.json');
const MIN = 60_000, ORA = 60 * MIN, GIORNO = 24 * ORA;
type Scelte = { /** Usa questo centralino, o il FreeLLMAPI che gira a parte. */ dentro?: boolean; chiavi: Record<string, string>; accesi: Record<string, boolean> };
/** Che cosa è successo con un modello di un servizio: le richieste delle ultime 24 ore, com'è andata, fino a quando sta fermo. */
type Conto = { ore: Array<[number, number]>; bene: number; male: number; ms: number; aggiornato: number; fino: number; scalino: number; ultimo: number; perche?: string };

const G = globalThis as any;
const vivo: { scelte?: Scelte; chiavi: Map<string, string>; conti?: Record<string, Conto>; rifiutate: Set<string>; volo: Map<string, number>; firme: Map<string, string>; server?: Promise<{ url: string; key: string }>; salva?: NodeJS.Timeout } = G.__orbCentralino ??= { chiavi: new Map(), rifiutate: new Set(), volo: new Map(), firme: new Map() };

const json = (f: string): any => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const scrivi = (f: string, d: unknown) => { fs.writeFileSync(`${f}.nuovo`, JSON.stringify(d), { encoding: 'utf8', mode: 0o600 }); fs.renameSync(`${f}.nuovo`, f); };
const scelte = (): Scelte => (vivo.scelte ??= { chiavi: {}, accesi: {}, ...json(FILE()) });
const conti = () => (vivo.conti ??= json(USO()) ?? {});
const conserva = () => { clearTimeout(vivo.salva); vivo.salva = setTimeout(() => { try { scrivi(USO(), conti()); } catch { /* al prossimo giro */ } }, 1500); vivo.salva.unref?.(); };
const chiaveDi = (f: Fornitore, m: Modello) => `${f.id}|${m.id}`;
const conto = (f: Fornitore, m: Modello): Conto => (conti()[chiaveDi(f, m)] ??= { ore: [], bene: 0, male: 0, ms: 0, aggiornato: Date.now(), fino: 0, scalino: 0, ultimo: 0 });

export const dentro = (): boolean => scelte().dentro ?? !haFuori();
export function usaDentro(v: boolean): void { scelte().dentro = v; scrivi(FILE(), scelte()); }

// ── Le chiavi ──
const daEnv = (f: Fornitore) => (f.env ? process.env[f.env]?.trim() || '' : '');
const haChiave = (f: Fornitore) => f.chiave === 'no' || Boolean(scelte().chiavi[f.id] || daEnv(f));
const acceso = (f: Fornitore) => haChiave(f) && !vivo.rifiutate.has(f.id) && (scelte().accesi[f.id] ?? !(f.spento || process.env.NODE_TEST_CONTEXT));
async function chiave(f: Fornitore): Promise<string> {
  if (f.chiave === 'no') return '';
  const c = scelte().chiavi[f.id]; if (!c) return daEnv(f);
  const gia = vivo.chiavi.get(f.id); if (gia) return gia;
  const k = await decifra(c); vivo.chiavi.set(f.id, k); return k;
}
const trova = (id: string) => { const f = FORNITORI.find((x) => x.id === id); if (!f) throw new Error('servizio sconosciuto'); return f; };
const intestazioni = (k: string) => ({ 'Content-Type': 'application/json', ...(k ? { Authorization: `Bearer ${k}` } : {}) });

/** Prova la chiave con il servizio, e la tiene solo se la accetta. */
export async function mettiChiave(id: string, testo: string): Promise<void> {
  const f = trova(id), k = testo.trim(); if (f.chiave === 'no') throw new Error('a questo servizio non serve una chiave');
  if (!/^[\x21-\x7e]{16,400}$/.test(k)) throw new Error('non sembra una chiave: incollala intera, senza spazi');
  const m = f.modelli[f.modelli.length - 1]; let r: Response;
  try { r = f.prova ? await fetch(f.url + f.prova, { headers: intestazioni(k), signal: AbortSignal.timeout(20_000) }) : await fetch(`${f.url}/chat/completions`, { method: 'POST', headers: intestazioni(k), body: JSON.stringify({ model: m.id, messages: [{ role: 'user', content: 'ok' }], max_tokens: 1 }), signal: AbortSignal.timeout(40_000) }); } catch { throw new Error(`${f.nome} non risponde adesso: riprova fra poco`); }
  await r.body?.cancel().catch(() => {});
  if ([400, 401, 403].includes(r.status)) throw new Error(`${f.nome} non accetta questa chiave`);
  if (!r.ok && r.status !== 429) throw new Error(`${f.nome} ha risposto ${r.status}: riprova fra poco`);
  const s = scelte(); s.chiavi[f.id] = await cifra(k); s.accesi[f.id] = true; scrivi(FILE(), s); vivo.chiavi.set(f.id, k); vivo.rifiutate.delete(f.id);
  for (const x of f.modelli) { const c = conto(f, x); c.fino = 0; c.scalino = 0; }
}
export function togliChiave(id: string): void { const s = scelte(); delete s.chiavi[trova(id).id]; scrivi(FILE(), s); vivo.chiavi.delete(id); vivo.rifiutate.delete(id); }
export function accendi(id: string, v: boolean): void { const s = scelte(); s.accesi[trova(id).id] = v; scrivi(FILE(), s); }

// ── I limiti ──
/** Google riparte a mezzanotte in California; gli altri contano le ultime 24 ore. */
const mezzanotte = (fuso: string, adesso: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: fuso, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(adesso).map((x) => [x.type, Number(x.value)])); return adesso - ((p.hour * 60 + p.minute) * 60 + p.second) * 1000; };
const inizioGiorno = (f: Fornitore, adesso: number) => (f.id === 'google' ? mezzanotte('America/Los_Angeles', adesso) : adesso - GIORNO);
const usate = (c: Conto, da: number) => c.ore.reduce((n, [t]) => n + (t > da ? 1 : 0), 0);
const tutte = (f: Fornitore, da: number) => f.modelli.reduce((n, m) => n + usate(conto(f, m), da) + (vivo.volo.get(chiaveDi(f, m)) ?? 0), 0);
/** Quanto margine resta, da 1 (intatto) a 0 (finito): si smette un attimo prima che sia il servizio a dire basta. */
function margine(f: Fornitore, m: Modello, token: number, adesso: number): number {
  const c = conto(f, m), volo = vivo.volo.get(chiaveDi(f, m)) ?? 0, giorno = inizioGiorno(f, adesso), resti = [1];
  if (m.rpm && usate(c, adesso - MIN) + volo >= m.rpm) return 0; if (f.rpm && tutte(f, adesso - MIN) >= f.rpm) return 0;
  if (m.rpg) resti.push(1 - (usate(c, giorno) + volo) / m.rpg); if (f.rpg) resti.push(1 - tutte(f, giorno) / f.rpg);
  if (m.tpm && c.ore.reduce((n, [t, q]) => n + (t > adesso - MIN ? q : 0), 0) + token > m.tpm) return 0;
  return Math.max(0, Math.min(...resti));
}

// ── La scelta ──
type Richiesta = { model?: string; stream?: boolean; messages?: any[]; tools?: unknown[]; max_tokens?: number; [x: string]: unknown };
type Candidato = { f: Fornitore; m: Modello };
/** A occhio: in italiano un token sono poco più di tre caratteri. Le immagini valgono circa mille. */
export function pesoDi(r: Richiesta): number { let foto = 0; const t = JSON.stringify([r.messages, r.tools ?? []], (k, v) => { if (k === 'image_url') { foto++; return ''; } return v; }); return Math.ceil(t.length / 3.3) + foto * 1000; }
/** Com'è andata finora, pesando di più le ultime ore. Chi non si è ancora provato parte bene, non perfetto. */
const affidabile = (c: Conto) => { const k = 0.5 ** ((Date.now() - c.aggiornato) / (12 * ORA)); return (c.bene * k + 3) / ((c.bene + c.male) * k + 4); };
/** Chi può servire questa richiesta adesso, dal più adatto. `model` vuoto, "auto" o "auto:veloce": sceglie lui; un nome: solo chi ha quel modello. */
export function candidati(r: Richiesta, adesso = Date.now()): Candidato[] {
  const token = pesoDi(r), nome = String(r.model ?? 'auto'), libero = /^auto(:|$)/.test(nome), veloce = nome === 'auto:veloce', vede = (r.messages ?? []).some((x) => Array.isArray(x?.content) && x.content.some((p: any) => p?.type === 'image_url')), strumenti = Boolean(r.tools?.length);
  return FORNITORI.filter(acceso).flatMap((f) => f.modelli.filter((m) => libero || m.nome === nome).map((m) => ({ f, m }))).flatMap(({ f, m }) => {
    const c = conto(f, m); if (c.fino > adesso || (vede && !m.vede) || (strumenti && m.soloParole) || (m.contesto && token > m.contesto * 0.9)) return [];
    const resto = margine(f, m, token, adesso); if (!resto) return [];
    const rapido = c.ms ? Math.max(0, 1 - c.ms / 30_000) : 0.5;
    return [{ f, m, voto: ((m.forza / 100) * (veloce ? 0.2 : 0.6) + affidabile(c) * 0.3 + rapido * (veloce ? 0.5 : 0.1)) * (resto < 0.15 ? 0.7 : 1) }];
  }).sort((a, b) => b.voto - a.voto).map(({ f, m }) => ({ f, m }));
}
/** I nomi che adesso qualcuno saprebbe servire, anche se in pausa: servono a Orb per la sua fila di preferiti. */
export const nomiModelli = (): string[] => [...new Set(FORNITORI.filter(acceso).flatMap((f) => f.modelli.map((m) => m.nome)))];

// ── Quando qualcuno rifiuta ──
const SCALINI = [2 * MIN, 10 * MIN, ORA, GIORNO];
/** Quanto sta fermo dopo un rifiuto. Se il servizio dice quando tornare vale quello, altrimenti ogni volta un po' di più. */
export function pausaPer(f: Fornitore, m: Modello, stato: number, testo: string, dopo: string | null, adesso = Date.now()): void {
  const c = conto(f, m), detto = dopo ? (/^\d+(\.\d+)?$/.test(dopo) ? Number(dopo) * 1000 : Date.parse(dopo) - adesso) : NaN; c.perche = `${stato || 'rete'}: ${testo.replace(/\s+/g, ' ').slice(0, 160)}`;
  // Groq chiude ogni rifiuto con "Upgrade to Dev Tier today": quel "today" è pubblicità, non un limite del giorno.
  const giorno = /per.?day|daily|PerDay|\btoday\b/i.test(testo.replace(/upgrade to [^.?!]*?today/gi, ''));
  if (stato === 401 || (stato === 403 && /key|auth|permission/i.test(testo))) { if (f.chiave === 'serve') vivo.rifiutate.add(f.id); c.fino = adesso + ORA; return; }
  if (stato === 402) { for (const x of f.modelli) conto(f, x).fino = adesso + GIORNO; return; }
  if (stato === 404 || stato === 403) { c.fino = adesso + GIORNO; return; }
  if (stato === 429 && giorno) { const fino = f.id === 'google' ? mezzanotte('America/Los_Angeles', adesso) + GIORNO + MIN : adesso + (detto > 0 ? detto : 6 * ORA); for (const x of f.rpg ? f.modelli : [m]) conto(f, x).fino = fino; return; }
  if (detto > 0) { c.fino = adesso + Math.min(detto, GIORNO); return; }
  if (stato === 429) { c.fino = adesso + 90_000; return; }
  if (adesso - c.ultimo > GIORNO) c.scalino = 0;
  c.ultimo = adesso; c.fino = adesso + SCALINI[Math.min(c.scalino++, SCALINI.length - 1)];
}
function segna(f: Fornitore, m: Modello, bene: boolean, ms: number, token: number) {
  const c = conto(f, m), ora = Date.now(), k = 0.5 ** ((ora - c.aggiornato) / (12 * ORA));
  c.bene = c.bene * k + (bene ? 1 : 0); c.male = c.male * k + (bene ? 0 : 1); c.aggiornato = ora; if (bene) { c.ms = c.ms ? c.ms * 0.7 + ms * 0.3 : ms; c.scalino = 0; c.perche = undefined; }
  c.ore = [...c.ore.filter(([t]) => t > ora - GIORNO), [ora, token] as [number, number]].slice(-5000); conserva();
}

// ── Gemini ──
/**
 * Gemini 3 vuole indietro la firma che ha messo su ogni chiamata di strumento, o rifiuta il turno. Nel formato di OpenAI
 * quel campo non c'è, e chi sta in mezzo lo perde: la si tiene qui. Per le chiamate fatte da altri c'è la parola che Google prevede.
 */
const SENZA_FIRMA = 'skip_thought_signature_validator';
function ricordaFirme(chiamate: any[]) { for (const c of chiamate ?? []) { const s = c?.extra_content?.google?.thought_signature; if (s && c.id) { vivo.firme.set(c.id, s); if (vivo.firme.size > 2000) vivo.firme.delete(vivo.firme.keys().next().value!); } } }
const conFirme = (messaggi: any[] = []) => messaggi.map((x) => (x?.role === 'assistant' && Array.isArray(x.tool_calls) ? { ...x, tool_calls: x.tool_calls.map((c: any) => ({ ...c, extra_content: { google: { thought_signature: vivo.firme.get(c.id) ?? SENZA_FIRMA } } })) } : x));

// ── Una richiesta ──
class Rifiuto extends Error { readonly stato: number; readonly dopo: string | null; constructor(stato: number, m: string, dopo: string | null = null) { super(m); this.stato = stato; this.dopo = dopo; } }
const senzaChiavi = (t: string) => t.replace(/\b(sk|gsk|nvapi|AIza|key)[-_A-Za-z0-9]{12,}/g, '•••');
/** Chiede a uno. Torna la risposta già cominciata: se il primo pezzo non arriva è un rifiuto, e si può ancora provare un altro. */
async function chiedi({ f, m }: Candidato, r: Richiesta, stop: AbortSignal) {
  const { model: _m, store: _s, metadata: _d, ...resto } = r, corpo = { ...resto, model: m.id, ...(f.id === 'google' ? { messages: conFirme(r.messages) } : {}) };
  const risposta = await fetch(`${f.url}/chat/completions`, { method: 'POST', headers: intestazioni(await chiave(f)), body: JSON.stringify(corpo), signal: stop });
  if (!risposta.ok) throw new Rifiuto(risposta.status, senzaChiavi((await risposta.text().catch(() => '')).slice(0, 2000)), risposta.headers.get('retry-after'));
  if (!r.stream) {
    const d = await risposta.json().catch(() => null) as any, x = d?.choices?.[0]?.message;
    // Alcuni rispondono 200 con dentro un errore, o con niente.
    if (!x || (!String(x.content ?? '').trim() && !x.tool_calls?.length)) throw new Rifiuto(Number(d?.error?.code) || 502, senzaChiavi(String(d?.error?.message ?? 'risposta vuota')));
    ricordaFirme(x.tool_calls); return { d };
  }
  const lettore = risposta.body!.getReader(), primo = await lettore.read(), testo = primo.value ? new TextDecoder().decode(primo.value) : '';
  if (primo.done || /^data: *\{"error"/.test(testo)) { void lettore.cancel().catch(() => {}); throw new Rifiuto(502, senzaChiavi(testo.slice(0, 500) || 'risposta vuota')); }
  return { lettore, primo: primo.value! };
}

export async function servi(r: Richiesta, stop: AbortSignal, res?: http.ServerResponse): Promise<{ stato: number; dati?: unknown; da?: string }> {
  const prima = candidati(r), nome = String(r.model ?? 'auto'), provati: string[] = []; let ultimo: Rifiuto | null = null; const token = pesoDi(r);
  if (!prima.length) {
    const noti = FORNITORI.filter(acceso).flatMap((f) => f.modelli.filter((m) => /^auto/.test(nome) || m.nome === nome).map((m) => conto(f, m).fino)).filter((t) => t > Date.now());
    if (!FORNITORI.some(acceso)) return { stato: 424, dati: { error: { message: 'Nessun modello collegato. In Impostazioni, Cervello, collega un servizio gratuito: basta una chiave.' } } };
    if (!/^auto/.test(nome) && !nomiModelli().includes(nome)) return { stato: 404, dati: { error: { message: `Modello "${nome}" not found: nessun servizio collegato ce l'ha.` } } };
    return { stato: 429, dati: { error: { message: 'Tutti i modelli gratuiti adatti sono al limite (rate limit). Aggiungi un altro servizio, o riprova fra poco.', ...(noti.length ? { retryAtMs: Math.min(...noti) } : {}) } } };
  }
  for (const c of prima.slice(0, 6)) {
    const k = chiaveDi(c.f, c.m), inizio = Date.now(); provati.push(`${c.f.nome} ${c.m.nome}`); vivo.volo.set(k, (vivo.volo.get(k) ?? 0) + 1);
    try {
      const x = await chiedi(c, r, AbortSignal.any([stop, AbortSignal.timeout(150_000)])), da = `${c.f.id}/${c.m.nome}`;
      segna(c.f, c.m, true, Date.now() - inizio, Number((x.d as any)?.usage?.total_tokens) || token);
      if (x.d) return { stato: 200, dati: x.d, da };
      // Da qui la risposta è cominciata: non si cambia più modello.
      res!.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Orb-Modello': da });
      let coda = ''; const leggi = new TextDecoder(), passa = (p: Uint8Array) => { res!.write(p); if (c.f.id !== 'google') return; const righe = (coda + leggi.decode(p, { stream: true })).split('\n'); coda = righe.pop()!; for (const q of righe) if (q.startsWith('data: {')) try { ricordaFirme(JSON.parse(q.slice(6)).choices?.[0]?.delta?.tool_calls); } catch { /* pezzo strano: passa lo stesso */ } };
      passa(x.primo!); try { for (;;) { const p = await x.lettore!.read(); if (p.done) break; passa(p.value); } } catch { res!.destroy(); return { stato: 0 }; }
      res!.end(); return { stato: 0, da };
    } catch (e) {
      if (stop.aborted) return { stato: 499, dati: { error: { message: 'fermato' } } }; // l'ha fermato chi chiedeva: il modello non ha colpa
      const q = ultimo = e instanceof Rifiuto ? e : new Rifiuto(0, e instanceof Error ? (e.name === 'TimeoutError' ? 'timeout' : e.message) : String(e));
      // 400 e 413 parlano della richiesta, non del modello: si prova un altro senza metterlo in castigo. NVIDIA però usa 400 anche per dire "sono guasto".
      if ([400, 413, 422].includes(q.stato) && !/degraded/i.test(q.message)) continue;
      segna(c.f, c.m, false, 0, 0); pausaPer(c.f, c.m, q.stato, q.message, q.dopo);
    } finally { vivo.volo.set(k, Math.max(0, (vivo.volo.get(k) ?? 1) - 1)); }
  }
  const colpa = ultimo && [400, 413, 422].includes(ultimo.stato);
  return { stato: colpa ? ultimo!.stato : 429, dati: { error: { message: colpa ? ultimo!.message.slice(0, 600) : `Nessuno ha risposto (rate limit o guasto). Provati: ${provati.join(', ')}.` } } };
}

/** Cercare sul web senza account: Keenable. Con una chiave Tavily si usa prima quella. */
export async function cerca(query: string, quanti: number, stop: AbortSignal): Promise<{ results: Array<{ title: string; url: string; content: string }> }> {
  const tavily = process.env.TAVILY_API_KEY, prove: Array<() => Promise<Response>> = [
    ...(tavily ? [() => fetch('https://api.tavily.com/search', { method: 'POST', headers: intestazioni(tavily), body: JSON.stringify({ query, max_results: quanti }), signal: stop })] : []),
    () => fetch('https://api.keenable.ai/v1/search/public', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Keenable-Title': 'orb-lab' }, body: JSON.stringify({ query, max_results: quanti }), signal: stop }),
  ];
  let errore = 'nessun motore di ricerca risponde';
  for (const p of prove) try {
    const r = await p(); if (!r.ok) { errore = `la ricerca ha risposto ${r.status}`; continue; }
    const l = ((await r.json()) as any).results; const results = (Array.isArray(l) ? l : []).slice(0, quanti).map((x: any) => ({ title: String(x.title || x.url || ''), url: String(x.url ?? ''), content: String(x.content || x.snippet || x.description || '') })).filter((x: { url: string }) => /^https?:/.test(x.url));
    if (results.length) return { results }; errore = 'nessun risultato';
  } catch (e) { errore = e instanceof Error ? e.message : String(e); }
  throw new Error(errore);
}

/** Si accende da solo alla prima richiesta. */
export function centralino(): Promise<{ url: string; key: string }> {
  return (vivo.server ??= new Promise((ok, ko) => {
    const key = randomBytes(24).toString('hex'), s = http.createServer((q, res) => {
      const manda = (stato: number, d: unknown, h = {}) => { if (res.headersSent || res.destroyed) return; res.writeHead(stato, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(d)); };
      if (q.headers.authorization !== `Bearer ${key}`) return manda(401, { error: { message: 'non autorizzato' } });
      if (q.method === 'GET' && q.url === '/v1/models') return manda(200, { object: 'list', data: nomiModelli().map((id) => ({ id, object: 'model' })) });
      const pezzi: Buffer[] = []; let peso = 0; q.on('data', (c) => { peso += c.length; if (peso > 40e6) q.destroy(); else pezzi.push(c); });
      q.on('end', async () => {
        const stop = new AbortController(); res.on('close', () => { if (!res.writableEnded) stop.abort(); });
        try {
          const d = JSON.parse(Buffer.concat(pezzi).toString('utf8'));
          if (q.url === '/v1/chat/completions') { const r = await G.__orbServi(d, stop.signal, res); if (r.stato) manda(r.stato, r.dati, r.da ? { 'X-Orb-Modello': r.da } : {}); }
          else if (q.url === '/v1/search') manda(200, await G.__orbCerca(String(d.query ?? ''), Math.min(10, Number(d.max_results) || 5), AbortSignal.any([stop.signal, AbortSignal.timeout(20_000)])));
          else manda(404, { error: { message: 'non c\'è' } });
        } catch (e) { manda(e instanceof SyntaxError ? 400 : 502, { error: { message: e instanceof Error ? e.message : String(e) } }); }
      });
    });
    s.on('error', (e) => { vivo.server = undefined; ko(e); }); s.listen(0, '127.0.0.1', () => { s.unref(); ok({ url: `http://127.0.0.1:${(s.address() as { port: number }).port}`, key }); });
  }));
}
// Vite ricarica questo file quando cambia, ma il server resta quello di prima: chiama sempre l'ultima versione.
G.__orbServi = servi; G.__orbCerca = cerca;

/** Per la pagina: chi c'è, com'è messo, quanto resta. Nessuna chiave. */
export function quadro() {
  const ora = Date.now();
  return { dentro: dentro(), fuori: haFuori(), fornitori: FORNITORI.map((f) => ({
    id: f.id, nome: f.nome, nota: f.nota, dove: f.dove, serveChiave: f.chiave === 'serve', haChiave: haChiave(f), daEnv: !scelte().chiavi[f.id] && Boolean(daEnv(f)), acceso: acceso(f), rifiutata: vivo.rifiutate.has(f.id),
    oggi: tutte(f, inizioGiorno(f, ora)), limite: f.rpg ?? null,
    modelli: f.modelli.map((m) => { const c = conto(f, m); return { nome: m.nome.split('/').pop()!, oggi: usate(c, inizioGiorno(f, ora)), limite: m.rpg ?? null, fermoFino: c.fino > ora ? c.fino : null, perche: c.fino > ora ? c.perche : undefined }; }),
  })) };
}
/** Solo per le prove. */
export const __azzera = () => { vivo.scelte = undefined; vivo.conti = undefined; vivo.chiavi.clear(); vivo.rifiutate.clear(); vivo.volo.clear(); vivo.firme.clear(); };
