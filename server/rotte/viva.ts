import { autonomie, regolaAutonomia, spegniAutonomia } from '../autonomia.ts';
import { ErroreHttp, get, post, type Contesto, type Rotta } from '../router.ts';
import { vita, type Vita } from '../vita.ts';

const SOLO = "Solo la pagina dell'Architetto può parlare con Orb.";
const lei = (): Vita => { const v = vita(); if (!v) throw new ErroreHttp(503, 'Orb si sta svegliando'); return v; };
const con = (fa: (v: Vita, b: any) => unknown) => async ({ corpo }: Contesto) => {
  const b = await corpo();
  try { return { ok: true, ...((fa(lei(), b) ?? {}) as object) }; } catch (e) { throw e instanceof ErroreHttp ? e : new ErroreHttp(409, e instanceof Error ? e.message : String(e)); }
};
export const rotteViva: Rotta[] = [
  get('/api/vita', ({ query }) => lei().stato(query.get('pagina') ?? '', Number(query.get('versione')) || 0), SOLO),
  post('/api/vita/guida', con((v, b) => v.prendi(String(b.pagina))), SOLO),
  post('/api/vita/lascia', con((v, b) => v.lascia(String(b.pagina))), SOLO),
  post('/api/vita/stato', con((v, b) => v.salvaStato(String(b.pagina), b.istantanea, b.richiesta)), SOLO),
  post('/api/vita/ricevute', con((v, b) => v.ricevute(String(b.pagina), Number(b.fino) || 0)), SOLO),
  post('/api/vita/messaggio', con((v, b) => { const t = String(b.testo ?? '').trim(); if (!t) throw new ErroreHttp(400, 'messaggio vuoto'); return v.scriviOrb(t.startsWith('[TICK]') ? t.slice(6) : t, /* "con:tutti" vale quanto "c-123": scartandolo la risposta di Orb finiva in un'altra chat */ /^[\p{L}\p{N}:_ -]{1,80}$/u.test(String(b.chat ?? '')) ? String(b.chat) : 'prima'); }), SOLO),
  post('/api/vita/regola', con((v, b) => v.regola(b)), SOLO),
  post('/api/vita/ferma', con((v) => { spegniAutonomia(); return v.ferma(); }), SOLO),
  get('/api/autonomia', () => autonomie(), SOLO),
  post('/api/autonomia', async ({ corpo }) => { const b = await corpo(); try { regolaAutonomia(b); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } return autonomie(); }, SOLO),
];
