import { avviaFlusso, daFrase, daObiettivo, elimina, impostaOrario, modifica, perPagina } from '../flussi.ts';
import { ErroreHttp, get, post, type Rotta } from '../router.ts';

const SOLO = "Solo la pagina dell'Architetto può farlo.";
const AZIONI: Record<string, (b: any) => unknown> = {
  salva: (b) => daObiettivo(String(b.nome ?? '')), crea: (b) => daFrase(String(b.nome ?? ''), String(b.testo ?? '')), modifica: (b) => modifica(String(b.id), b),
  elimina: (b) => elimina(String(b.id)), avvia: (b) => avviaFlusso(String(b.id), b.valori), orario: (b) => impostaOrario(String(b.id), b),
};
export const rotteWorkflow: Rotta[] = [
  get('/api/workflow', perPagina, SOLO),
  post('/api/workflow', async ({ corpo }) => {
    const b = await corpo(); if (!Object.hasOwn(AZIONI, String(b?.azione))) throw new ErroreHttp(400, `azione sconosciuta: ${b?.azione}`);
    let fatto: unknown; try { fatto = await AZIONI[b.azione](b); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); }
    return { ...perPagina(), id: (fatto as { id?: string } | undefined)?.id };
  }, SOLO),
];
