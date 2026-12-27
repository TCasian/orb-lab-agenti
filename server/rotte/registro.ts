import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { avvia, elenco, elimina, ferma, righe, rinomina } from '../registro.ts';

const SOLO = "Solo la pagina dell'Architetto può farlo.";
const AZIONI: Record<string, (b: any) => void> = { avvia: (b) => avvia(String(b.nome ?? '')), ferma: () => ferma(), elimina: (b) => elimina(String(b.id ?? '')), rinomina: (b) => rinomina(String(b.id ?? ''), String(b.nome ?? '')) };
export const rotteRegistro: Rotta[] = [
  get('/api/registrazioni', () => elenco(), SOLO),
  get('/api/registrazioni/righe', ({ query }) => { try { return righe(String(query.get('id')), Number(query.get('da')) || 0); } catch (e) { throw new ErroreHttp(404, e instanceof Error ? e.message : String(e)); } }, SOLO),
  post('/api/registrazioni', async ({ corpo }) => { const b = await corpo(); if (!Object.hasOwn(AZIONI, String(b?.azione))) throw new ErroreHttp(400, `azione sconosciuta: ${b?.azione}`); try { AZIONI[b.azione](b); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } return elenco(); }, SOLO),
];
