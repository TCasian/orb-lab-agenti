import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { abilita, accendi, metti, togli } from '../abilita.ts';

const SOLO = "Solo la pagina dell'Architetto può farlo.";
const AZIONI: Record<string, (b: any) => unknown> = { metti: (b) => metti(b), accendi: (b) => accendi(String(b.id ?? ''), b.accesa === true), togli: (b) => togli(String(b.id ?? '')) };
export const rotteAbilita: Rotta[] = [
  get('/api/abilita', () => ({ abilita: abilita() }), SOLO),
  post('/api/abilita', async ({ corpo }) => { const b = await corpo(); if (!Object.hasOwn(AZIONI, String(b?.azione))) throw new ErroreHttp(400, `azione sconosciuta: ${b?.azione}`); let nuova: unknown; try { nuova = AZIONI[b.azione](b); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } return { abilita: abilita(), nuova }; }, SOLO),
];
