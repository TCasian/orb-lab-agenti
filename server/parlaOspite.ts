import { listAgents, runAgent } from '../agentSwarm.ts';
import { affida, capsCorrenti } from './agenti.ts';
import { mondo } from './mondo.ts';
import { invitati, lasciaMessaggio } from './ospiti.ts';
import { scritto } from './ospitalita.ts';
import { chiedeAzione } from './risveglio.ts';
import { vita } from './vita.ts';

const agenti = () => listAgents().filter((a) => a.active), claude = () => invitati().filter((o) => o.ponte);
/** A chi può scrivere un ospite. */
export const chiSente = (): string[] => [...agenti().map((a) => a.name), ...claude().map((o) => o.nome), 'Orb'];
const chatDi = (chat: string) => (vita()?.istantanea?.chats ?? []).find((c: any) => c?.id === chat);
/** I nomi con la @ davanti, com'è scritto davvero il nome. */
const taggati = (testo: string) => chiSente().filter((n) => new RegExp(`(^|[^\\p{L}\\p{N}])@${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(testo));

/** Le scelte per la pagina: la prima è dove si va se non si sceglie niente. */
export const sceglie = (chat: string): string[] => { const { a } = destinatari('', chat), tutti = chiSente(); return a.length > 1 ? ['Tutti', ...tutti] : [...a, ...tutti.filter((n) => n !== a[0])]; };
/** Chi riceve il messaggio: i taggati, o quello con cui è la chat, o tutti gli agenti. Nessuno smista: lo decide chi scrive. */
export function destinatari(testo: string, chat: string): { a: string[]; aTutti: boolean } {
  const tag = taggati(testo); if (tag.length) return { a: tag, aTutti: false };
  const con = chatDi(chat)?.conChi, tutti = chiSente(); if (con && tutti.includes(con)) return { a: [con], aTutti: false };
  const altri = tutti.filter((n) => n !== 'Orb'); return altri.length ? { a: altri, aTutti: altri.length > 1 } : { a: ['Orb'], aTutti: false };
}

/** Il messaggio va dritto a loro. Se è scritto a uno solo e chiede di fare qualcosa, lo comincia lui, con gli strumenti di chi lavora per un ospite. */
export async function parlaOspite(x: { nome: string; testo: string; chat: string; a: string[]; aTutti: boolean }): Promise<void> {
  const storia = ((chatDi(x.chat)?.messaggi ?? []) as any[]).filter((m) => m?.shown && m.tipo !== 'passo').slice(-12).map((m) => `${m.role === 'user' ? 'Architetto' : m.agentName ?? 'Orb'}: ${String(m.shown).slice(0, 500)}`).join('\n');
  const t = scritto(x.nome, x.testo, x.aTutti);
  await Promise.all(x.a.map(async (n) => {
    try {
      if (claude().some((o) => o.nome === n)) { lasciaMessaggio(n, 'Architetto', t, 8000, { chat: x.chat, contesto: storia, amico: true }); return; }
      const a = agenti().find((y) => y.name === n); if (!a) { vita()?.scriviOrb(t, x.chat, true); return; }
      const caps = capsCorrenti(), detto = x.testo.replace(/@/g, ''), lavoro = !x.aTutti && caps.agenti !== false && chiedeAzione(detto) ? await affida(n, detto, caps, 'Architetto', undefined, { nome: x.nome, chat: x.chat }) : '', parte = /ha ricevuto la missione/.test(lavoro);
      const { message } = await runAgent(a.id, `${t}${storia ? `\n[In questa chat finora]\n${storia}` : ''}${parte ? '\n(Hai appena cominciato a farlo: di\' in una frase da dove parti.)' : lavoro ? `\n(Non puoi cominciare adesso: ${lavoro} Dillo a parole tue.)` : ''}`, x.nome, x.chat);
      mondo()?.scriviGli(n, message.content, { chat: x.chat }); mondo()?.dici(n, message.content);
    } catch (e) { mondo()?.scriviGli(n, `${x.nome}, adesso non riesco a rispondere: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`, { chat: x.chat }); }
  }));
}
