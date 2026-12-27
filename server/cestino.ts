import fs from 'fs';
import path from 'path';
import { listAgents } from '../agentSwarm.ts';
import { elimina } from './agenti.ts';
import { progettoAttivo, STANZA_DIR } from './config.ts';
import { dimenticaMissione } from './missioni.ts';
import { cartellaOspite, invitati, statoOspiti } from './ospiti.ts';
import { cambiaProgetto } from './progetti.ts';
import { safeStanzaPath } from './stanzaFs.ts';

/** Ciò che l'Architetto elimina da File. Non sparisce subito: finisce nel cestino del progetto, da dove si può rimettere. */
const CESTINO = () => path.join(path.dirname(STANZA_DIR), progettoAttivo() === 'casa' ? '.orb-cestino' : 'cestino');
/** Senza queste cartelle il progetto non funziona: si svuotano, non si eliminano. */
const RADICI = new Set(['agenti', 'vault']);

export function butta(rel: string): { id: string; path: string } {
  const full = safeStanzaPath(STANZA_DIR, rel); if (!full || full === STANZA_DIR) throw new Error('percorso non valido');
  const p = path.relative(STANZA_DIR, full).replace(/\\/g, '/'); if (RADICI.has(p)) throw new Error(`la cartella ${p} serve al progetto: elimina ciò che c'è dentro`);
  if (!fs.existsSync(full)) throw new Error('quel file non c\'è più');
  let id = String(Date.now()); while (fs.existsSync(path.join(CESTINO(), id))) id = `${id}0`;
  const via = path.join(CESTINO(), id, p); fs.mkdirSync(path.dirname(via), { recursive: true }); fs.renameSync(full, via); return { id, path: p };
}
export function rimetti(id: string): string {
  if (!/^\d{10,20}$/.test(id)) throw new Error('non è nel cestino'); const base = path.join(CESTINO(), id); if (!fs.existsSync(base)) throw new Error('non è più nel cestino');
  // Dentro c'è una cosa sola, sotto le stesse cartelle: si scende finché il posto al suo arrivo è libero.
  let rel = ''; for (;;) { const l = fs.readdirSync(path.join(base, rel)); const giu = path.join(rel, l[0] ?? ''); if (l.length !== 1) throw new Error('non so dove rimetterlo'); rel = giu; if (!fs.existsSync(path.join(STANZA_DIR, rel))) break; if (!fs.statSync(path.join(base, rel)).isDirectory()) throw new Error('al suo posto c\'è già un altro file'); }
  fs.mkdirSync(path.dirname(path.join(STANZA_DIR, rel)), { recursive: true }); fs.renameSync(path.join(base, rel), path.join(STANZA_DIR, rel)); fs.rmSync(base, { recursive: true, force: true }); return rel.replace(/\\/g, '/');
}
/** Un agente con la sua cartella. Un Claude esce solo da questo progetto: il suo ponte e gli altri progetti restano. */
export function eliminaChi(cartella: string): { id?: string; testo: string } {
  const dir = `agenti/${cartella}`, a = listAgents().find((x) => cartellaOspite(x.name) === dir), o = invitati().find((x) => cartellaOspite(x.nome) === dir); let testo = 'La cartella è nel cestino.';
  if (a) { elimina(a.name); testo = `${a.name} non c'è più, e la sua cartella è nel cestino.`; }
  else if (o) { dimenticaMissione(o.nome); cambiaProgetto(progettoAttivo(), { claude: statoOspiti().ospiti.map((x) => x.nome).filter((n) => n !== o.nome && invitati().some((y) => y.nome === n)) }); testo = `${o.nome} è uscito da questo progetto, e la sua cartella è nel cestino.`; }
  const full = safeStanzaPath(STANZA_DIR, dir); if (!full || !fs.existsSync(full)) { if (a || o) return { testo: testo.replace(/, e la sua.*$/, '.') }; throw new Error('quella cartella non c\'è più'); }
  return { id: butta(dir).id, testo };
}
