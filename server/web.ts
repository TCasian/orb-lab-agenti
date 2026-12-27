import { lookup } from 'dns/promises';
import { isIP, BlockList } from 'net';
import { getApiKey } from '../cloudBrain.ts';

/**
 * Il web per tutti i cervelli: cercare e leggere, nient'altro.
 * La ricerca passa da FreeLLMAPI (/v1/search), che gira fra i motori di cui ha
 * le chiavi. La lettura è una GET senza cookie, mai verso questo PC o la rete
 * di casa: altrimenti Orb potrebbe usare le API di Orb passando dal web.
 */
const FREELLM = process.env.ORB_FREELLM_URL || 'http://127.0.0.1:3001';

const privati = new BlockList();
for (const [ip, bit] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as Array<[string, number]>) privati.addSubnet(ip, bit, 'ipv4');
for (const [ip, bit] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96]] as Array<[string, number]>) privati.addSubnet(ip, bit, 'ipv6');

export function ipPrivato(ip: string): boolean {
  const mappato = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mappato) return privati.check(mappato[1], 'ipv4');
  if (/^::ffff:/i.test(ip)) return true;
  return privati.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}

export async function controlla(indirizzo: string): Promise<URL> {
  let u: URL;
  try { u = new URL(indirizzo); } catch { throw new Error('indirizzo non valido'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('solo indirizzi http o https');
  if (u.username || u.password) throw new Error('indirizzo con credenziali non ammesso');
  if (u.port && !['80', '443'].includes(u.port)) throw new Error('porta non ammessa');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const ip = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!ip.length || ip.some((x) => ipPrivato(x.address))) throw new Error('la rete locale non è accessibile');
  return u;
}

const ENTITA: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function paginaInTesto(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|nav|footer)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (tutto, e: string) => {
      if (e[0] !== '#') return ENTITA[e.toLowerCase()] ?? tutto;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
    })
    .replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\s]*/g, '\n').trim();
}

export async function leggiPagina(indirizzo: string, signal?: AbortSignal, max = 8000): Promise<{ url: string; testo: string }> {
  const limite = AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]);
  let url = await controlla(indirizzo);
  for (let salto = 0; salto < 5; salto++) {
    const r = await fetch(url, { redirect: 'manual', signal: limite, headers: { 'User-Agent': 'OrbLab/1.0 (assistente personale)', Accept: 'text/html,text/plain,application/json;q=0.9' } });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = await controlla(new URL(r.headers.get('location')!, url).href); continue; }
    if (!r.ok) throw new Error(`il sito ha risposto ${r.status}`);
    const tipo = r.headers.get('content-type') ?? '';
    if (tipo && !/text\/|json|xml/.test(tipo)) throw new Error(`contenuto non leggibile (${tipo.split(';')[0]})`);
    const pezzi: Uint8Array[] = []; let letti = 0;
    if (r.body) for await (const p of r.body as any) { pezzi.push(p); letti += p.length; if (letti > 2_000_000) break; }
    const grezzo = Buffer.concat(pezzi).toString('utf8');
    const testo = /html|xml/.test(tipo) ? paginaInTesto(grezzo) : grezzo;
    return { url: url.href, testo: testo.length > max ? `${testo.slice(0, max)}\n… (pagina tagliata)` : testo };
  }
  throw new Error('troppi reindirizzamenti');
}

export async function cercaWeb(query: string, signal?: AbortSignal): Promise<Array<{ titolo: string; url: string; testo: string }>> {
  let r: Response;
  try {
    r = await fetch(`${FREELLM}/v1/search`, {
      method: 'POST', headers: { Authorization: `Bearer ${await getApiKey()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query.slice(0, 390), max_results: 5 }),
      signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]),
    });
  } catch { throw new Error('la ricerca passa da FreeLLM, che adesso è spento'); }
  const d = await r.json().catch(() => ({})) as { results?: Array<{ title?: string; url?: string; content?: string }>; error?: { message?: string } };
  if (!r.ok) throw new Error(d.error?.message ?? `ricerca non riuscita (${r.status})`);
  return (d.results ?? []).map((x) => ({ titolo: String(x.title ?? ''), url: String(x.url ?? ''), testo: String(x.content ?? '').replace(/\s+/g, ' ').slice(0, 500) }));
}
