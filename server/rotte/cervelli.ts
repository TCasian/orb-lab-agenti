import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { cloudStatus, listCloudModels } from '../../cloudBrain.ts';
import { localStatus } from '../../localBrain.ts';
import { listOpenRouterModels, openRouterConto, openRouterStatus } from '../../openRouterBrain.ts';
import { startFreeLlm } from '../freellm.ts';

export const rotteCervelli: Rotta[] = [
  get('/api/locale', () => localStatus()),
  get('/api/claude', () => ({ configurato: Boolean(process.env.ANTHROPIC_API_KEY) })),
  get('/api/cloud', async () => {
    const stato = await cloudStatus();
    return { ...stato, models: (stato.available ? await listCloudModels() : []).slice(0, 50) };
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
