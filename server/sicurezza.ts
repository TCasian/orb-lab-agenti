import fs from 'fs';
import path from 'path';
import type { Connect } from 'vite';
import { daPaginaArchitetto, origineEstranea, readBody } from './http.ts';

/**
 * Gli interruttori dei "passi riservati" del browser di Orb (pagamenti sui siti,
 * accessi, account, password/carte/codici). Tutti ACCESI di default: il browser ha accesso completo; l'Architetto può spegnerne uno.
 * Il CAPTCHA non ha interruttore: Orb si ferma sempre e lo dice all'Architetto.
 *
 * Il valore vive qui, sul server, e lo cambia solo la pagina dell'Architetto
 * (stesso controllo del pagamento): una pagina web o un agente non possono
 * accenderlo. Gli invii del browser aspettano il suo sì finché lui non spegne
 * "approvaInvii".
 */
export const CHIAVI = ['pagamenti', 'accessi', 'account', 'segreti', 'approvaInvii', 'approvaProgrammi'] as const;
export type Chiave = (typeof CHIAVI)[number];
export type Sicurezza = Record<Chiave, boolean>;

const FILE = path.resolve('.orb-sicurezza.json');
/** Finché l'Architetto non sceglie diversamente: niente parte dal browser senza il suo sì. */
const SPENTI: Sicurezza = { pagamenti: true, accessi: true, account: true, segreti: true, approvaInvii: true, approvaProgrammi: true };

let stato: Sicurezza | undefined;

export function sicurezza(): Sicurezza {
  if (stato) return stato;
  let letto: Partial<Sicurezza> = {};
  try { letto = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* primo avvio: tutto acceso */ }
  stato = { ...SPENTI };
  for (const k of CHIAVI) stato[k] = typeof letto[k] === 'boolean' ? letto[k]! : SPENTI[k];
  return stato;
}

/** Solo per i test: interruttori finti, senza toccare il file vero. */
export const __setSicurezza = (s: Partial<Sicurezza>) => { stato = { ...SPENTI, ...s }; };

function json(res: any, code: number, body: unknown) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export const sicurezzaHandler: Connect.NextHandleFunction = async (req, res, next) => {
  if (req.url !== '/api/sicurezza') return next();
  if (req.method === 'GET') return origineEstranea(req) ? json(res, 403, { error: 'origine non ammessa' }) : json(res, 200, sicurezza());
  if (req.method === 'POST') {
    if (!daPaginaArchitetto(req)) return json(res, 403, { error: "solo la pagina dell'Architetto può cambiare questi interruttori" });
    try {
      const nuovo = JSON.parse(await readBody(req));
      const s = { ...sicurezza() };
      for (const k of CHIAVI) if (typeof nuovo[k] === 'boolean') s[k] = nuovo[k];
      stato = s;
      fs.writeFileSync(FILE, JSON.stringify(s, null, 2));
      return json(res, 200, s);
    } catch { return json(res, 400, { error: 'richiesta non valida' }); }
  }
  next();
};
