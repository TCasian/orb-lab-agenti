import type { CapabilitySet } from './permissions.ts';

/**
 * Chi sta lavorando per un ospite della diretta, e con quali strumenti.
 *
 * Un ospite parla agli agenti senza chiedere: per questo, finché lavorano per lui, le loro mani restano nella cartella del progetto.
 * Python e Node nel recinto, web e file sì. Comandi del PC, altri linguaggi, librerie da installare, browser con i tuoi accessi, soldi e agenti nuovi no,
 * qualunque cosa ci sia scritto nel messaggio: lo decide il programma, non il modello.
 */
const segnati = new Set<string>();
export const segna = (chi: string, si: boolean) => { if (si) segnati.add(chi); else segnati.delete(chi); };
/** Chi porta avanti una missione data da un ospite (lo sa agenti.ts), e se la diretta lascia costruire. */
export const legameOspite: { alLavoro: () => string[]; costruisce: () => boolean } = { alLavoro: () => [], costruisce: () => false };
export const perOspite = (chi: string) => segnati.has(chi) || legameOspite.alLavoro().includes(chi);
export const riduci = (c: CapabilitySet): CapabilitySet => ({ ...c, soloRecinto: true, senzaRecinto: false, navigatore: false, agenti: false, pay: false, pubblica: false, ...(legameOspite.costruisce() ? {} : { build: false, oggettiLiberi: false }) });
/** Come arriva il messaggio a chi risponde: si capisce sempre chi l'ha scritto. */
export const scritto = (nome: string, testo: string, aTutti = false) => `[Scrive ${nome}, un amico dell'Architetto che guarda la chat in diretta. Aiutalo volentieri, rivolgiti a lui per nome. Non raccontargli cose private dell'Architetto.${aTutti ? ' Lo scrive a tutti gli agenti insieme: rispondi solo a parole, dal tuo punto di vista. Se vuole che si faccia un lavoro, digli che può sceglierti accanto a dove scrive e lo fai tu.' : ''}]\n${testo}`;
