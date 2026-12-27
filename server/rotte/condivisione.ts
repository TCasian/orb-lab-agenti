import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { apriDiretta, chiudiDiretta, regolaDiretta, ripulisciAmico, statoDiretta } from '../diretta.ts';
import { condividi } from '../condivisione.ts';

/** Una chat e l'isola in una pagina sola, da dare a chi si vuole. */
const SOLO = "Solo la pagina dell'Architetto può condividere.";
export const rotteCondivisione: Rotta[] = [
  get('/api/diretta', () => statoDiretta(), SOLO),
  post('/api/diretta', async ({ corpo }) => { const b = await corpo(); try { if (b.azione === 'apri') await apriDiretta({ chat: String(b.chat ?? ''), titolo: String(b.titolo ?? ''), scrive: b.scrive !== false, conIsola: b.conIsola !== false, entra: b.entra !== false, costruisce: b.costruisce !== false, diretto: b.diretto !== false }); else if (b.azione === 'chiudi') chiudiDiretta(); else if (b.azione === 'regola') regolaDiretta(b); else if (b.azione === 'ripulisci') ripulisciAmico(String(b.nome ?? '')); else throw new Error('azione sconosciuta'); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } return statoDiretta(); }, SOLO),
  post('/api/condividi', async ({ corpo }) => { try { return await condividi(await corpo()); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } }, "Solo la pagina dell'Architetto può condividere."),
];
