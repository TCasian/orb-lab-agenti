import fs from 'fs';
import path from 'path';
import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { STANZA_DIR } from '../config.ts';
import { ripristinaVersione, safeStanzaPath, versioniDi } from '../stanzaFs.ts';
import { cercaRicordi, copiaMemoria, elencoCopie, elencoRicordi, eliminaRicordo, listMetrics, listSharedErrors, modificaRicordo, ricorda, ripristinaCopia } from '../sharedMemory.ts';

const SOLO_ARCHITETTO = "Solo la pagina dell'Architetto può modificare la memoria.";
const numero = (v: unknown) => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw new ErroreHttp(400, 'id mancante'); return n; };

export const rotteMemoria: Rotta[] = [
  get('/api/memory', async ({ query }) => ({ ricordi: query.get('q')?.trim() ? await cercaRicordi(query.get('q')!, 50) : elencoRicordi() })),
  post('/api/memory', async ({ corpo }) => {
    const { contenuto, argomento } = await corpo();
    const r = await ricorda(contenuto, "l'Architetto", argomento);
    if (!r) throw new ErroreHttp(400, 'scrivi qualcosa da ricordare');
    return r;
  }, SOLO_ARCHITETTO),
  post('/api/memory/edit', async ({ corpo }) => { const { id, contenuto } = await corpo(); return { ok: await modificaRicordo(numero(id), contenuto) }; }, SOLO_ARCHITETTO),
  post('/api/memory/delete', async ({ corpo }) => ({ ok: eliminaRicordo(numero((await corpo()).id)) }), SOLO_ARCHITETTO),
  get('/api/memory/copie', () => ({ copie: elencoCopie() })),
  post('/api/memory/copie', () => ({ nome: copiaMemoria() }), SOLO_ARCHITETTO),
  post('/api/memory/copie/ripristina', async ({ corpo }) => {
    try { return ripristinaCopia(String((await corpo()).nome ?? '')); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); }
  }, SOLO_ARCHITETTO),
  get('/api/memory/metrics', () => ({ metrics: listMetrics() })),
  get('/api/memory/errors', () => ({ errors: listSharedErrors() })),
  // Le ultime versioni di un file della stanza, per tornare indietro dopo una modifica sbagliata.
  get('/api/files/versions', ({ query }) => ({ versioni: versioniDi(query.get('path') ?? '') })),
  post('/api/files/restore', async ({ corpo }) => {
    const { path: rel, versione } = await corpo();
    const full = safeStanzaPath(STANZA_DIR, rel);
    if (!full || full === STANZA_DIR || !ripristinaVersione(full, path.relative(STANZA_DIR, full).replace(/\\/g, '/'), String(versione ?? ''))) throw new ErroreHttp(400, 'versione inesistente');
    return { ok: true, contenuto: fs.readFileSync(full, 'utf8') };
  }, SOLO_ARCHITETTO),
];
