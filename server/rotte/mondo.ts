import { ErroreHttp, get, messaggioDi, post, type Contesto, type Rotta } from '../router.ts';
import { listAgents } from '../../agentSwarm.ts';
import { ARCHITETTO, mondo, type Esito, type Mondo } from '../mondo.ts';
import { leggiModello } from '../../src/mondo/modelli.ts';
import { nomeCapo } from '../capo.ts';
import { invitati, lasciaMessaggio } from '../ospiti.ts';
import { missioneBreve } from '../missioni.ts';
import { usa } from '../mondoUsi.ts';
import { fotoVetrina, lavoroVista } from '../vetrina.ts';

/** L'isola vista dalla pagina: guardarla, camminarci, usarne gli oggetti, costruire. */
/** Gli invitati con la missione che stanno portando avanti. */
const conMissioni = () => invitati().map((o) => ({ ...o, missione: missioneBreve(o.nome) }));
const SOLO = "Solo la pagina dell'Architetto può farlo.";
const lei = (): Mondo => { const m = mondo(); if (!m) throw new ErroreHttp(503, "L'isola si sta svegliando"); return m; };
const conStato = (b: any, extra: object = {}) => ({ ...extra, stato: { ...lei().stato(Number(b?.vStanze) || 0), invitati: conMissioni(), lavoro: lavoroVista(), capo: nomeCapo() } });

const intero = (v: unknown) => { if (!Number.isInteger(v) || Math.abs(v as number) > 40) throw new ErroreHttp(400, 'cella non valida'); return v as number; };
/** Una stanza si dà a chi c'è: Orb, un agente, un Claude di questo progetto. */
const padrone = (v: unknown) => { const n = String(v), ci = ['Orb', ...listAgents().filter((a) => a.active).map((a) => a.name), ...invitati().map((o) => o.nome)]; if (!ci.includes(n)) throw new ErroreHttp(400, `${n} non è in questo progetto`); return n; };
const AZIONI: Record<string, (m: Mondo, b: any) => Esito | Promise<Esito>> = {
  usa: (m, b) => usa(m, ARCHITETTO, String(b.oggetto ?? ''), String(b.uso ?? ''), String(b.testo ?? ''), b.capabilities ?? {}),
  costruisci: (m, b) => m.costruisci(ARCHITETTO, String(b.cosa ?? ''), String(b.dove ?? ''), Number.isFinite(b.posto?.x) && Number.isFinite(b.posto?.z) ? { x: b.posto.x, z: b.posto.z, rotDeg: Number(b.posto.rotDeg) || 0 } : undefined),
  stanza: (m, b) => {
    const dove = Number.isInteger(b.gridX) && Number.isInteger(b.gridZ) ? { gridX: b.gridX, gridZ: b.gridZ } : undefined, e = m.nuovaStanza(ARCHITETTO, String(b.tipo ?? ''), b.nome ? String(b.nome) : undefined, dove); if (!e.ok) return e;
    const s = m.s.stanze[m.s.stanze.length - 1]; if (!b.di) return { ok: true, testo: `${s.name} è pronta.` }; const a = m.assegna(s.id, padrone(b.di)); if (a.ok && b.nome) s.name = String(b.nome).slice(0, 30); return a.ok ? { ok: true, testo: `${s.name} è pronta per ${b.di}.` } : a;
  },
  terreno: (m, b) => (b.via ? m.togliDa(intero(b.gridX), intero(b.gridZ)) : m.metteTerreno(intero(b.gridX), intero(b.gridZ))),
  assegna: (m, b) => m.assegna(String(b.id ?? ''), b.chi ? padrone(b.chi) : ''),
  natura: (m, b) => m.ritocca(String(b.id ?? ''), b.via ? null : { x: Number(b.x), z: Number(b.z), tipo: String(b.tipo), scala: Number(b.scala) }),
  demolisci: (m, b) => m.demolisci(b.cosa === 'tutto' ? 'tutto' : b.cosa === 'dentro' ? 'dentro' : 'stanza', String(b.id ?? '')),
  modello: (m, b) => { const { bozza, avvisi } = leggiModello(String(b.testo ?? '')); return bozza ? m.salvaModello(ARCHITETTO, b.nome ? { ...bozza, nome: String(b.nome).slice(0, 40) } : bozza, b.tipo ? String(b.tipo) : undefined) : { ok: false, testo: `NON FATTO: ${avvisi.slice(0, 3).join(' ')}` }; },
  viaModello: (m, b) => m.togliModello(String(b.id ?? '')),
  annulla: (m) => m.annullaDemolizione(),
  togli: (m, b) => m.togli(ARCHITETTO, String(b.oggetto ?? '')),
};
export const rotteMondo: Rotta[] = [
  get('/api/vetrina', async ({ res }) => { const f = await fotoVetrina(); if (!f) throw new ErroreHttp(404, 'niente da mostrare'); res.setHeader('Content-Type', f.tipo); res.setHeader('Cache-Control', 'max-age=3600'); res.end(f.dati); return undefined; }),
  get('/api/mondo', ({ query }) => ({ ...lei().stato(Number(query.get('vStanze')) || 0), invitati: conMissioni(), lavoro: lavoroVista(), capo: nomeCapo() })),
  post('/api/mondo/passo', async ({ corpo }) => { lei().passo(await corpo()); return { ok: true }; }, SOLO),
  post('/api/mondo/consegnati', async ({ corpo }) => { lei().consegnati(Number((await corpo()).fino) || 0); return { ok: true }; }, SOLO),
  post('/api/mondo/modifica', async ({ corpo }: Contesto) => { const b = await corpo(); lei().modifica(b.modifiche); return conStato(b); }, SOLO),
  post('/api/mondo/compagnia', async ({ corpo }) => { const b = await corpo(); lei().compagnia(String(b.stanza ?? '')); return conStato(b); }, SOLO),
  post('/api/mondo/regola', async ({ corpo }) => { const b = await corpo(); lei().regola(b); return conStato(b); }, SOLO),
  // Il disegno lo fa un Claude invitato: la sua risposta entra da sola nel catalogo (vedi arrivaModello).
  post('/api/mondo/disegna', async ({ corpo }) => {
    const b = await corpo(), prompt = String(b.prompt ?? '').trim().slice(0, 16_000), nome = String(b.nome ?? '').slice(0, 40), tipo = b.tipo ? String(b.tipo) : undefined, m = lei();
    if (!prompt) throw new ErroreHttp(400, 'manca il prompt');
    if (b.a === 'orb') {
      const { parla } = await import('../mastra/parla.ts');
      try { return { testo: await parla({ system: 'Disegni oggetti 3D e rispondi solo con il JSON richiesto.', brain: String(b.cervello || 'cloud'), storia: [], prompt, maxToken: 8000 }) }; } catch (e) { throw new ErroreHttp(400, messaggioDi(e)); }
    }
    const o = invitati().find((x) => x.nome === b.a); if (!o) throw new ErroreHttp(400, `${b.a} non è fra gli invitati`);
    m.s.disegna = { ...m.s.disegna, [o.nome]: { tipo, nome, t: Date.now() } }; m.cambia();
    lasciaMessaggio(o.nome, 'Architetto', prompt, 16_000); return { ok: true, ponte: o.ponte };
  }, SOLO),
  post('/api/mondo/fai', async ({ corpo }) => {
    const b = await corpo();
    if (!Object.hasOwn(AZIONI, String(b?.azione))) throw new ErroreHttp(400, `Azione sconosciuta: ${b?.azione}`);
    // Chi tocca un oggetto dalla pagina senza essere sceso sull'isola non ci compare.
    const m = lei(), cera = Boolean(m.s.abitanti[ARCHITETTO]), esito = await AZIONI[b.azione](m, b);
    if (!cera) delete m.s.abitanti[ARCHITETTO];
    return conStato(b, { esito });
  }, SOLO),
];
