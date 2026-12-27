import fs from 'fs';
import pathMod from 'path';
import { cartellaDi, progettoAttivo } from './config.ts';

/**
 * Accesso ai file della stanza, confinato e versionato.
 * Estratto da orbServer.ts perché ora serve anche ai tool Mastra:
 * un solo posto in cui si decide cosa Orb può toccare.
 */

/** Risolve un percorso relativo dentro root. Ritorna null se tenta di uscirne. */
export const safeStanzaPath = (root: string, rel: unknown): string | null => {
  // La stanza è già la radice: "stanza/vault/x.md" vuol dire "vault/x.md", non una stanza nella stanza.
  const clean = String(rel ?? '').replace(/\\/g, '/').replace(/^(\.?\/)+/, '').replace(/^stanza\/(?=.)/, '');
  const full = pathMod.resolve(root, clean);
  if (full === root || full.startsWith(root + pathMod.sep)) return full;
  return null;
};

/**
 * Alcuni modelli scrivono "\\n" al posto dell'a capo, e la nota diventa una riga
 * sola illeggibile. Si corregge solo nei testi, e solo se di a capo veri non ce
 * n'è nessuno: nel codice "\\n" può essere voluto.
 */
export function aCapoVeri(rel: string, testo: string): string {
  if (!/\.(md|txt)$/i.test(rel) || testo.trim().includes('\n') || !testo.includes('\\n')) return testo;
  return testo.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
}

/** Le versioni vecchie si ritrovano per percorso: ogni progetto ha le sue, o due file con lo stesso nome si scambierebbero. */
const versioni = () => (progettoAttivo() === 'casa' ? pathMod.resolve(process.env.ORB_VERSIONI_DIR || pathMod.join('libreria', 'versioni-file')) : pathMod.join(cartellaDi(progettoAttivo()), 'versioni'));
/** Bastano a rimediare a una modifica sbagliata; prima si accumulavano senza fine. */
const MAX_VERSIONI = 3;
const cartellaVersioni = (rel: string) => pathMod.join(versioni(), rel.replace(/\\/g, '/').replace(/^\.?\/+/, ''));

/** Le versioni conservate di un file, dalla più recente. */
export function versioniDi(rel: string): Array<{ nome: string; byte: number }> {
  const dir = cartellaVersioni(rel);
  if (!rel || !dir.startsWith(versioni() + pathMod.sep) || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && /^\d{4}-.*\.v$/.test(f.name)).map((f) => ({ nome: f.name, byte: fs.statSync(pathMod.join(dir, f.name)).size })).sort((a, b) => b.nome.localeCompare(a.nome));
}
function salvaVersione(full: string, rel: string) {
  if (!fs.existsSync(full)) return;
  const dir = cartellaVersioni(rel);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(full, pathMod.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.v`));
  for (const v of versioniDi(rel).slice(MAX_VERSIONI)) fs.rmSync(pathMod.join(dir, v.nome), { force: true });
}
/** Rimette una versione al suo posto; quella attuale diventa a sua volta una versione. */
export function ripristinaVersione(full: string, rel: string, nome: string): boolean {
  if (!versioniDi(rel).some((v) => v.nome === nome)) return false;
  const contenuto = fs.readFileSync(pathMod.join(cartellaVersioni(rel), nome));
  salvaVersione(full, rel);
  fs.mkdirSync(pathMod.dirname(full), { recursive: true });
  fs.writeFileSync(full, contenuto);
  return true;
}

/** Scrive un file tenendo le ultime versioni in libreria/versioni-file. */
export function versionedWrite(full: string, rel: string, content: string, append = false) {
  if (/(^|\/)\.pacchetti(\/|$)/i.test(rel.replace(/\\/g, '/'))) throw new Error('.pacchetti la gestisce solo lo strumento Pacchetti');
  content = aCapoVeri(rel, content);
  salvaVersione(full, rel);
  if (append && fs.existsSync(full)) {
    // Un'aggiunta comincia sempre a capo: altrimenti le voci del diario si incollano.
    const prima = fs.readFileSync(full, 'utf8');
    if (prima && !prima.endsWith('\n') && !content.startsWith('\n')) content = `\n${content}`;
  }
  const expected = append && fs.existsSync(full) ? fs.readFileSync(full, 'utf8') + content : content;
  if (append) fs.appendFileSync(full, content, 'utf8'); else fs.writeFileSync(full, content, 'utf8');
  if (!fs.existsSync(full) || fs.readFileSync(full, 'utf8') !== expected) throw new Error(`Verifica scrittura fallita: ${rel}`);
}

/**
 * Sostituisce un pezzo di testo. I modelli deboli sbagliano spazi e rientri: se il pezzo
 * esatto non c'è si confrontano le righe senza badarci, ma solo se il punto è uno solo.
 */
export function modifica(testo: string, vecchio: string, nuovo: string): { ok: true; testo: string } | { ok: false; motivo: string } {
  if (!vecchio.trim()) return { ok: false, motivo: 'old_string è vuota. Per aggiungere in fondo usa Append.' };
  const i = testo.indexOf(vecchio);
  if (i >= 0) {
    if (testo.indexOf(vecchio, i + 1) >= 0) return { ok: false, motivo: 'old_string compare più volte. Copiane un pezzo più lungo, con le righe vicine.' };
    return { ok: true, testo: testo.slice(0, i) + nuovo + testo.slice(i + vecchio.length) };
  }
  const crlf = testo.includes('\r\n');
  const righe = testo.replace(/\r\n/g, '\n').split('\n');
  const cerca = vecchio.replace(/\r\n/g, '\n').replace(/^\n+|\s+$/g, '').split('\n');
  const punti: number[] = [];
  for (let r = 0; r + cerca.length <= righe.length; r++) if (cerca.every((c, k) => righe[r + k].trim() === c.trim())) punti.push(r);
  if (punti.length === 1) {
    const r = punti[0];
    const rientro = (x: string) => x.match(/^[ \t]*/)![0];
    const vero = rientro(righe[r]), suo = rientro(cerca[0]);
    // Il rientro del file vince su quello scritto dal modello.
    const messe = nuovo.replace(/\r\n/g, '\n').replace(/^\n+|\s+$/g, '').split('\n').map((x) => (vero !== suo && x.startsWith(suo) ? vero + x.slice(suo.length) : x));
    righe.splice(r, cerca.length, ...messe);
    return { ok: true, testo: righe.join(crlf ? '\r\n' : '\n') };
  }
  if (punti.length > 1) return { ok: false, motivo: 'old_string compare più volte. Copiane un pezzo più lungo, con le righe vicine.' };
  const prima = cerca.find((c) => c.trim().length > 3)?.trim();
  const vicino = prima ? righe.findIndex((x) => x.includes(prima)) : -1;
  return { ok: false, motivo: vicino >= 0 ? `old_string non combacia. Il testo vero in quel punto è:\n${righe.slice(Math.max(0, vicino - 2), vicino + 6).join('\n')}\nCopialo identico.` : 'old_string non esiste nel file. Rileggilo con Read e copia il testo identico.' };
}
