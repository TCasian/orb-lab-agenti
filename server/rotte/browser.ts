import { get, post, type Rotta } from '../router.ts';
import { navigatore } from '../navigatore.ts';

export const rotteBrowser: Rotta[] = [
  // Cosa sta facendo il browser adesso. Con foto=0 si evita lo screenshot: serve solo a sapere se è aperto.
  get('/api/browser/live', ({ query }) => navigatore.live(query.get('chi') || undefined, query.get('foto') !== '0')),
  // L'Architetto prende in mano il browser (CAPTCHA, pagina bloccata) o lo ridà a Orb.
  post('/api/browser/controllo', async ({ corpo }) => {
    const { prendi, chi } = await corpo();
    return navigatore.controllo(prendi === true, chi ? String(chi) : undefined);
  }, "Solo la pagina dell'Architetto può prendere il controllo del browser."),
  // I suoi clic e i suoi tasti nel riquadro. Il testo non si registra: può essere una password.
  post('/api/browser/tocca', async ({ corpo }) => navigatore.tocca(await corpo()), "Solo la pagina dell'Architetto può usare il browser."),
];
