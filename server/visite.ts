import { SCUOLA } from '../src/mondo/scuola.ts';
import { LUOGHI, OGGETTI, MAX_STANZE_TUE, diSerie, modelloDi, voce, type LuogoTipo } from '../src/mondo/catalogo.ts';
import type { Modifica, Stanza } from '../src/mondo/regole.ts';
import { copri, isola } from './condivisione.ts';
import { mondo, no, type Esito, type Mondo } from './mondo.ts';
import { usa } from './mondoUsi.ts';

/**
 * Un amico in visita sull'isola: ha un corpo, cammina, e se si può costruisce.
 *
 * Passa solo di qui, e può fare solo ciò che è scritto qui. Mette cose nuove; sposta e toglie soltanto le sue.
 * Niente che legga file, posta o lavori, niente testo libero che finisca davanti agli agenti: un'isola è un gioco, il PC no.
 */
export const OSPITE_DI_CASA = 'Chi condivide';
export type Visita = { nome: string; costruito: number; terre: string[]; ultima: number };
const USI = new Set(['tavolino.bevi', 'espresso.bevi', 'lamp.accendi', 'falo.accendi', 'camino.accendi', 'telescopio.osserva', 'globo.gira', 'giradischi.suona']);
const MAX_COSE = 300, MAX_TERRE = 30, n = (v: unknown, m: number) => Math.max(-m, Math.min(m, Math.round(Number(v) || 0)));
const COLORI = ['#4aa3df', '#e0607e', '#8f6fe0', '#3fae7a', '#d98a2b', '#c94f4f'];
export const coloreAmico = (nome: string) => COLORI[[...nome].reduce((t, c) => t + c.charCodeAt(0), 0) % COLORI.length];

/** L'isola vista da lui: non vede se stesso, che muove lui, e chi lo ospita ha un corpo come il suo. */
export function mondoPer(nome: string, vStanze: number): object | null {
  const m = mondo(), i = isola(vStanze); if (!m || !i) return null;
  const { rooms, modelli, abitanti, ...resto } = i as any, capo = m.s.abitanti.Architetto, { dice: _d, ...suo } = capo ?? ({} as any);
  return copri({ ...resto, versione: m.s.versione, vStanze: m.s.vStanze, ...(rooms ? { rooms, modelli } : {}), abitanti: [...abitanti.filter((a: any) => a.id !== nome), ...(capo ? [{ ...suo, id: OSPITE_DI_CASA, nome: OSPITE_DI_CASA, amico: true }] : [])], cronaca: [], perTe: [], ospiti: [], invitati: [] }).pulito;
}
export function cammina(v: Visita, x: any): void {
  const m = mondo(); if (!m) return; const stanza = String(x?.stanza ?? ''); if (!m.s.stanze.some((s) => s.id === stanza) && !/^terra:-?\d{1,2},-?\d{1,2}$/.test(stanza)) return;
  m.passo({ stanza, x: Number(x.x), z: Number(x.z) }, { nome: v.nome, colore: coloreAmico(v.nome) });
}
export function esce(v: Visita): void { const m = mondo(); if (m?.s.abitanti[v.nome]?.amico) { delete m.s.abitanti[v.nome]; m.racconta(v.nome, 'È andato via.', 'evento'); m.cambia(); } }

const sua = (s: Stanza, nome: string) => s.fatta === nome && !s.di && !s.builtObjects.length && s.furniture.every((f) => !f.di || f.di === nome);
/** Il corpo resta dov'è: costruire una stanza dall'altra parte non deve teletrasportarlo. */
async function daFermo<T>(m: Mondo, nome: string, f: () => T | Promise<T>): Promise<T> { const a = m.chi(nome); a.amico = true; const prima = { stanza: a.stanza, x: a.x, z: a.z, verso: a.verso }; try { return await f(); } finally { const b = m.s.abitanti[nome]; if (b) { Object.assign(b, prima); b.amico = true; b.colore = coloreAmico(nome); b.dorme = false; b.prossima = Date.now() + 25_000; } } }

export async function agisce(v: Visita, b: any, costruisce: boolean): Promise<Esito> {
  const m = mondo(); if (!m) return no("l'isola si sta svegliando."); const azione = String(b?.azione ?? '');
  if (azione === 'usa') {
    const id = String(b.oggetto ?? ''), c = m.s.stanze.flatMap((s) => s.furniture).find((f) => f.instanceId === id), uso = String(b.uso || (c ? voce(c.kind)?.usi[0]?.id : '') || '');
    const mio = c && modelloDi(c.kind)?.usi?.find((q) => q.id === uso); if (!c || !(USI.has(`${c.kind}.${uso}`) || (mio && !mio.script && !mio.chiama && !mio.chiede))) return no('questo lo può usare solo chi abita qui.');
    return daFermo(m, v.nome, () => usa(m, v.nome, id, uso, '', { files: false, python: false, web: false, navigatore: false }));
  }
  if (!costruisce) return no('adesso qui si può solo passeggiare.');
  if (Date.now() - v.ultima < 120) return no('un attimo, vai troppo veloce.'); v.ultima = Date.now();
  if (azione === 'togli') {
    const id = String(b.oggetto ?? ''), s = m.s.stanze.find((x) => x.furniture.some((f) => f.instanceId === id)), c = s?.furniture.find((f) => f.instanceId === id); if (!s || !c) return no('non c\'è.'); if (c.di !== v.nome) return no('puoi togliere solo ciò che hai messo tu.');
    s.furniture = s.furniture.filter((f) => f !== c); v.costruito = Math.max(0, v.costruito - 1); m.cambia(true); return { ok: true, testo: `${m.nomeDi(c)} tolto.` };
  }
  if (azione === 'terreno' && b.via) {
    const x = n(b.gridX, 40), z = n(b.gridZ, 40), s = m.s.stanze.find((q) => q.gridX === x && q.gridZ === z), k = `${x},${z}`; if (s ? !sua(s, v.nome) || m.s.stanze.length < 2 : !v.terre.includes(k)) return no('puoi togliere solo ciò che hai fatto tu.');
    if (!s) v.terre = v.terre.filter((t) => t !== k); return m.togliDa(x, z);
  }
  if (v.costruito >= MAX_COSE) return no('hai costruito tantissimo: basta per questa visita.');
  let e: Esito;
  if (azione === 'costruisci') {
    const kind = String(b.cosa ?? ''); if (!Object.hasOwn(OGGETTI, kind) && !(Object.hasOwn(m.s.modelli, kind) && !diSerie(kind)) && !Object.hasOwn(SCUOLA, kind)) return no('questo oggetto non c\'è.'); if (!m.s.stanze.some((s) => s.id === b.dove)) return no('mettilo dentro una stanza o un giardino.');
    e = await daFermo(m, v.nome, () => m.costruisci(v.nome, kind, String(b.dove), { x: n(b.posto?.x, 158), z: n(b.posto?.z, 158), rotDeg: n(b.posto?.rotDeg, 360) }));
  } else if (azione === 'stanza') {
    const tipo = String(b.tipo ?? ''), l = Object.hasOwn(LUOGHI, tipo) ? LUOGHI[tipo as LuogoTipo] : null; if (!l) return no('questa stanza non c\'è.'); if (m.s.stanze.length >= MAX_STANZE_TUE) return no(`l'isola è piena (${MAX_STANZE_TUE} luoghi).`);
    // Il nome lo leggono anche gli agenti: solo parole, e poche.
    const nome = String(b.nome ?? '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24), dove = Number.isInteger(b.gridX) && Number.isInteger(b.gridZ) ? { gridX: n(b.gridX, 40), gridZ: n(b.gridZ, 40) } : undefined;
    e = await daFermo(m, v.nome, () => { const r = m.nuovaStanza(v.nome, tipo, nome || undefined, dove); if (r.ok) for (const f of m.s.stanze[m.s.stanze.length - 1].furniture) f.di ??= v.nome; return r.ok ? { ok: true, testo: `${nome || l.nome} è pronta.` } : r; });
  } else if (azione === 'terreno') { if (v.terre.length >= MAX_TERRE) return no('hai già aggiunto molta terra.'); const x = n(b.gridX, 40), z = n(b.gridZ, 40); e = m.metteTerreno(x, z); if (e.ok) v.terre.push(`${x},${z}`); }
  else return no('questo lo può fare solo chi ti ha invitato.');
  if (e.ok) v.costruito++; return e;
}
/** Ciò che trascina o gira. Le cose degli altri restano dove sono, qualunque cosa mandi la sua pagina. */
export function sposta(v: Visita, l: unknown, costruisce: boolean): boolean {
  const m = mondo(); if (!m || !costruisce || !Array.isArray(l)) return false; let tutte = true; const buone: Modifica[] = [], dove = (id: string) => m.s.stanze.find((s) => s.furniture.some((f) => f.instanceId === id));
  for (const x of l.slice(0, 20) as Modifica[]) {
    if (x?.via || x?.nuova || x?.campi || x?.oggetti) { tutte = false; } const a = m.s.stanze.find((s) => s.id === x?.id); if (!a || !Array.isArray(x.mobili?.metti)) continue;
    for (const f of x.mobili.metti.slice(0, 20)) {
      const da = dove(String(f?.instanceId)), c = da?.furniture.find((q) => q.instanceId === f.instanceId); if (!da || !c || c.di !== v.nome) { tutte = false; continue; }
      const nuovo = { ...c, x: n(f.x, 158), z: n(f.z, 158), rotDeg: ((n(f.rotDeg, 3600) % 360) + 360) % 360 };
      if (da !== a) buone.push({ id: da.id, mobili: { metti: [], togli: [String(c.instanceId)] } }); buone.push({ id: a.id, mobili: { metti: [nuovo], togli: [] } });
    }
  }
  if (buone.length) m.modifica(buone); return tutte;
}
/** L'Architetto ci ripensa: via tutto ciò che ha messo quell'amico. */
export function ripulisci(v: Visita): number { const m = mondo(); if (!m) return 0; const q = m.viaTutto(v.nome, v.terre); v.terre = []; v.costruito = 0; return q; }
