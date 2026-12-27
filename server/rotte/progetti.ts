import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { apriProgetto, archiviaProgetto, cambiaProgetto, creaProgetto, elencoProgetti, eliminaProgetto } from '../progetti.ts';

const SOLO = "Solo la pagina dell'Architetto può farlo.";
const con = async <T,>(f: () => T | Promise<T>): Promise<T> => { try { return await f(); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } };
export const rotteProgetti: Rotta[] = [
  get('/api/progetti', () => elencoProgetti(), SOLO),
  post('/api/progetti/crea', async ({ corpo }) => { const b = await corpo(); return { id: await con(() => creaProgetto(b)) }; }, SOLO),
  post('/api/progetti/cambia', async ({ corpo }) => { const b = await corpo(); await con(() => cambiaProgetto(String(b.id), b)); return elencoProgetti(); }, SOLO),
  post('/api/progetti/apri', async ({ corpo }) => { const b = await corpo(); await con(() => apriProgetto(String(b.id), b.forza === true)); return { ok: true }; }, SOLO),
  post('/api/progetti/elimina', async ({ corpo }) => { const b = await corpo(); return con(() => eliminaProgetto(String(b.id), String(b.nome ?? ''), b.forza === true)); }, SOLO),
  post('/api/progetti/archivia', async ({ corpo }) => { const b = await corpo(); return { dove: await con(() => archiviaProgetto(String(b.id))), ...elencoProgetti() }; }, SOLO),
];
