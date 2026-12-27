import fs from 'fs';
import path from 'path';
import { STANZA_DIR } from './config.ts';

/**
 * Bacheca condivisa tra Orb e gli agenti: un unico file globale (non per-stanza)
 * che fa da canale comune. Il server la legge e la scrive a ogni turno, così
 * nessuno ha bisogno di poteri file: la conversazione emerge dai turni normali.
 */
const boardFile = () => path.join(STANZA_DIR, 'agenti', 'board.md');
const MAX_RIGHE = 60;

export function leggiBoard(limite = 20, lunghezza = 500): string {
  try {
    const righe = fs.readFileSync(boardFile(), 'utf8').split('\n').filter((l) => l.trim());
    return righe.slice(-limite).map((r) => (r.length > lunghezza ? `${r.slice(0, lunghezza)}…` : r)).join('\n');
  } catch { return ''; }
}

export function scriviBoard(chi: string, testo: string): void {
  const msg = String(testo ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!msg || !chi) return;
  try {
    fs.mkdirSync(path.dirname(boardFile()), { recursive: true });
    let righe: string[] = [];
    try { righe = fs.readFileSync(boardFile(), 'utf8').split('\n').filter((l) => l.trim()); } catch { /* vuota */ }
    const ora = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const nuova = `[${ora}] ${chi}: ${msg}`;
    if (righe[righe.length - 1] === nuova) return; // niente doppioni identici di fila
    righe.push(nuova);
    fs.writeFileSync(boardFile(), righe.slice(-MAX_RIGHE).join('\n') + '\n', 'utf8');
  } catch { /* best effort */ }
}
