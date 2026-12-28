import fs from 'fs';
import { percorso, soloChat } from './config.ts';
import { mondo } from './mondo.ts';
import { obiettivo } from './obiettivo.ts';
import { missioneDi } from './missioni.ts';
import { invitati } from './ospiti.ts';
import { vivi } from './agenti.ts';
import { listAgents } from '../agentSwarm.ts';

/**
 * L'autonomia, uno per uno. Chi ce l'ha accesa ogni tanto si sveglia senza che nessuno gli scriva e fa una cosa sua:
 * va da qualcuno, costruisce, tiene un diario. Orb ha la sua, in vita.ts; qui ci sono i Claude invitati e gli altri agenti.
 *
 * Un risveglio costa: a un Claude i messaggi del suo account. Per questo c'è una pausa, un tetto al giorno, e chi non ha niente da fare
 * si sveglia sempre meno. Mentre fa di testa sua ha solo l'isola e i file: niente codice, web e browser, che partono solo da una richiesta.
 */
type Vivo = { acceso: boolean; /** Minuti fra un risveglio e l'altro. */ ogni: number; /** Risvegli al giorno, al massimo. */ alGiorno: number; prossimo: number; giorno: string; fatti: number; vuoti: number; ultimi: Array<{ t: string; detto: string }> };
export const OGNI = [10, 30, 60, 180], AL_GIORNO = [6, 12, 24, 48], VIETATI_DA_SOLO = ['Esegui', 'Pacchetti', 'GitHub', 'Browser', 'WebSearch', 'WebFetch'];
const FILE = () => percorso('autonomia', 'ORB_AUTONOMIA_FILE'), oggi = () => new Date().toLocaleDateString('sv');
const leggi = (): Record<string, Vivo> => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return {}; } };
const salva = (d: Record<string, Vivo>) => { fs.writeFileSync(`${FILE()}.nuovo`, JSON.stringify(d), 'utf8'); fs.renameSync(`${FILE()}.nuovo`, FILE()); };
const NUOVO = (): Vivo => ({ acceso: false, ogni: 30, alGiorno: 12, prossimo: 0, giorno: oggi(), fatti: 0, vuoti: 0, ultimi: [] });
const cambia = (nome: string, f: (v: Vivo) => void) => { const d = leggi(), v = Object.hasOwn(d, nome) ? d[nome] : NUOVO(); f(v); d[nome] = v; salva(d); return v; };
const chi = () => [...invitati().map((o) => o.nome), ...listAgents().filter((a) => a.active).map((a) => a.name)];

/** Chi adesso è sveglio di sua iniziativa: finché non ha finito, certi strumenti gli sono chiusi. */
const daSolo = new Set<string>();
export const eDaSolo = (nome: string) => daSolo.has(nome);
export const nonPiuDaSolo = (nome: string) => { daSolo.delete(nome); };

export function regolaAutonomia(b: { nome?: unknown; acceso?: unknown; ogni?: unknown; alGiorno?: unknown }): void {
  const tutti = chi(), nomi = b.nome === undefined ? tutti : tutti.filter((n) => n === b.nome); if (!nomi.length) throw new Error('non c\'è nessuno con quel nome');
  nomi.forEach((nome, i) => cambia(nome, (v) => {
    if (OGNI.includes(Number(b.ogni))) { v.ogni = Number(b.ogni); v.prossimo = Math.min(v.prossimo || Infinity, Date.now() + v.ogni * 60_000); }
    if (AL_GIORNO.includes(Number(b.alGiorno))) v.alGiorno = Number(b.alGiorno);
    // Si accendono uno dopo l'altro, non tutti nello stesso istante.
    if (typeof b.acceso === 'boolean' && b.acceso !== v.acceso) { v.acceso = b.acceso; v.vuoti = 0; v.prossimo = Date.now() + 5_000 + i * 20_000; }
  }));
}
/** Lo stop d'emergenza vale per tutti. */
export function spegniAutonomia(): void { const d = leggi(); for (const v of Object.values(d)) v.acceso = false; if (Object.keys(d).length) salva(d); }
export function autonomie() {
  const d = leggi(); return Object.fromEntries(chi().map((n) => { const v = Object.hasOwn(d, n) ? d[n] : NUOVO(); return [n, { acceso: v.acceso, ogni: v.ogni, alGiorno: v.alGiorno, oggi: v.giorno === oggi() ? v.fatti : 0, prossimo: v.acceso ? v.prossimo : null, sveglio: daSolo.has(n), ultimo: v.ultimi.at(-1)?.detto }]; }));
}

const puo = (nome: string, ora: number) => { const d = leggi(), v = Object.hasOwn(d, nome) ? d[nome] : null; return Boolean(v?.acceso && ora >= v.prossimo && (v.giorno !== oggi() || v.fatti < v.alGiorno) && !daSolo.has(nome) && obiettivo()?.stato !== 'al lavoro' && missioneDi(nome)?.stato !== 'al lavoro'); };
/** È ora che faccia qualcosa di suo? Il testo da dargli, o null. Conta subito: se poi non risponde, non riprova a raffica. */
export function risveglioDi(nome: string, ora = Date.now()): string | null {
  if (!puo(nome, ora)) return null; const m = mondo();
  const v = cambia(nome, (x) => { if (x.giorno !== oggi()) { x.giorno = oggi(); x.fatti = 0; } x.fatti++; x.prossimo = ora + x.ogni * 60_000 * (0.8 + Math.random() * 0.4) * 2 ** Math.min(2, x.vuoti); });
  daSolo.add(nome); m?.chatDi.set(nome, `con:${nome}`); m?.inPrivato.delete(nome);
  const isola = !soloChat(), altri = m ? Object.values(m.s.abitanti).filter((a) => a.id !== nome && !a.dorme).map((a) => `${a.nome}${a.fa ? ` (${a.fa})` : ''}`) : [], novita = (m?.s.cronaca ?? []).filter((x) => x.chi !== nome && (!x.fra || x.fra.includes(nome))).slice(-6).map((x) => `- ${x.chi}: ${x.testo.slice(0, 160)}`);
  return [
    `[Tempo libero${isola ? ' sull\'isola' : ''}. Nessuno ti ha scritto: ti sei svegliato da solo e decidi tu.]`,
    m && isola ? m.descrivi(nome) : '', altri.length ? `Svegli adesso: ${altri.join(', ')}.` : 'Gli altri dormono.',
    novita.length ? `Ultime cose successe:\n${novita.join('\n')}` : '',
    v.ultimi.length ? `Le ultime volte hai fatto:\n${v.ultimi.slice(-4).map((x) => `- ${x.detto}`).join('\n')}\nNon rifare le stesse cose.` : 'È la prima volta che hai tempo per te.',
    `Fai UNA cosa sola, quella che ti va, in linea con chi sei: ${isola ? 'vai da qualcuno e parlagli, usa un oggetto, costruisci una cosa che manca, ' : 'scrivi a qualcuno, '}scrivi nel tuo diario, porta avanti un'idea tua in un file. Hai ${isola ? 'l\'isola e ' : ''}i file; codice e web no.`,
    'Se chiedi qualcosa a un altro, aspetta la sua risposta un\'altra volta: adesso fermati.',
    'Alla fine rispondi con una frase sola: che cosa hai fatto davvero. Se non ti va di fare niente rispondi NIENTE. Se hai una cosa da dire all\'Architetto, e solo se vale la pena, comincia con «@Architetto:».',
  ].filter(Boolean).join('\n');
}
/** Com'è andata. A te arriva solo ciò che è per te; il resto si vede sull'isola e nella cronaca. */
export function fineRisveglio(nome: string, testo: string, guasto = false): void {
  daSolo.delete(nome); const t = testo.trim(), m = mondo(); if (guasto || !t) return;
  if (/^\W*niente\b/i.test(t) && t.length < 80) { cambia(nome, (v) => { v.vuoti++; }); return; }
  const perTe = /^\W*@?architetto\s*:\s*/i.exec(t), detto = perTe ? t.slice(perTe[0].length) : t; cambia(nome, (v) => { v.vuoti = 0; v.ultimi = [...v.ultimi, { t: new Date().toISOString(), detto: detto.replace(/\s+/g, ' ').slice(0, 240) }].slice(-6); });
  m?.dici(nome, detto); if (perTe) m?.scriviGli(nome, detto, { chat: `con:${nome}` }); else m?.racconta(nome, detto.replace(/\s+/g, ' '), 'evento');
}

const G = globalThis as any;
/** I Claude li sveglia il loro ponte quando bussa. Gli altri agenti si svegliano da qui, uno per volta. */
export async function giroAutonomia(): Promise<void> {
  if (G.__orbVivi) return; const a = listAgents().find((x) => x.active && !x.working && puo(x.name, Date.now())); if (!a) return;
  const p = risveglioDi(a.name); if (!p) return; G.__orbVivi = true;
  try { fineRisveglio(a.name, await vivi(a.name, p)); } catch { fineRisveglio(a.name, '', true); } finally { G.__orbVivi = false; }
}
export function accendiAutonomia(): void { daSolo.clear(); clearInterval(G.__orbAutonomia); G.__orbAutonomia = setInterval(() => { void giroAutonomia().catch(() => {}); }, 10_000); G.__orbAutonomia.unref?.(); }
