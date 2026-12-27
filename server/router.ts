import type { Connect } from 'vite';
import { daPaginaArchitetto, origineEstranea, readBody } from './http.ts';

/**
 * Router a corrispondenza esatta: metodo + percorso, senza prefissi.
 *
 * Prima era una fila di `if` con `startsWith`: la rotta generica /api/memory
 * mangiava /api/memory/edit e /api/memory/delete, che rispondevano sempre 400.
 * Qui l'ordine non conta, e registrare due volte la stessa rotta è un errore.
 */
export class ErroreHttp extends Error {
  readonly stato: number;
  constructor(stato: number, messaggio: string) { super(messaggio); this.stato = stato; }
}

export type Contesto = {
  req: Connect.IncomingMessage;
  res: any;
  query: URLSearchParams;
  /** I pezzi variabili del percorso: /progetti/:id -> { id }. */
  params: Record<string, string>;
  /** Il corpo JSON; se non è valido la risposta è 400. */
  corpo: <T = any>() => Promise<T>;
};
/** Ciò che la rotta ritorna diventa JSON; `undefined` vuol dire che ha già risposto da sola. */
export type Gestore = (c: Contesto) => unknown | Promise<unknown>;
export type Rotta = { metodo: 'GET' | 'POST'; percorso: string; gestore: Gestore; soloArchitetto?: string };

export const get = (percorso: string, gestore: Gestore, soloArchitetto?: string): Rotta => ({ metodo: 'GET', percorso, gestore, soloArchitetto });
export const post = (percorso: string, gestore: Gestore, soloArchitetto?: string): Rotta => ({ metodo: 'POST', percorso, gestore, soloArchitetto });

export const messaggioDi = (e: unknown, max = 400) => String(e instanceof Error ? e.message : e).slice(0, max);

function rispondi(res: any, stato: number, dati: unknown) {
  if (res.writableEnded) return;
  if (!res.headersSent) { res.statusCode = stato; res.setHeader('Content-Type', 'application/json'); }
  res.end(JSON.stringify(dati));
}

export function creaRouter(rotte: Rotta[]): Connect.NextHandleFunction {
  const esatte = new Map<string, Rotta>();
  const variabili: Array<{ rotta: Rotta; pezzi: string[] }> = [];
  const viste = new Set<string>();
  for (const r of rotte) {
    const chiave = `${r.metodo} ${r.percorso.replace(/:[^/]+/g, ':')}`;
    if (viste.has(chiave)) throw new Error(`Rotta registrata due volte: ${chiave}`);
    viste.add(chiave);
    if (r.percorso.includes(':')) variabili.push({ rotta: r, pezzi: r.percorso.split('/') });
    else esatte.set(chiave, r);
  }

  const trova = (metodo: string, percorso: string): { rotta: Rotta; params: Record<string, string> } | null => {
    const esatta = esatte.get(`${metodo} ${percorso}`);
    if (esatta) return { rotta: esatta, params: {} };
    const pezzi = percorso.split('/');
    for (const v of variabili) {
      if (v.rotta.metodo !== metodo || v.pezzi.length !== pezzi.length) continue;
      const params: Record<string, string> = {};
      const va = v.pezzi.every((p, i) => {
        if (!p.startsWith(':')) return p === pezzi[i];
        try { params[p.slice(1)] = decodeURIComponent(pezzi[i]); } catch { return false; }
        return pezzi[i] !== '';
      });
      if (va) return { rotta: v.rotta, params };
    }
    return null;
  };

  return async (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return next();
    let url: URL;
    try { url = new URL(req.url, 'http://localhost'); } catch { return rispondi(res, 400, { error: 'indirizzo non valido' }); }
    const metodo = req.method ?? 'GET';
    if (metodo !== 'GET' && metodo !== 'HEAD' && origineEstranea(req)) return rispondi(res, 403, { error: 'Richiesta bloccata: arriva da un altro sito.' });
    const trovata = trova(metodo, url.pathname);
    if (!trovata) return rispondi(res, 404, { error: `Rotta inesistente: ${metodo} ${url.pathname}` });
    if (trovata.rotta.soloArchitetto && !daPaginaArchitetto(req)) return rispondi(res, 403, { error: trovata.rotta.soloArchitetto });
    try {
      const esito = await trovata.rotta.gestore({
        req, res, query: url.searchParams, params: trovata.params,
        corpo: async () => {
          const testo = await readBody(req);
          try { return JSON.parse(testo); } catch { throw new ErroreHttp(400, 'richiesta non valida'); }
        },
      });
      if (esito !== undefined) rispondi(res, 200, esito);
    } catch (e) {
      rispondi(res, e instanceof ErroreHttp ? e.stato : 500, { error: messaggioDi(e, 500) });
    }
  };
}
