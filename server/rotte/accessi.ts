import { ErroreHttp, get, post, type Contesto, type Rotta } from '../router.ts';
import { aggiungiAccesso, concedi, elencoAccessi, entra, revoca, rifiuta } from '../accessi.ts';

const SOLO = "Solo la pagina dell'Architetto può gestire gli accessi.";
const con = (fa: (b: any) => unknown) => async ({ corpo }: Contesto) => {
  const b = await corpo();
  try { return { ok: true, ...((await fa(b)) as object | undefined) }; } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); }
};
export const rotteAccessi: Rotta[] = [
  get('/api/accessi', () => ({ accessi: elencoAccessi() })),
  post('/api/accessi/aggiungi', con(async (b) => ({ id: await aggiungiAccesso(String(b.servizio ?? ''), String(b.indirizzo ?? ''), b.tipo === 'chiave' ? 'chiave' : 'account') })), SOLO),
  post('/api/accessi/entra', con((b) => entra(String(b.id))), SOLO),
  post('/api/accessi/concedi', con((b) => concedi(String(b.id), b)), SOLO),
  post('/api/accessi/rifiuta', con((b) => { rifiuta(String(b.id)); }), SOLO),
  post('/api/accessi/revoca', con((b) => revoca(String(b.id))), SOLO),
];
