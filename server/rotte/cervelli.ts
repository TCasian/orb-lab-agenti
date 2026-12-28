import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { cloudStatus, listCloudModels } from '../../cloudBrain.ts';
import { localStatus } from '../../localBrain.ts';
import { listOpenRouterModels, openRouterConto, openRouterStatus } from '../../openRouterBrain.ts';
import { startFreeLlm } from '../freellm.ts';
import { accendi, dentro, mettiChiave, quadro, togliChiave, usaDentro } from '../centralino.ts';

const SOLO = "Solo la pagina dell'Architetto può cambiare i modelli.";
const cambia = (percorso: string, fa: (b: any) => unknown) => post(percorso, async ({ corpo }) => { const b = await corpo(); try { await fa(b); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } return quadro(); }, SOLO);

export const rotteCervelli: Rotta[] = [
  get('/api/modelli', () => quadro(), SOLO),
  cambia('/api/modelli/chiave', (b) => mettiChiave(String(b.id), String(b.chiave ?? ''))),
  cambia('/api/modelli/togli', (b) => togliChiave(String(b.id))),
  cambia('/api/modelli/accendi', (b) => accendi(String(b.id), b.acceso === true)),
  cambia('/api/modelli/dentro', (b) => usaDentro(b.dentro === true)),
  get('/api/locale', () => localStatus()),
  get('/api/claude', () => ({ configurato: Boolean(process.env.ANTHROPIC_API_KEY) })),
  get('/api/cloud', async () => {
    const stato = await cloudStatus();
    return { ...stato, available: stato.available && stato.models > 0, fuori: !dentro(), models: (stato.available ? await listCloudModels() : []).slice(0, 50) };
  }),
  post('/api/cloud/avvia', ({ req }) => {
    // L'intestazione personalizzata impedisce ad altri siti aperti nel browser di avviarlo.
    if (req.headers['x-orb'] !== '1') throw new ErroreHttp(403, 'Richiesta non autorizzata.');
    return startFreeLlm();
  }),
  get('/api/openrouter', async () => {
    try {
      const [models, conto] = await Promise.all([listOpenRouterModels(), openRouterConto()]);
      return { ...openRouterStatus(), models, conto };
    } catch { return { ...openRouterStatus(), models: [] }; }
  }),
];
